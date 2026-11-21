"use client";

import { useEffect, useState } from "react";
import { DirectoryCard } from "@/components/directoryCard";
import {
  Carousel,
  type CarouselApi,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@/components/ui/carousel";
import type { Person } from "@/lib/people";

type DirectoryCarouselProps = {
  people: Person[];
};

export function DirectoryCarousel({ people }: DirectoryCarouselProps) {
  const [api, setApi] = useState<CarouselApi>();
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    if (!api || people.length < 2 || isPaused) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        api.scrollNext();
      }
    }, 5000);

    return () => window.clearInterval(intervalId);
  }, [api, people.length, isPaused]);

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
        {people.map((person) => (
          <CarouselItem key={person.id} className="flex justify-center py-12">
            <DirectoryCard person={person} />
          </CarouselItem>
        ))}
      </CarouselContent>
      <CarouselPrevious className="left-1" />
      <CarouselNext className="right-1" />
    </Carousel>
  );
}
