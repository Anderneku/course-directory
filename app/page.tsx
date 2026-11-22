import { Suspense } from "react";
import { PageTransition } from "@/app/page-transition";
import { DirectoryCarousel } from "@/components/directoryCarousel";
import { getStudentDirectory } from "@/lib/data/students";
import Link from "next/link";

export default function Home() {
  return (
    <PageTransition>
      <HomePageContent />
    </PageTransition>
  );
}

function HomePageContent() {
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto border-2 border-white bg-background p-4 font-sans text-primary-foreground">
      <header className="flex items-center justify-center gap-4 p-4">
        <h1 className="cursor-default rounded-xl bg-primary p-4 font-sans text-2xl shadow-lg transition-all hover:scale-110 hover:rotate-12">
          200LVL
        </h1>
        <div className="flex flex-col">
          <h1 className="text-2xl">COMPUTER SCIENCE</h1>
          <h1 className="text-1xl w-fit border-b-4 border-dotted text-muted-foreground">
            COURSE DIRECTORY
          </h1>
        </div>
      </header>

      <section className="flex w-full flex-col items-center gap-4 p-4">
        <Link href="/directory">
          <div className="flex flex-col items-center gap-2">
            <h2
              title="Go to Course Directory!"
              className="cursor-pointer text-center text-2xl transition-all hover:text-primary hover:underline decoration-dotted"
            >
              Get Familiar With Your Course Mates!
            </h2>
            <span className="self-center text-sm text-muted-foreground">
              Check out the Course Directory!
            </span>
          </div>
        </Link>
        <Suspense
          fallback={
            <p className="p-8 text-center text-muted-foreground">
              Loading student profiles...
            </p>
          }
        >
          <HomeDirectoryPreview />
        </Suspense>
      </section>

      <section className="flex w-full flex-col items-center gap-4 p-4">
        <Link href="/quiz">
          <div className="flex flex-col items-center gap-2">
            <h2
              title="Take a Quiz!"
              className="cursor-pointer text-center text-2xl transition-all hover:text-primary hover:underline decoration-dotted"
            >
              How Well Do You Know Your Course Mates?
            </h2>
            <span className="self-center text-sm text-muted-foreground">
              Take a quiz using student profile photos.
            </span>
          </div>
        </Link>
      </section>
    </div>
  );
}

async function HomeDirectoryPreview() {
  const students = await getStudentDirectory();
  return <DirectoryCarousel students={students} />;
}
