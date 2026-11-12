import { DirectoryCard } from "@/components/directoryCard";
import { Button } from "@/components/ui/button";
import Image from "next/image";

export default function Home() {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto border-2 border-white bg-background p-4 font-sans text-primary-foreground">
      {/* Header */}
      <header className="flex items-center justify-center gap-4 p-4">
        <h1 className="cursor-default rounded-xl bg-primary  p-4 font-sans text-2xl shadow-lg transition-all hover:scale-110 hover:rotate-12">
          200LVL
        </h1>
        <div className="flex flex-col">
          <h1 className="text-2xl">
            COMPUTER SCIENCE
          </h1>
          <h1 className="text-1xl text-muted-foreground w-fit border-b-4 border-dotted">
            COURSE DIRECTORY
          </h1>
        </div>
      </header>

      {/* Main Content */}
      <section className="p-4 w-full flex flex-col gap-4 items-center ">
        <h1 className="text-2xl text-center">Get Familiar With Your Course Mates!</h1>
        <DirectoryCard />
      </section>

      {/* How Well Do You Know Your Course Mates? */}
    </div>
  );
}
