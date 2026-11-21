import { PageTransition } from "@/app/page-transition";
import { DirectoryCarousel } from "@/components/directoryCarousel";
import { QuizDemo } from "@/components/quizDemo";
import { people } from "@/lib/people";
import Link from "next/link";

export default function Home() {
  return (
    <PageTransition>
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
              <h1
                title="Go to Course Directory!"
                className="cursor-pointer text-center text-2xl transition-all hover:text-primary hover:underline decoration-dotted"
              >
                Get Familiar With Your Course Mates!
              </h1>
              <span className="self-center text-sm text-muted-foreground">
                Check out the Course Directory!
              </span>
            </div>
          </Link>
          <DirectoryCarousel people={people} />
        </section>

        <section className="flex w-full flex-col items-center gap-4 p-4">
          <Link href="/quiz">
            <div className="flex flex-col items-center gap-2">
              <h1
                title="Take a Quiz!"
                className="cursor-pointer text-center text-2xl transition-all hover:text-primary hover:underline decoration-dotted"
              >
                How Well Do You Know Your Course Mates?
              </h1>
              <span className="self-center text-sm text-muted-foreground">
                Take a quiz now!
              </span>
            </div>
          </Link>
          <QuizDemo people={people} />
        </section>
      </div>
    </PageTransition>
  );
}
