"use client";

import { type FormEvent, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Check, Upload, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  getSavedProfile,
  saveProfile,
} from "@/lib/profileStorage";
import type { Person } from "@/lib/people";
import {
  meetingPreferenceOptions,
  socialPersonalityOptions,
} from "@/lib/studentProfile";

type ProfileEditorProps = {
  initialProfile: Person;
};

type TextProfileField =
  | "display_name"
  | "bio"
  | "personality_traits"
  | "free_time_activities"
  | "music_artists"
  | "favourite_media"
  | "conversation_topics"
  | "interesting_fact"
  | "wants_to_try"
  | "ideal_free_day"
  | "passion";

type ListProfileField =
  | "hobbies"
  | "sports"
  | "music_genres"
  | "preferred_group_activities"
  | "preferred_conversation_topics";

const maxPhotoCount = 4;
const maxPhotoSize = 256 * 1024;

function readPhoto(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error(`Could not read ${file.name}.`));
    };
    reader.onerror = () => reject(new Error(`Could not read ${file.name}.`));
    reader.readAsDataURL(file);
  });
}

function parseList(value: string) {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function displayList(value: string[]) {
  return value.join(", ");
}

export function ProfileEditor({ initialProfile }: ProfileEditorProps) {
  const [profile, setProfile] = useState(initialProfile);
  const [isReady, setIsReady] = useState(false);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">(
    "idle",
  );
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      try {
        const savedProfile = getSavedProfile(initialProfile.id);
        if (savedProfile) setProfile(savedProfile);
      } catch (error) {
        setErrorMessage(
          error instanceof Error
            ? error.message
            : "Could not load your profile.",
        );
      } finally {
        setIsReady(true);
      }
    }, 0);

    return () => window.clearTimeout(timeoutId);
  }, [initialProfile]);

  function updateTextField(field: TextProfileField, value: string) {
    setProfile((current) => ({ ...current, [field]: value }));
    setSaveState("idle");
  }

  function updateListField(field: ListProfileField, value: string) {
    setProfile((current) => ({ ...current, [field]: parseList(value) }));
    setSaveState("idle");
  }

  function addPhotos(files: FileList | null) {
    if (!files?.length) return;
    setErrorMessage("");

    const selectedFiles = Array.from(files);
    if (profile.photos.length + selectedFiles.length > maxPhotoCount) {
      setErrorMessage(`You can add up to ${maxPhotoCount} extra photos.`);
      return;
    }
    const nonImageFile = selectedFiles.find(
      (file) => !file.type.startsWith("image/"),
    );
    if (nonImageFile) {
      setErrorMessage("Choose image files to add to your profile.");
      return;
    }
    const oversizedFile = selectedFiles.find((file) => file.size > maxPhotoSize);
    if (oversizedFile) {
      setErrorMessage("Each photo must be 256 KB or smaller.");
      return;
    }

    void Promise.all(
      selectedFiles.map(async (file) => ({
        src: await readPhoto(file),
        alt: `${profile.display_name} shared photo`,
      })),
    )
      .then((uploadedPhotos) => {
        setProfile((current) => ({
          ...current,
          photos: [...current.photos, ...uploadedPhotos],
        }));
        setSaveState("idle");
      })
      .catch((error: unknown) => {
        setErrorMessage(
          error instanceof Error ? error.message : "Could not add these photos.",
        );
      });
  }

  function removePhoto(index: number) {
    setProfile((current) => ({
      ...current,
      photos: current.photos.filter((_, photoIndex) => photoIndex !== index),
    }));
    setSaveState("idle");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setSaveState("saving");

    await new Promise((resolve) => window.setTimeout(resolve, 300));
    try {
      const savedProfile: Person = {
        ...profile,
        display_name: profile.display_name.trim(),
        bio: profile.bio.trim(),
      };
      saveProfile(savedProfile);
      setProfile(savedProfile);
      setSaveState("saved");
    } catch (error) {
      setSaveState("idle");
      setErrorMessage(
        error instanceof Error ? error.message : "Could not save your profile.",
      );
    }
  }

  function textArea(
    field: TextProfileField,
    label: string,
    value: string,
    maxLength?: number,
  ) {
    return (
      <label className="flex flex-col gap-2 text-sm font-medium" key={field}>
        {label}
        <textarea
          className="min-h-20 w-full resize-y rounded-xl border border-input bg-input/30 px-3 py-2 text-base outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
          disabled={!isReady}
          maxLength={maxLength}
          value={value}
          onChange={(event) => updateTextField(field, event.target.value)}
        />
      </label>
    );
  }

  function listInput(field: ListProfileField, label: string, value: string[]) {
    return (
      <label className="flex flex-col gap-2 text-sm font-medium" key={field}>
        {label}
        <Input
          disabled={!isReady}
          placeholder="Separate items with commas"
          value={displayList(value)}
          onChange={(event) => updateListField(field, event.target.value)}
        />
      </label>
    );
  }

  const socialPersonality = profile.social_personality ?? "";
  const meetingPreference = profile.meeting_preference ?? "";

  return (
    <main className="min-h-0 flex-1 overflow-y-auto p-4 text-primary-foreground">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-4">
        <header className="flex flex-col gap-2">
          <p className="text-sm font-medium uppercase tracking-wide text-primary">
            Your space
          </p>
          <h1 className="text-3xl font-semibold leading-tight sm:text-4xl">
            Make it yours
          </h1>
          <p className="max-w-2xl text-muted-foreground">
            Profile fields use the same names and value types as the
            student_profiles table. Changes are saved in this browser; Supabase
            is not connected yet.
          </p>
        </header>

        <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
          <Card className="gap-0 overflow-hidden p-0 shadow-2xl shadow-black">
            <div className="grid md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
              <div className="relative aspect-square w-full overflow-hidden">
                <Image
                  src={profile.src}
                  alt={profile.alt}
                  fill
                  priority
                  sizes="(max-width: 768px) 100vw, 40vw"
                  className="object-cover object-[center_30%]"
                />
              </div>

              <div className="flex flex-col gap-6 p-6 sm:p-8">
                <label className="flex flex-col gap-2 text-sm font-medium">
                  Display name
                  <Input
                    disabled={!isReady}
                    required
                    value={profile.display_name}
                    onChange={(event) =>
                      updateTextField("display_name", event.target.value)
                    }
                  />
                </label>

                <div className="flex flex-col gap-4 border-t border-border pt-6">
                  <h2 className="text-xl font-semibold">Profile introduction</h2>
                  {textArea("bio", "Bio", profile.bio, 300)}
                  {textArea(
                    "personality_traits",
                    "Personality traits",
                    profile.personality_traits,
                  )}
                </div>

                <div className="flex flex-col gap-4 border-t border-border pt-6">
                  <h2 className="text-xl font-semibold">Interests and free time</h2>
                  {listInput("hobbies", "Hobbies", profile.hobbies)}
                  {textArea(
                    "free_time_activities",
                    "Free time activities",
                    profile.free_time_activities,
                  )}
                  {listInput("sports", "Sports", profile.sports)}
                  {textArea("ideal_free_day", "Ideal free day", profile.ideal_free_day)}
                  {textArea("passion", "Passion", profile.passion)}
                </div>

                <div className="flex flex-col gap-4 border-t border-border pt-6">
                  <h2 className="text-xl font-semibold">Music and media</h2>
                  {listInput("music_genres", "Music genres", profile.music_genres)}
                  {textArea("music_artists", "Music artists", profile.music_artists)}
                  {textArea("favourite_media", "Favourite media", profile.favourite_media)}
                </div>

                <div className="flex flex-col gap-4 border-t border-border pt-6">
                  <h2 className="text-xl font-semibold">Conversation starters</h2>
                  {textArea(
                    "conversation_topics",
                    "Conversation topics",
                    profile.conversation_topics,
                  )}
                  {textArea(
                    "interesting_fact",
                    "Interesting fact",
                    profile.interesting_fact,
                  )}
                  {textArea("wants_to_try", "Wants to try", profile.wants_to_try)}
                </div>

                <div className="flex flex-col gap-4 border-t border-border pt-6">
                  <h2 className="text-xl font-semibold">Social preferences</h2>
                  <label className="flex flex-col gap-2 text-sm font-medium">
                    Social personality
                    <select
                      className="min-h-10 rounded-xl border border-input bg-input/30 px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
                      disabled={!isReady}
                      value={socialPersonality}
                      onChange={(event) => {
                        const value = event.target.value;
                        setProfile((current) => ({
                          ...current,
                          social_personality:
                            socialPersonalityOptions.find(
                              (option) => option === value,
                            ) ?? null,
                        }));
                        setSaveState("idle");
                      }}
                    >
                      <option value="">Not specified</option>
                      {socialPersonalityOptions.map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                    </select>
                  </label>
                  {listInput(
                    "preferred_group_activities",
                    "Preferred group activities",
                    profile.preferred_group_activities,
                  )}
                  {listInput(
                    "preferred_conversation_topics",
                    "Preferred conversation topics",
                    profile.preferred_conversation_topics,
                  )}
                  <label className="flex flex-col gap-2 text-sm font-medium">
                    Meeting preference
                    <select
                      className="min-h-10 rounded-xl border border-input bg-input/30 px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
                      disabled={!isReady}
                      value={meetingPreference}
                      onChange={(event) => {
                        const value = event.target.value;
                        setProfile((current) => ({
                          ...current,
                          meeting_preference:
                            meetingPreferenceOptions.find(
                              (option) => option === value,
                            ) ?? null,
                        }));
                        setSaveState("idle");
                      }}
                    >
                      <option value="">Not specified</option>
                      {meetingPreferenceOptions.map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex items-center gap-3 text-sm font-medium">
                    <input
                      checked={profile.is_visible}
                      disabled={!isReady}
                      onChange={(event) => {
                        setProfile((current) => ({
                          ...current,
                          is_visible: event.target.checked,
                        }));
                        setSaveState("idle");
                      }}
                      type="checkbox"
                    />
                    Show my profile in the directory (is_visible)
                  </label>
                </div>
              </div>
            </div>
          </Card>

          <Card className="gap-4 p-4 shadow-xl shadow-black sm:p-6">
            <div className="flex flex-col gap-2">
              <h2 className="text-xl font-semibold">Your photos</h2>
              <p className="text-sm text-muted-foreground">
                Add up to {maxPhotoCount} extra photos. Each file must be 256 KB
                or smaller. Photo uploads are preview-only until Supabase
                Storage is connected.
              </p>
            </div>
            <label className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 self-start rounded-xl border border-border bg-input/30 px-4 text-sm font-medium transition-colors hover:bg-input/50 has-[:disabled]:pointer-events-none has-[:disabled]:opacity-50">
              <Upload aria-hidden="true" className="size-4" />
              Choose photos
              <input
                accept="image/*"
                className="sr-only"
                disabled={!isReady || profile.photos.length >= maxPhotoCount}
                multiple
                onChange={(event) => {
                  addPhotos(event.target.files);
                  event.target.value = "";
                }}
                type="file"
              />
            </label>
            {profile.photos.length > 0 && (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                {profile.photos.map((photo, index) => (
                  <div
                    key={`${photo.src.slice(0, 40)}-${index}`}
                    className="relative aspect-square overflow-hidden rounded-xl border border-border"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={photo.src}
                      alt={photo.alt}
                      className="size-full object-cover"
                    />
                    <Button
                      aria-label={`Remove photo ${index + 1}`}
                      className="absolute right-2 top-2 size-8 bg-background/80"
                      disabled={!isReady}
                      onClick={() => removePhoto(index)}
                      type="button"
                      variant="outline"
                    >
                      <Trash2 aria-hidden="true" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <div className="sticky bottom-4 z-10 flex flex-col gap-3 rounded-2xl border border-border bg-background/95 p-4 shadow-xl backdrop-blur-md sm:flex-row sm:items-center sm:justify-between">
            <div aria-live="polite" className="min-h-6 text-sm">
              {errorMessage ? (
                <p className="text-destructive">{errorMessage}</p>
              ) : saveState === "saved" ? (
                <p className="flex items-center gap-2 text-green-400">
                  <Check aria-hidden="true" className="size-4" />
                  Your profile changes are saved on this device.
                </p>
              ) : (
                <p className="text-muted-foreground">
                  Profile data matches the student_profiles columns; saving is
                  still local to this browser.
                </p>
              )}
            </div>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Link
                href="/profile/me"
                className="inline-flex min-h-9 items-center justify-center rounded-4xl border border-border bg-input/30 px-4 text-sm font-medium transition-colors hover:bg-input/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                Preview your profile
              </Link>
              <Button disabled={!isReady || saveState === "saving"} type="submit">
                {saveState === "saving" ? (
                  "Saving..."
                ) : saveState === "saved" ? (
                  <>
                    <Check aria-hidden="true" />
                    Saved
                  </>
                ) : (
                  "Save changes"
                )}
              </Button>
            </div>
          </div>
        </form>
      </div>
    </main>
  );
}
