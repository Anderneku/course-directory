"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Card } from "@/components/ui/card";
import { ProfilePhotoCarousel } from "@/components/profilePhotoCarousel";
import type { DirectoryStudent } from "@/lib/data/students";
import { useTelegramInitData } from "@/components/telegram/telegram-auth-context";
import { Button } from "@/components/ui/button";

type PersonProfileViewProps = {
  studentId: string;
};

function formatProfileValue(value: string | string[] | null) {
  return Array.isArray(value) ? value.join(", ") : value ?? "";
}

function getInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toLocaleUpperCase() ?? "")
    .join("");
}

export function PersonProfileView({ studentId }: PersonProfileViewProps) {
  const initData = useTelegramInitData();
  const [student, setStudent] = useState<DirectoryStudent | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    let isCancelled = false;
    const controller = new AbortController();

    async function loadStudent() {
      try {
        if (!initData) {
          throw new Error("Telegram authentication data is unavailable.");
        }

        const response = await fetch(
          `/api/students/${encodeURIComponent(studentId)}`,
          {
            headers: { "x-telegram-init-data": initData },
            cache: "no-store",
            signal: controller.signal,
          },
        );
        const result: unknown = await response.json();

        if (
          !response.ok ||
          !result ||
          typeof result !== "object" ||
          !("student" in result) ||
          !result.student
        ) {
          throw new Error(
            response.status === 401 || response.status === 403
              ? "Your Telegram session is no longer authorized. Reopen the Mini App and try again."
              : "Unable to load this student profile.",
          );
        }

        if (!isCancelled) {
          setStudent(result.student as DirectoryStudent);
          setErrorMessage("");
        }
      } catch (error) {
        if (isCancelled || controller.signal.aborted) return;
        setErrorMessage(
          error instanceof Error
            ? error.message
            : "Unable to load this student profile.",
        );
      }
    }

    void loadStudent();

    return () => {
      isCancelled = true;
      controller.abort();
    };
  }, [initData, retryCount, studentId]);

  if (!student) {
    return (
      <main className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
        <p
          className={
            errorMessage ? "text-sm text-destructive" : "text-sm text-muted-foreground"
          }
          role={errorMessage ? "alert" : undefined}
        >
          {errorMessage || "Loading student profile..."}
        </p>
        {errorMessage && (
          <Button
            onClick={() => {
              setErrorMessage("");
              setRetryCount((count) => count + 1);
            }}
            type="button"
            variant="outline"
          >
            Try again
          </Button>
        )}
      </main>
    );
  }

  const profilePhoto = student.photos.find(
    (photo) => photo.photo_type === "profile",
  );
  const additionalPhotos = student.photos.filter(
    (photo) => photo.photo_type === "additional",
  );
  const details = [
    { label: "Department", value: student.department },
    { label: "Academic level", value: student.academic_level },
    { label: "Bio", value: student.bio },
    { label: "Personality traits", value: student.personality_traits },
    { label: "Hobbies", value: student.hobbies },
    { label: "Free time activities", value: student.free_time_activities },
    { label: "Sports", value: student.sports },
    { label: "Music genres", value: student.music_genres },
    { label: "Music artists", value: student.music_artists },
    { label: "Favourite media", value: student.favourite_media },
    { label: "Conversation topics", value: student.conversation_topics },
    { label: "Interesting fact", value: student.interesting_fact },
    { label: "Wants to try", value: student.wants_to_try },
    { label: "Social personality", value: student.social_personality },
    { label: "Ideal free day", value: student.ideal_free_day },
    { label: "Passion", value: student.passion },
    {
      label: "Preferred group activities",
      value: student.preferred_group_activities,
    },
    {
      label: "Preferred conversation topics",
      value: student.preferred_conversation_topics,
    },
    { label: "Meeting preference", value: student.meeting_preference },
  ];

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

        <Card className="gap-0 overflow-hidden p-0 shadow-2xl shadow-black">
          <div className="grid md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
            <div className="relative aspect-square w-full overflow-hidden bg-muted md:aspect-auto md:min-h-96">
              {profilePhoto ? (
                <Image
                  src={profilePhoto.url}
                  alt={student.display_name}
                  fill
                  priority
                  unoptimized
                  sizes="(max-width: 768px) 100vw, 40vw"
                  className="object-cover object-[center_30%]"
                />
              ) : (
                <div className="flex size-full min-h-72 items-center justify-center bg-primary/10 text-7xl font-semibold text-primary">
                  {getInitials(student.display_name)}
                </div>
              )}
            </div>

            <div className="flex flex-col gap-6 p-6 sm:p-8">
              <div className="flex flex-col gap-2">
                <p className="text-sm font-medium uppercase tracking-wide text-muted-foreground">
                  Student profile
                </p>
                <h1 className="text-3xl font-semibold leading-tight sm:text-4xl">
                  {student.display_name}
                </h1>
              </div>

              {details
                .filter(({ value }) => formatProfileValue(value).trim())
                .map(({ label, value }) => (
                  <section
                    key={label}
                    className="flex flex-col gap-2 border-t border-border pt-4"
                  >
                    <h2 className="text-sm font-medium text-muted-foreground">
                      {label}
                    </h2>
                    <p className="whitespace-pre-wrap break-words text-base leading-6">
                      {formatProfileValue(value)}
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
                Photos shared by {student.display_name}
              </p>
            </div>
            {additionalPhotos.length > 0 ? (
              <ProfilePhotoCarousel
                photos={additionalPhotos}
                studentName={student.display_name}
              />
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
