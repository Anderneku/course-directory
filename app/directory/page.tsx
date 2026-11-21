import { PageTransition } from "@/app/page-transition";
import { DirectoryPersonCard } from "@/components/directoryPersonCard";
import { Input } from "@/components/ui/input";
import { people } from "@/lib/people";
import { Search } from "lucide-react";

export default function DirectoryPage() {
  return (
    <PageTransition>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto border-2 border-white bg-background p-4 font-sans text-primary-foreground">
        <header className="flex items-center justify-center gap-4 p-4">
          <div className="relative w-full">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input className="pl-9" placeholder="Search" />
          </div>
        </header>
        <section className="grid w-full grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))] gap-4 p-4">
          {people.map((person) => (
            <DirectoryPersonCard
              key={person.id}
              person={person}
            />
          ))}
        </section>
      </div>
    </PageTransition>
  );
}
