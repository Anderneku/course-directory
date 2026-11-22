import { Suspense } from "react";
import { PageTransition } from "@/app/page-transition";
import { QuizGame } from "@/components/quizGame";
import { getStudentDirectory } from "@/lib/data/students";

export default function QuizPage() {
  return (
    <PageTransition>
      <main className="min-h-0 flex-1 overflow-y-auto p-4 text-primary-foreground">
        <div className="mx-auto flex w-full max-w-xl flex-col gap-6 py-4">
          <header className="flex flex-col gap-2 text-center">
            <p className="text-sm font-medium uppercase tracking-wide text-primary">
              Course mate challenge
            </p>
            <h1 className="text-3xl font-semibold leading-tight sm:text-4xl">
              How well do you know your course mates?
            </h1>
            <p className="text-muted-foreground">
              Identify course mates from their profile photos.
            </p>
          </header>
          <Suspense
            fallback={
              <p className="text-center text-muted-foreground">
                Loading student photos...
              </p>
            }
          >
            <QuizContent />
          </Suspense>
        </div>
      </main>
    </PageTransition>
  );
}

async function QuizContent() {
  const students = await getStudentDirectory();
  return <QuizGame students={students} />;
}
