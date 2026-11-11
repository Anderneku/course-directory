import { Button } from "@/components/ui/button";
import Image from "next/image";

export default function Home() {
  return (
    <div className="flex flex-col flex-1 border-2 border-white gap-4 p-4 bg-background font-sans text-primary-foreground">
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
      <hr />
      
      {/* Main Content */}
      <section>
        <h1>Find Out More Abou</h1>
      </section>
    </div>
  );
}
