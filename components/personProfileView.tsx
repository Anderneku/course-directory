"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Card } from "@/components/ui/card";
import { ProfilePhotoCarousel } from "@/components/profilePhotoCarousel";
import { getSavedProfile } from "@/lib/profileStorage";
import type { Person } from "@/lib/people";

type PersonProfileViewProps = {
  initialPerson: Person;
};

export function PersonProfileView({
  initialPerson,
}: PersonProfileViewProps) {
  const [person, setPerson] = useState(initialPerson);
  const [storageError, setStorageError] = useState("");

  useEffect(() => {
    if (initialPerson.id !== "me") return;

    const timeoutId = window.setTimeout(() => {
      try {
        const savedProfile = getSavedProfile(initialPerson.id);
        if (savedProfile) setPerson(savedProfile);
      } catch (error) {
        setStorageError(
          error instanceof Error
            ? error.message
            : "Could not load this profile.",
        );
      }
    }, 0);

    return () => window.clearTimeout(timeoutId);
  }, [initialPerson]);

  return (
    <main className="min-h-0 flex-1 overflow-y-auto p-4 text-primary-foreground">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-4">
        <Link
          href="/directory"
          className="inline-flex min-h-10 items-center gap-2 self-start rounded-xl px-4 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          Back to directory
        </Link>
        {person.id === "me" && (
          <Link
            href="/profile"
            className="inline-flex min-h-10 items-center self-start rounded-xl border border-border px-4 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            Edit your profile
          </Link>
        )}

        {storageError && (
          <p role="alert" className="text-sm text-destructive">
            {storageError}
          </p>
        )}

        <Card className="gap-0 overflow-hidden p-0 shadow-2xl shadow-black">
          <div className="grid md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
            <div className="relative aspect-square w-full overflow-hidden md:aspect-auto md:min-h-96">
              <Image
                src={person.src}
                alt={person.alt}
                fill
                priority
                sizes="(max-width: 768px) 100vw, 40vw"
                className="object-cover object-[center_30%]"
              />
            </div>

            <div className="flex flex-col gap-6 p-6 sm:p-8">
              <div className="flex flex-col gap-2">
                <p className="text-sm font-medium uppercase tracking-wide text-muted-foreground">
                  Course mate
                </p>
                <h1 className="text-3xl font-semibold leading-tight sm:text-4xl">
                  {person.firstName} {person.lastName}
                </h1>
              </div>

              {person.nickname && (
                <section className="flex flex-col gap-2 border-t border-border pt-4">
                  <h2 className="text-sm font-medium text-muted-foreground">
                    Nickname
                  </h2>
                  <p className="text-base leading-6">{person.nickname}</p>
                </section>
              )}

              {person.details
                .filter((detail) => detail.label.trim() && detail.value.trim())
                .map((detail, index) => (
                  <section
                    key={`${detail.label}-${index}`}
                    className="flex flex-col gap-2 border-t border-border pt-4"
                  >
                    <h2 className="text-sm font-medium text-muted-foreground">
                      {detail.label}
                    </h2>
                    <p className="whitespace-pre-wrap break-words text-base leading-6">
                      {detail.value}
                    </p>
                  </section>
                ))}
            </div>
          </div>
        </Card>

        <section aria-labelledby="profile-photos-heading">
          <Card className="gap-4 p-4 shadow-xl shadow-black sm:p-6">
            <div className="flex flex-col gap-1">
              <h2 id="profile-photos-heading" className="text-xl font-semibold">
                More photos
              </h2>
              <p className="text-sm text-muted-foreground">
                Photos shared by {person.firstName}
              </p>
            </div>
            {person.photos.length > 0 ? (
              <ProfilePhotoCarousel photos={person.photos} />
            ) : (
              <p className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
                No additional photos yet.
              </p>
            )}
          </Card>
        </section>
      </div>
    </main>
  );
}
