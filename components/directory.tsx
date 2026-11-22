"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { StudentCard } from "@/components/student-card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useStudentDirectory } from "@/components/telegram/use-student-directory";

export function Directory() {
  const directory = useStudentDirectory();
  const students = directory.students;
  const [query, setQuery] = useState("");
  const filteredStudents = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    if (!normalizedQuery) return students;

    return students.filter((student) =>
      [
        student.display_name,
        student.department,
        student.academic_level,
        student.bio,
        student.hobbies.join(" "),
        student.sports.join(" "),
        student.music_genres.join(" "),
      ]
        .join(" ")
        .toLocaleLowerCase()
        .includes(normalizedQuery),
    );
  }, [query, students]);

  if (directory.status === "loading") {
    return (
      <main className="flex min-h-0 flex-1 items-center justify-center p-8 text-sm text-muted-foreground">
        Loading student directory...
      </main>
    );
  }

  if (directory.status === "error") {
    return (
      <main className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
        <p className="text-sm text-destructive">{directory.message}</p>
        <Button onClick={directory.retry} type="button" variant="outline">
          Try again
        </Button>
      </main>
    );
  }

  return (
    <main className="flex min-h-0 flex-1 flex-col overflow-y-auto border-2 border-white bg-background p-4 font-sans text-primary-foreground">
      <header className="flex items-center justify-center gap-4 p-4">
        <div className="relative w-full">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label="Search students"
            className="pl-9"
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search students"
            value={query}
          />
        </div>
      </header>
      {filteredStudents.length > 0 ? (
        <section className="grid w-full grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))] gap-4 p-4">
          {filteredStudents.map((student) => (
            <StudentCard key={student.id} student={student} />
          ))}
        </section>
      ) : (
        <p className="p-4 text-center text-muted-foreground">
          {students.length === 0
            ? "No student profiles are visible in the directory yet."
            : "No students match your search."}
        </p>
      )}
    </main>
  );
}
