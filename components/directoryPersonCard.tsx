import Image from "next/image";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import type { Person } from "@/lib/people";

type DirectoryPersonCardProps = {
  person: Person;
};

export function DirectoryPersonCard({ person }: DirectoryPersonCardProps) {
  return (
    <Link
      href={`/profile/${encodeURIComponent(person.id)}`}
      aria-label={`View ${person.firstName} ${person.lastName}'s profile`}
      className="block rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
    >
      <Card className="w-full gap-0 overflow-hidden p-0 shadow-2xl shadow-black transition-all ease-out hover:-translate-y-1 hover:shadow-primary">
        <div className="relative aspect-square w-full overflow-hidden">
          <Image
            src={person.src}
            alt={person.alt}
            fill
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 20vw"
            className="object-cover object-[center_30%]"
          />
        </div>
        <div className="flex min-h-20 flex-col items-center justify-center gap-1 px-4 py-3 text-center">
          <span className="w-full break-words text-base font-semibold leading-6 sm:text-lg">
            {person.firstName}
          </span>
          <span className="w-full break-words text-base leading-6 text-muted-foreground sm:text-lg">
            {person.lastName}
          </span>
        </div>
      </Card>
    </Link>
  );
}
