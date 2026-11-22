import Image from "next/image";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import type { DirectoryStudent } from "@/lib/data/students";

type StudentCardProps = {
  student: DirectoryStudent;
  hideName?: boolean;
};

function getInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toLocaleUpperCase() ?? "")
    .join("");
}

export function StudentCard({ student, hideName = false }: StudentCardProps) {
  const profilePhoto = student.photos.find(
    (photo) => photo.photo_type === "profile",
  );
  const card = (
    <Card
      className={`w-full gap-0 overflow-hidden p-0 shadow-2xl shadow-black ${
        hideName ? "" : "transition-all ease-out hover:-translate-y-1 hover:shadow-primary"
      }`}
    >
      <div className="relative aspect-square w-full overflow-hidden bg-muted">
        {profilePhoto ? (
          <Image
            src={profilePhoto.url}
            alt={hideName ? "Student profile photo" : student.display_name}
            fill
            unoptimized
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 20vw"
            className="object-cover object-[center_30%]"
          />
        ) : (
          <div
            aria-label={hideName ? "Student profile photo unavailable" : undefined}
            className="flex size-full items-center justify-center bg-primary/10 text-5xl font-semibold text-primary"
          >
            {getInitials(student.display_name)}
          </div>
        )}
      </div>
      {!hideName && (
        <div className="flex flex-col gap-1 p-4 text-center">
          <h2 className="break-words text-base font-semibold leading-6 sm:text-lg">
            {student.display_name}
          </h2>
          <p className="text-sm text-muted-foreground">
            {student.department} · {student.academic_level}
          </p>
        </div>
      )}
    </Card>
  );

  if (hideName) {
    return <div className="w-full max-w-64">{card}</div>;
  }

  return (
    <Link
      href={`/profile/${encodeURIComponent(student.id)}`}
      aria-label={`View ${student.display_name}'s profile`}
      className="block w-full rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
    >
      {card}
    </Link>
  );
}
