"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  Check,
  Infinity as InfinityIcon,
  RotateCcw,
  Trophy,
  X,
} from "lucide-react";
import { StudentCard } from "@/components/student-card";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useStudentDirectory } from "@/components/telegram/use-student-directory";

type QuizMode = "scored" | "endless";
type QuizPhase = "answering" | "correct" | "incorrect" | "complete";

function getNameParts(name: string) {
  return (
    name
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .toLowerCase()
      .match(/[\p{L}\p{N}]+/gu) ?? []
  );
}

function getNameEditDistance(left: string, right: string) {
  const distances = Array.from({ length: left.length + 1 }, () =>
    Array<number>(right.length + 1).fill(0),
  );

  for (let index = 0; index <= left.length; index += 1) {
    distances[index][0] = index;
  }
  for (let index = 0; index <= right.length; index += 1) {
    distances[0][index] = index;
  }

  for (let leftIndex = 1; leftIndex <= left.length; leftIndex += 1) {
    for (let rightIndex = 1; rightIndex <= right.length; rightIndex += 1) {
      const substitutionCost =
        left[leftIndex - 1] === right[rightIndex - 1] ? 0 : 1;

      distances[leftIndex][rightIndex] = Math.min(
        distances[leftIndex - 1][rightIndex] + 1,
        distances[leftIndex][rightIndex - 1] + 1,
        distances[leftIndex - 1][rightIndex - 1] + substitutionCost,
      );

      if (
        leftIndex > 1 &&
        rightIndex > 1 &&
        left[leftIndex - 1] === right[rightIndex - 2] &&
        left[leftIndex - 2] === right[rightIndex - 1]
      ) {
        distances[leftIndex][rightIndex] = Math.min(
          distances[leftIndex][rightIndex],
          distances[leftIndex - 2][rightIndex - 2] + 1,
        );
      }
    }
  }

  return distances[left.length][right.length];
}

function isCorrectNameGuess(
  answer: string,
  student: { display_name: string; full_name: string },
) {
  const answerParts = getNameParts(answer);
  const expectedParts = [
    ...new Set([
      ...getNameParts(student.display_name),
      ...getNameParts(student.full_name),
    ]),
  ];

  return answerParts.some((answerPart) =>
    expectedParts.some((expectedPart) => {
      const maxTypos =
        expectedPart.length <= 3
          ? 0
          : expectedPart.length <= 5
            ? 1
            : expectedPart.length <= 8
              ? 2
              : 3;

      return getNameEditDistance(answerPart, expectedPart) <= maxTypos;
    }),
  );
}

export function QuizGame() {
  const directory = useStudentDirectory();
  const students = directory.students;
  const quizStudents = students
    .filter((student) =>
      student.photos.some((photo) => photo.photo_type === "profile"),
    )
    .slice(0, 10);
  const [mode, setMode] = useState<QuizMode | null>(null);
  const [personIndex, setPersonIndex] = useState(0);
  const [answer, setAnswer] = useState("");
  const [guesses, setGuesses] = useState<string[]>([]);
  const [phase, setPhase] = useState<QuizPhase>("answering");
  const [feedback, setFeedback] = useState<"wrong" | "correct" | null>(null);

  const student = quizStudents[personIndex];

  useEffect(() => {
    if (
      mode !== "endless" ||
      (phase !== "correct" && phase !== "incorrect")
    ) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      setPersonIndex((index) => (index + 1) % quizStudents.length);
      setAnswer("");
      setFeedback(null);
      setPhase("answering");
    }, 1400);

    return () => window.clearTimeout(timeoutId);
  }, [mode, phase, quizStudents.length]);

  function startQuiz(selectedMode: QuizMode) {
    setMode(selectedMode);
    setPersonIndex(0);
    setAnswer("");
    setGuesses([]);
    setFeedback(null);
    setPhase("answering");
  }

  function returnToModeSelection() {
    setMode(null);
    setPersonIndex(0);
    setAnswer("");
    setGuesses([]);
    setFeedback(null);
    setPhase("answering");
  }

  function submitAnswer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!student || mode === null || phase !== "answering") return;

    const submittedAnswer = answer.trim();

    if (mode === "scored") {
      setGuesses((currentGuesses) => {
        const nextGuesses = [...currentGuesses];
        nextGuesses[personIndex] = submittedAnswer;
        return nextGuesses;
      });

      if (personIndex + 1 === quizStudents.length) {
        setPhase("complete");
      } else {
        setPersonIndex((index) => index + 1);
        setAnswer("");
      }
      return;
    }

    const isCorrect = isCorrectNameGuess(submittedAnswer, student);
    setFeedback(isCorrect ? "correct" : "wrong");
    setPhase(isCorrect ? "correct" : "incorrect");
  }

  if (directory.status === "loading") {
    return (
      <p className="text-center text-muted-foreground">
        Loading student profile photos...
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

  if (quizStudents.length === 0) {
    return (
      <p className="text-center text-muted-foreground">
        There are no student profile photos to quiz yet.
      </p>
    );
  }

  if (mode === null) {
    return (
      <div className="flex flex-col gap-4">
        <p className="text-center text-sm font-medium uppercase tracking-wide text-muted-foreground">
          Choose how you want to play
        </p>
        <Button
          className="h-auto min-h-24 justify-start gap-4 whitespace-normal rounded-2xl border border-border bg-card p-5 text-left text-card-foreground shadow-lg shadow-black/30 hover:bg-muted/70"
          onClick={() => startQuiz("scored")}
          type="button"
          variant="outline"
        >
          <Trophy aria-hidden="true" className="size-7 shrink-0 text-primary" />
          <span className="flex flex-col gap-1">
            <span className="text-base font-semibold">Scored quiz</span>
            <span className="text-sm font-normal text-muted-foreground">
              Up to ten questions, then your score and corrections for missed
              names.
            </span>
          </span>
        </Button>
        <Button
          className="h-auto min-h-24 justify-start gap-4 whitespace-normal rounded-2xl border border-border bg-card p-5 text-left text-card-foreground shadow-lg shadow-black/30 hover:bg-muted/70"
          onClick={() => startQuiz("endless")}
          type="button"
          variant="outline"
        >
          <InfinityIcon
            aria-hidden="true"
            className="size-7 shrink-0 text-primary"
          />
          <span className="flex flex-col gap-1">
            <span className="text-base font-semibold">Endless mode</span>
            <span className="text-sm font-normal text-muted-foreground">
              No score and no finish line. Just see if you got each name right.
            </span>
          </span>
        </Button>
      </div>
    );
  }

  if (phase === "complete") {
    const results = quizStudents.map((quizStudent, index) => ({
      student: quizStudent,
      guess: guesses[index] ?? "",
      isCorrect: isCorrectNameGuess(guesses[index] ?? "", quizStudent),
    }));
    const score = results.filter((result) => result.isCorrect).length;
    const missedStudents = results.filter((result) => !result.isCorrect);
    const percentage = Math.round((score / quizStudents.length) * 100);
    const message =
      percentage === 100
        ? "You know your course mates inside out!"
        : percentage >= 70
          ? "You know your course mates pretty well!"
          : "Keep practicing — you’ll know them all in no time!";
    const circumference = 2 * Math.PI * 48;

    return (
      <div className="flex flex-col items-center gap-6 rounded-2xl border border-border bg-card p-6 text-center shadow-2xl shadow-black/40 sm:p-8 motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95 motion-safe:duration-700">
        <div className="flex size-14 items-center justify-center rounded-full bg-primary/15 text-primary">
          <Trophy aria-hidden="true" className="size-7" />
        </div>
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium uppercase tracking-wide text-primary">
            Scored quiz complete
          </p>
          <h2 className="text-2xl font-semibold sm:text-3xl">
            Your final score
          </h2>
        </div>
        <div
          aria-label={`Your score: ${score} out of ${quizStudents.length}`}
          className="relative flex size-40 items-center justify-center"
          role="img"
        >
          <svg
            aria-hidden="true"
            className="absolute inset-0 size-full -rotate-90"
            viewBox="0 0 120 120"
          >
            <circle
              className="text-muted"
              cx="60"
              cy="60"
              fill="none"
              r="48"
              stroke="currentColor"
              strokeWidth="8"
            />
            <circle
              className="text-primary transition-[stroke-dashoffset] duration-1000 ease-out motion-reduce:transition-none"
              cx="60"
              cy="60"
              fill="none"
              r="48"
              stroke="currentColor"
              strokeDasharray={circumference}
              strokeDashoffset={
                circumference * (1 - score / quizStudents.length)
              }
              strokeLinecap="round"
              strokeWidth="8"
            />
          </svg>
          <span aria-hidden="true" className="flex items-baseline gap-1">
            <span className="font-mono text-5xl font-bold tabular-nums">
              {score}
            </span>
            <span className="text-lg text-muted-foreground">
              / {quizStudents.length}
            </span>
          </span>
        </div>
        <div className="flex flex-col gap-1">
          <p className="text-lg font-semibold">{message}</p>
          <p className="text-sm text-muted-foreground">
            You got {score} out of {quizStudents.length} course mates right.
          </p>
        </div>
        {missedStudents.length > 0 ? (
          <Card className="w-full gap-4 p-4 text-left shadow-lg">
            <div className="flex flex-col gap-1">
              <h3 className="font-semibold">Names to remember</h3>
              <p className="text-sm text-muted-foreground">
                Review the course mates you missed.
              </p>
            </div>
            <div className="flex flex-col gap-3">
              {missedStudents.map(({ student: missedStudent, guess }) => (
                <div
                  className="rounded-xl border border-border bg-background p-4"
                  key={missedStudent.id}
                >
                  <p className="font-semibold">{missedStudent.full_name}</p>
                  {missedStudent.display_name.toLowerCase() !==
                    missedStudent.full_name.toLowerCase() && (
                    <p className="text-sm text-muted-foreground">
                      Display name: {missedStudent.display_name}
                    </p>
                  )}
                  <p className="mt-2 text-sm text-muted-foreground">
                    Your guess:{" "}
                    <span className="text-foreground">{guess}</span>
                  </p>
                </div>
              ))}
            </div>
          </Card>
        ) : (
          <p className="rounded-xl bg-primary/10 px-4 py-3 text-sm text-primary">
            Perfect round — no names to review!
          </p>
        )}
        <div className="flex w-full flex-col gap-3 sm:flex-row sm:justify-center">
          <Button onClick={() => startQuiz("scored")} type="button">
            <RotateCcw aria-hidden="true" />
            Play again
          </Button>
          <Button
            onClick={returnToModeSelection}
            type="button"
            variant="outline"
          >
            Choose a mode
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex w-full flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card px-4 py-3 shadow-lg shadow-black/30">
        <div className="flex items-center gap-2">
          {mode === "scored" ? (
            <Trophy aria-hidden="true" className="size-4 text-primary" />
          ) : (
            <InfinityIcon
              aria-hidden="true"
              className="size-4 text-primary"
            />
          )}
          <span className="text-sm font-medium">
            {mode === "scored" ? "Scored quiz" : "Endless mode"}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {mode === "endless" && (
            <Button
              className="h-8 px-2 text-xs"
              onClick={() => startQuiz("endless")}
              type="button"
              variant="ghost"
            >
              <RotateCcw aria-hidden="true" />
              Restart
            </Button>
          )}
          <Button
            className="h-8 px-2 text-xs"
            onClick={returnToModeSelection}
            type="button"
            variant="outline"
          >
            Change mode
          </Button>
        </div>
      </div>

      {mode === "scored" && (
        <div
          aria-label="Quiz progress"
          aria-valuemax={quizStudents.length}
          aria-valuemin={0}
          aria-valuenow={personIndex}
          className="h-2 overflow-hidden rounded-full bg-muted"
          role="progressbar"
        >
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-500 ease-out"
            style={{
              width: `${Math.max(
                8,
                (personIndex / quizStudents.length) * 100,
              )}%`,
            }}
          />
        </div>
      )}

      <div className="flex flex-col items-center gap-3 text-center">
        <p className="text-sm font-medium uppercase tracking-wide text-muted-foreground">
          Who is this course mate?
        </p>
        {student && <StudentCard key={student.id} student={student} hideName />}
        {mode === "scored" ? (
          <p className="font-mono text-sm text-muted-foreground">
            {personIndex + 1} / {quizStudents.length}
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">
            No score tracked — just play for fun.
          </p>
        )}
      </div>

      <form className="flex flex-col gap-3" onSubmit={submitAnswer}>
        <label className="text-sm font-medium" htmlFor="course-mate-answer">
          Enter your guess
        </label>
        <p className="text-sm text-muted-foreground">
          A first, last, or display name counts. Close spellings are accepted.
        </p>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Input
            autoComplete="off"
            autoFocus
            className="text-center sm:flex-1"
            disabled={phase !== "answering"}
            id="course-mate-answer"
            placeholder="First name, last name, or display name"
            value={answer}
            onChange={(event) => {
              setAnswer(event.target.value);
              if (feedback === "wrong") setFeedback(null);
            }}
          />
          <Button
            disabled={!answer.trim() || phase !== "answering"}
            type="submit"
          >
            Submit guess
          </Button>
        </div>
        <p aria-live="polite" className="min-h-6 text-sm">
          {mode === "endless" && feedback === "correct" ? (
            <span className="flex items-center justify-center gap-2 text-green-400">
              <Check aria-hidden="true" className="size-4" />
              That’s right! Here comes the next course mate...
            </span>
          ) : mode === "endless" && feedback === "wrong" ? (
            <span className="flex flex-wrap items-center justify-center gap-2 text-destructive">
              <X aria-hidden="true" className="size-4" />
              <span>
                Not quite. The correct name is{" "}
                <strong className="text-foreground">{student?.full_name}</strong>.
              </span>
            </span>
          ) : null}
        </p>
      </form>
    </div>
  );
}
