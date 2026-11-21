"use client";

import { type FormEvent, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Check, Plus, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { getSavedProfile, saveProfile } from "@/lib/profileStorage";
import type { Person } from "@/lib/people";

type ProfileEditorProps = {
  initialProfile: Person;
};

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

  function updateField(field: "firstName" | "lastName" | "nickname", value: string) {
    setProfile((current) => ({ ...current, [field]: value }));
    setSaveState("idle");
  }

  function updateDetail(
    index: number,
    field: "label" | "value",
    value: string,
  ) {
    setProfile((current) => ({
      ...current,
      details: current.details.map((detail, detailIndex) =>
        detailIndex === index ? { ...detail, [field]: value } : detail,
      ),
    }));
    setSaveState("idle");
  }

  function removeDetail(index: number) {
    setProfile((current) => ({
      ...current,
      details: current.details.filter((_, detailIndex) => detailIndex !== index),
    }));
    setSaveState("idle");
  }

  function addDetail() {
    setProfile((current) => ({
      ...current,
      details: [...current.details, { label: "", value: "" }],
    }));
    setSaveState("idle");
  }

  async function addPhotos(files: FileList | null) {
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

    try {
      const uploadedPhotos = await Promise.all(
        selectedFiles.map(async (file) => ({
          src: await readPhoto(file),
          alt: `${profile.firstName} ${profile.lastName} shared photo`,
        })),
      );
      setProfile((current) => ({
        ...current,
        photos: [...current.photos, ...uploadedPhotos],
      }));
      setSaveState("idle");
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Could not add these photos.",
      );
    }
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
      saveProfile(profile);
      setSaveState("saved");
    } catch (error) {
      setSaveState("idle");
      setErrorMessage(
        error instanceof Error ? error.message : "Could not save your profile.",
      );
    }
  }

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
            Tell your course mates a little about you. Your saved details will
            appear on your profile.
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
                <div className="flex flex-col gap-4">
                  <h2 className="text-xl font-semibold">Your name</h2>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="flex flex-col gap-2 text-sm font-medium">
                      First name
                      <Input
                        autoComplete="given-name"
                        disabled={!isReady}
                        maxLength={60}
                        required
                        value={profile.firstName}
                        onChange={(event) =>
                          updateField("firstName", event.target.value)
                        }
                      />
                    </label>
                    <label className="flex flex-col gap-2 text-sm font-medium">
                      Last name
                      <Input
                        autoComplete="family-name"
                        disabled={!isReady}
                        maxLength={60}
                        required
                        value={profile.lastName}
                        onChange={(event) =>
                          updateField("lastName", event.target.value)
                        }
                      />
                    </label>
                  </div>
                  <label className="flex flex-col gap-2 text-sm font-medium">
                    Nickname
                    <Input
                      disabled={!isReady}
                      maxLength={60}
                      placeholder="What do your friends call you?"
                      value={profile.nickname}
                      onChange={(event) =>
                        updateField("nickname", event.target.value)
                      }
                    />
                  </label>
                </div>

                <div className="flex flex-col gap-4 border-t border-border pt-6">
                  <div>
                    <h2 className="text-xl font-semibold">About you</h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Add, rename, or remove fields to make the profile yours.
                    </p>
                  </div>

                  {profile.details.map((detail, index) => (
                    <fieldset
                      key={index}
                      className="flex flex-col gap-3 rounded-xl border border-border bg-background/50 p-4"
                    >
                      <div className="flex items-end gap-3">
                        <label className="flex min-w-0 flex-1 flex-col gap-2 text-sm font-medium">
                          Field name
                          <Input
                            disabled={!isReady}
                            maxLength={40}
                            placeholder="e.g. Hobbies"
                            value={detail.label}
                            onChange={(event) =>
                              updateDetail(index, "label", event.target.value)
                            }
                          />
                        </label>
                        <Button
                          aria-label={`Remove ${detail.label || "profile"} field`}
                          className="size-9"
                          disabled={!isReady}
                          onClick={() => removeDetail(index)}
                          type="button"
                          variant="ghost"
                        >
                          <Trash2 aria-hidden="true" />
                        </Button>
                      </div>
                      <label className="flex flex-col gap-2 text-sm font-medium">
                        Details
                        <textarea
                          className="min-h-20 w-full resize-y rounded-xl border border-input bg-input/30 px-3 py-2 text-base outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
                          disabled={!isReady}
                          maxLength={500}
                          placeholder="Write a little about yourself"
                          value={detail.value}
                          onChange={(event) =>
                            updateDetail(index, "value", event.target.value)
                          }
                        />
                      </label>
                    </fieldset>
                  ))}

                  <Button
                    className="self-start"
                    disabled={!isReady}
                    onClick={addDetail}
                    type="button"
                    variant="outline"
                  >
                    <Plus aria-hidden="true" />
                    Add a field
                  </Button>
                </div>
              </div>
            </div>
          </Card>

          <Card className="gap-4 p-4 shadow-xl shadow-black sm:p-6">
            <div className="flex flex-col gap-2">
              <h2 className="text-xl font-semibold">Your photos</h2>
              <p className="text-sm text-muted-foreground">
                Add up to {maxPhotoCount} extra photos. Each file must be 256 KB
                or smaller.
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
                  void addPhotos(event.target.files);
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
                  Your profile preview is updated on this device.
                </p>
              ) : (
                <p className="text-muted-foreground">
                  Changes are stored in this browser; no account or server is connected yet.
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
