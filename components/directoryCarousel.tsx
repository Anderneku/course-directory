"use client";

import { useEffect, useState } from "react";
import { StudentCard } from "@/components/student-card";
import { Button } from "@/components/ui/button";
import {
  Carousel,
  type CarouselApi,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@/components/ui/carousel";
import { useStudentDirectory } from "@/components/telegram/use-student-directory";

export function DirectoryCarousel() {
  const directory = useStudentDirectory();
  const students = directory.students;
  const [api, setApi] = useState<CarouselApi>();
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    if (!api || students.length < 2 || isPaused) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        api.scrollNext();
      }
    }, 5000);

    return () => window.clearInterval(intervalId);
  }, [api, students.length, isPaused]);

  if (directory.status === "loading") {
    return (
      <p className="p-8 text-center text-muted-foreground">
        Loading student profiles...
      </p>
    );
  }

  if (directory.status === "error") {
    return (
      <div className="flex flex-col items-center gap-3 text-center">
        <p className="text-sm text-destructive">{directory.message}</p>
        <Button onClick={directory.retry} type="button" variant="outline">
          Try again
        </Button>
      </div>
    );
  }

  if (students.length === 0) {
    return (
      <p className="text-center text-muted-foreground">
        No student profiles are available yet.
      </p>
    );
  }

  return (
    <Carousel
      setApi={setApi}
      opts={{ loop: true }}
      className="w-full max-w-[336px]"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocusCapture={() => setIsPaused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setIsPaused(false);
        }
      }}
    >
      <CarouselContent>
        {students.map((student) => (
          <CarouselItem key={student.id} className="flex justify-center py-12">
            <StudentCard student={student} />
          </CarouselItem>
        ))}
      </CarouselContent>
      <CarouselPrevious className="left-1" />
      <CarouselNext className="right-1" />
    </Carousel>
  );
}
