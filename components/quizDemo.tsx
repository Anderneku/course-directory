"use client";

import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { DirectoryCard } from "@/components/directoryCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Person } from "@/lib/people";

type QuizDemoProps = {
  people: Person[];
};

export function QuizDemo({ people }: QuizDemoProps) {
  const quizPeople = people.slice(0, 10);
  const [personIndex, setPersonIndex] = useState(0);
  const [typedName, setTypedName] = useState("");
  const [phase, setPhase] = useState<"typing" | "submitting" | "correct">(
    "typing",
  );
  const person = quizPeople[personIndex % (quizPeople.length || 1)];
  const name = person ? `${person.firstName} ${person.lastName}` : "";

  useEffect(() => {
    if (quizPeople.length === 0) return;

    let timeoutId: number;

    if (phase === "typing" && typedName.length < name.length) {
      timeoutId = window.setTimeout(() => {
        setTypedName(name.slice(0, typedName.length + 1));
      }, 110);
    } else if (phase === "typing") {
      timeoutId = window.setTimeout(() => setPhase("submitting"), 550);
    } else if (phase === "submitting") {
      timeoutId = window.setTimeout(() => setPhase("correct"), 450);
    } else {
      timeoutId = window.setTimeout(() => {
        setPersonIndex((index) => (index + 1) % quizPeople.length);
        setTypedName("");
        setPhase("typing");
      }, 1400);
    }

    return () => window.clearTimeout(timeoutId);
  }, [name, phase, quizPeople.length, typedName]);

  if (!person) return null;

  return (
    <div className="flex w-full flex-col items-center gap-4">
      <div className="flex w-full items-center justify-center gap-4 ">
        <DirectoryCard
          key={person.id}
          person={person}
        />
        <p className="font-mono text-1xl text-muted-foreground">
          {personIndex + 1}/{quizPeople.length}
        </p>
      </div>
      <div
        aria-label="Automatic course mate quiz demo"
        className="flex w-full max-w-[336px] items-center gap-4"
      >
        <div className="relative flex-1">
          <Input
            aria-label="Automatically typed answer"
            className="text-center"
            readOnly
            value={typedName}
          />
          {phase === "typing" && (
            <span
              aria-hidden="true"
              className="absolute right-4 top-1/2 h-5 w-px -translate-y-1/2 animate-pulse bg-primary"
            />
          )}
        </div>
        <Button
          aria-hidden="true"
          className={
            phase === "submitting"
              ? "scale-95"
              : phase === "correct"
                ? "bg-green-600 hover:bg-green-600"
                : ""
          }
          disabled
          tabIndex={-1}
          type="button"
        >
          {phase === "correct" ? <Check /> : "Submit"}
        </Button>
      </div>
    </div>
  );
}
