import Image from "next/image";
import Link from "next/link";
import { Card, CardHeader, CardTitle } from "./ui/card";
import type { Person } from "@/lib/people";

type DirectoryCardProps = {
    person: Person;
};

export function DirectoryCard({ person }: DirectoryCardProps) {
    return (
        <div className="float-card w-full max-w-64">
            <Link
                href={`/profile/${encodeURIComponent(person.id)}`}
                aria-label={`View ${person.firstName} ${person.lastName}'s profile`}
                className="block rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
            >
                <Card className="w-full cursor-pointer overflow-hidden pt-0 shadow-2xl shadow-black transition-all ease-out hover:scale-105 hover:rotate-3 hover:shadow-primary">
                    <div className="relative aspect-square w-full overflow-hidden">
                        <Image
                            src={person.src}
                            alt={person.alt}
                            fill
                            sizes="(max-width: 640px) 80vw, 256px"
                            className="object-cover object-[center_30%]"
                        />
                    </div>
                    <CardHeader className="flex w-full justify-center">
                        <CardTitle>
                            {person.firstName} {person.lastName}
                        </CardTitle>
                    </CardHeader>
                </Card>
            </Link>
        </div>
    );
}