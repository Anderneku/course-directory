"use client";

import { ChangeEvent, FormEvent, useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { AlertCircle, Camera, Check, LoaderCircle, Plus, RotateCcw, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useTelegramInitData } from "@/components/telegram/telegram-auth-context";
import { uploadProfilePhoto } from "@/lib/profile/upload-photo";

type Profile = {
  student_id: string;
  display_name: string;
  bio: string;
  personality_traits: string;
  hobbies: string[];
  free_time_activities: string;
  sports: string[];
  music_genres: string[];
  music_artists: string;
  favourite_media: string;
  conversation_topics: string;
  interesting_fact: string;
  wants_to_try: string;
  social_personality: string | null;
  ideal_free_day: string;
  passion: string;
  preferred_group_activities: string[];
  preferred_conversation_topics: string[];
  meeting_preference: string | null;
  is_visible: boolean;
};

type ProfilePhoto = {
  id: string;
  photoType: "profile" | "additional";
  sortOrder: number;
  url: string;
  createdAt: string;
};

type TextField = { key: keyof Profile; label: string; max: number; multiline?: boolean };

const arrayKeys = [
  ["hobbies", "Hobbies"],
  ["sports", "Sports"],
  ["music_genres", "Music genres"],
  ["preferred_group_activities", "Preferred group activities"],
  ["preferred_conversation_topics", "Preferred conversation topics"],
] as const;

const basicFields: TextField[] = [
  { key: "display_name", label: "Display name", max: 100 },
  { key: "bio", label: "Bio", max: 2000, multiline: true },
  { key: "personality_traits", label: "Personality traits", max: 500, multiline: true },
];

const interestFields: TextField[] = [
  { key: "free_time_activities", label: "Free time activities", max: 1000, multiline: true },
  { key: "music_artists", label: "Music artists", max: 1000, multiline: true },
  { key: "favourite_media", label: "Favourite media", max: 1000, multiline: true },
];

const gettingFields: TextField[] = [
  { key: "conversation_topics", label: "Conversation topics", max: 1000, multiline: true },
  { key: "interesting_fact", label: "Interesting fact", max: 1000, multiline: true },
  { key: "wants_to_try", label: "What I want to try", max: 1000, multiline: true },
  { key: "passion", label: "My passion", max: 1000, multiline: true },
  { key: "ideal_free_day", label: "My ideal free day", max: 1000, multiline: true },
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getMessage(result: unknown, fallback: string) {
  return isRecord(result) && typeof result.message === "string" ? result.message : fallback;
}

function normalizeProfile(value: Profile): Profile {
  return {
    ...value,
    hobbies: value.hobbies ?? [],
    sports: value.sports ?? [],
    music_genres: value.music_genres ?? [],
    preferred_group_activities: value.preferred_group_activities ?? [],
    preferred_conversation_topics: value.preferred_conversation_topics ?? [],
  };
}

function ArrayEditor({
  label,
  values,
  onChange,
}: {
  label: string;
  values: string[];
  onChange: (values: string[]) => void;
}) {
  const [entry, setEntry] = useState("");
  const [error, setError] = useState("");

  function addEntry() {
    const value = entry.trim();
    if (!value) {
      setError("Enter an item before adding it.");
      return;
    }
    if (value.length > 100) {
      setError("Each item must be 100 characters or fewer.");
      return;
    }
    if (values.length >= 30) {
      setError("You can add up to 30 items.");
      return;
    }
    if (values.some((item) => item.toLocaleLowerCase() === value.toLocaleLowerCase())) {
      setError("This item has already been added.");
      return;
    }
    onChange([...values, value]);
    setEntry("");
    setError("");
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <label className="text-sm font-semibold">{label}</label>
        <span className="text-xs text-muted-foreground">{values.length}/30</span>
      </div>
      <div className="flex gap-2">
        <Input
          value={entry}
          maxLength={100}
          onChange={(event) => setEntry(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              addEntry();
            }
          }}
          placeholder={`Add ${label.toLowerCase()}`}
        />
        <Button type="button" size="icon" variant="outline" onClick={addEntry} aria-label={`Add ${label}`}>
          <Plus />
        </Button>
      </div>
      {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
      {values.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {values.map((value, index) => (
            <span key={`${value}-${index}`} className="inline-flex max-w-full items-center rounded-full bg-muted px-3 py-1.5 text-xs">
              <span className="truncate">{value}</span>
              <button
                type="button"
                onClick={() => onChange(values.filter((_, itemIndex) => itemIndex !== index))}
                className="ml-2 inline-flex size-5 items-center justify-center rounded-full text-muted-foreground hover:bg-background hover:text-foreground"
                aria-label={`Remove ${value}`}
              >
                <Trash2 className="size-3" />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function TextEditor({
  field,
  value,
  onChange,
}: {
  field: TextField;
  value: string;
  onChange: (value: string) => void;
}) {
  const id = `profile-${String(field.key)}`;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={id} className="text-sm font-semibold">{field.label}</label>
        <span className="text-xs text-muted-foreground">{value.length}/{field.max}</span>
      </div>
      {field.multiline ? (
        <textarea
          id={id}
          value={value}
          maxLength={field.max}
          onChange={(event) => onChange(event.target.value)}
          rows={3}
          className="w-full resize-y rounded-xl border border-input bg-input/30 px-3 py-2 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
        />
      ) : (
        <Input id={id} value={value} maxLength={field.max} onChange={(event) => onChange(event.target.value)} />
      )}
    </div>
  );
}

export function ProfileEditor() {
  const initData = useTelegramInitData();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [savedProfile, setSavedProfile] = useState<Profile | null>(null);
  const [photos, setPhotos] = useState<ProfilePhoto[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [photoLoading, setPhotoLoading] = useState("");
  const [uploading, setUploading] = useState(false);
  const profileInput = useRef<HTMLInputElement>(null);
  const additionalInput = useRef<HTMLInputElement>(null);

  const loadProfile = useCallback(async (signal?: AbortSignal) => {
    if (!initData) {
      setLoading(false);
      setLoadError("Telegram authentication data is unavailable. Reopen this page from the Mini App.");
      return;
    }
    try {
      const response = await fetch("/api/profile", {
        headers: { "x-telegram-init-data": initData },
        cache: "no-store",
        signal,
      });
      const result: unknown = await response.json();
      if (!response.ok || !isRecord(result) || result.success !== true) {
        throw new Error(getMessage(result, "Unable to load your profile."));
      }
      if (!isRecord(result.profile) || !Array.isArray(result.photos)) {
        throw new Error("The server returned an unexpected profile response.");
      }
      const loaded = normalizeProfile(result.profile as unknown as Profile);
      setProfile(loaded);
      setSavedProfile(loaded);
      setPhotos(result.photos as ProfilePhoto[]);
      setLoadError("");
    } catch (loadFailure) {
      if (loadFailure instanceof Error && loadFailure.name === "AbortError") return;
      setLoadError(loadFailure instanceof Error ? loadFailure.message : "Unable to load your profile.");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [initData]);

  useEffect(() => {
    const controller = new AbortController();
    const timerId = window.setTimeout(() => {
      void loadProfile(controller.signal);
    }, 0);
    return () => {
      window.clearTimeout(timerId);
      controller.abort();
    };
  }, [loadProfile]);

  const dirty = profile !== null && savedProfile !== null &&
    JSON.stringify(profile) !== JSON.stringify(savedProfile);

  function updateField<K extends keyof Profile>(key: K, value: Profile[K]) {
    setProfile((current) => current ? { ...current, [key]: value } : current);
    setMessage("");
    setError("");
  }

  async function saveProfile(event: FormEvent) {
    event.preventDefault();
    if (!profile || !savedProfile || !initData || saving || !dirty) return;
    setSaving(true);
    setMessage("");
    setError("");

    const updates: Partial<Profile> = {};
    for (const key of Object.keys(profile) as (keyof Profile)[]) {
      if (key !== "student_id" && JSON.stringify(profile[key]) !== JSON.stringify(savedProfile[key])) {
        Object.assign(updates, { [key]: profile[key] });
      }
    }

    try {
      const response = await fetch("/api/profile", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-telegram-init-data": initData,
        },
        body: JSON.stringify(updates),
        cache: "no-store",
      });
      const result: unknown = await response.json();
      if (!response.ok || !isRecord(result) || result.success !== true) {
        throw new Error(getMessage(result, "Unable to save your profile."));
      }
      if (!isRecord(result.profile)) throw new Error("The server returned an unexpected save response.");
      const saved = normalizeProfile(result.profile as unknown as Profile);
      setProfile(saved);
      setSavedProfile(saved);
      setMessage("Your profile changes were saved.");
    } catch (saveFailure) {
      setError(saveFailure instanceof Error ? saveFailure.message : "Unable to save your profile.");
    } finally {
      setSaving(false);
    }
  }

  async function finalizePhoto(file: File, photoType: "profile" | "additional") {
    if (!initData) throw new Error("Telegram authentication is unavailable.");
    const uploaded = await uploadProfilePhoto(file, photoType, initData);
    const response = await fetch("/api/profile/photos/finalise", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-telegram-init-data": initData,
      },
      body: JSON.stringify({
        photoType,
        storagePath: uploaded.storagePath,
        mimeType: uploaded.mimeType,
        fileSize: uploaded.fileSize,
      }),
      cache: "no-store",
    });
    const result: unknown = await response.json();
    if (!response.ok || !isRecord(result) || result.success !== true) {
      throw new Error(getMessage(result, "Unable to save the photo."));
    }
  }

  async function handleProfilePhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setPhotoLoading("profile");
    setError("");
    try {
      await finalizePhoto(file, "profile");
      await loadProfile();
      setMessage("Your profile photo was updated.");
    } catch (photoFailure) {
      setError(photoFailure instanceof Error ? photoFailure.message : "Unable to update your profile photo.");
    } finally {
      setPhotoLoading("");
    }
  }

  async function handleAdditionalPhotos(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (!files.length) return;
    const remaining = 5 - photos.filter((photo) => photo.photoType === "additional").length;
    const selected = files.slice(0, Math.max(0, remaining));
    if (!selected.length) return;

    setUploading(true);
    setError("");
    let successes = 0;
    for (const file of selected) {
      try {
        await finalizePhoto(file, "additional");
        successes += 1;
      } catch (photoFailure) {
        setError(photoFailure instanceof Error ? photoFailure.message : "Some photos could not be uploaded.");
      }
    }
    setUploading(false);
    if (successes > 0) {
      await loadProfile();
      setMessage(`${successes} additional ${successes === 1 ? "photo" : "photos"} added.`);
    }
  }

  async function deletePhoto(photo: ProfilePhoto) {
    if (!initData || !window.confirm("Delete this additional photo?")) return;
    setPhotoLoading(photo.id);
    setError("");
    try {
      const response = await fetch(`/api/profile/photos/${photo.id}`, {
        method: "DELETE",
        headers: { "x-telegram-init-data": initData },
        cache: "no-store",
      });
      const result: unknown = await response.json();
      if (!response.ok || !isRecord(result) || result.success !== true) {
        throw new Error(getMessage(result, "Unable to delete the photo."));
      }
      await loadProfile();
      setMessage("Additional photo deleted.");
    } catch (deleteFailure) {
      setError(deleteFailure instanceof Error ? deleteFailure.message : "Unable to delete the photo.");
    } finally {
      setPhotoLoading("");
    }
  }

  if (loading) {
    return (
      <div className="mx-auto flex min-h-64 w-full max-w-3xl items-center justify-center">
        <LoaderCircle className="size-7 animate-spin text-primary" aria-label="Loading profile" />
      </div>
    );
  }

  if (loadError || !profile) {
    return (
      <Card className="mx-auto max-w-md p-6 text-center">
        <AlertCircle className="mx-auto size-8 text-destructive" />
        <CardTitle className="mt-3">Profile unavailable</CardTitle>
        <CardDescription className="mt-2">{loadError || "No profile record was found."}</CardDescription>
        {initData && (
          <Button className="mt-4" variant="outline" onClick={() => {
            setLoading(true);
            void loadProfile();
          }}>Try again</Button>
        )}
      </Card>
    );
  }

  const profilePhoto = photos.find((photo) => photo.photoType === "profile");
  const additionalPhotos = photos.filter((photo) => photo.photoType === "additional");

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 pb-8">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold sm:text-3xl">Edit your profile</h1>
        <p className="text-sm text-muted-foreground">Update the information course mates can see in the directory.</p>
        {dirty && <span className="w-fit rounded-full bg-primary/15 px-3 py-1 text-xs font-medium text-primary">Unsaved changes</span>}
      </header>

      {message && <p role="status" className="flex items-center gap-2 rounded-xl bg-primary/10 px-4 py-3 text-sm text-primary"><Check className="size-4" />{message}</p>}
      {error && <p role="alert" className="flex items-center gap-2 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive"><AlertCircle className="size-4" />{error}</p>}

      <Card>
        <CardHeader>
          <CardTitle>Photos</CardTitle>
          <CardDescription>One profile photo and up to five additional photos.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-5">
          <div className="grid gap-4 sm:grid-cols-[180px_1fr]">
            <div className="relative aspect-square overflow-hidden rounded-2xl border border-border bg-muted">
              {profilePhoto ? (
                <Image src={profilePhoto.url} alt="Profile" fill unoptimized sizes="180px" quality={75} className="object-cover" />
              ) : (
                <div className="flex h-full items-center justify-center"><Camera className="size-8 text-muted-foreground" /></div>
              )}
              {photoLoading === "profile" && <div className="absolute inset-0 flex items-center justify-center bg-background/70"><LoaderCircle className="animate-spin" /></div>}
            </div>
            <div className="flex flex-col justify-center gap-2">
              <p className="font-semibold">Profile photo</p>
              <p className="text-sm text-muted-foreground">JPEG, PNG or WebP. Maximum 10 MB.</p>
              <input ref={profileInput} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={handleProfilePhoto} />
              <Button type="button" variant="outline" className="w-fit" onClick={() => profileInput.current?.click()} disabled={photoLoading === "profile"}>
                <Camera /> {profilePhoto ? "Change photo" : "Add photo"}
              </Button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-border pt-4">
            <div>
              <p className="font-semibold">Additional photos</p>
              <p className="text-sm text-muted-foreground">{additionalPhotos.length}/5 photos</p>
            </div>
            <input ref={additionalInput} type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" onChange={handleAdditionalPhotos} />
            <Button type="button" size="sm" variant="outline" onClick={() => additionalInput.current?.click()} disabled={additionalPhotos.length >= 5 || uploading}>
              <Plus /> Add photos
            </Button>
          </div>
          {additionalPhotos.length > 0 ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {additionalPhotos.map((photo) => (
                <div key={photo.id} className="relative aspect-square overflow-hidden rounded-xl border border-border bg-muted">
                  <Image src={photo.url} alt="Additional profile photo" fill unoptimized sizes="(max-width: 640px) 50vw, 33vw" quality={75} className="object-cover" />
                  <button
                    type="button"
                    onClick={() => void deletePhoto(photo)}
                    disabled={photoLoading === photo.id}
                    className="absolute right-2 top-2 flex size-8 items-center justify-center rounded-full bg-background/90 text-destructive shadow-sm disabled:opacity-50"
                    aria-label="Delete additional photo"
                  >
                    {photoLoading === photo.id ? <LoaderCircle className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="rounded-xl border border-dashed border-border p-5 text-center text-sm text-muted-foreground">No additional photos yet.</p>
          )}
          {uploading && <p className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" />Uploading photos...</p>}
        </CardContent>
      </Card>

      <form onSubmit={saveProfile} className="flex flex-col gap-5">
        <Card>
          <CardHeader><CardTitle>Basic information</CardTitle></CardHeader>
          <CardContent className="grid gap-4">
            {basicFields.map((field) => (
              <TextEditor
                key={String(field.key)}
                field={field}
                value={typeof profile[field.key] === "string" ? profile[field.key] as string : ""}
                onChange={(value) => updateField(field.key, value as never)}
              />
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Interests and hobbies</CardTitle></CardHeader>
          <CardContent className="grid gap-5">
            {arrayKeys.slice(0, 3).map(([key, label]) => (
              <ArrayEditor
                key={key}
                label={label}
                values={profile[key]}
                onChange={(values) => updateField(key, values)}
              />
            ))}
            {interestFields.map((field) => (
              <TextEditor
                key={String(field.key)}
                field={field}
                value={typeof profile[field.key] === "string" ? profile[field.key] as string : ""}
                onChange={(value) => updateField(field.key, value as never)}
              />
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Getting to know you</CardTitle></CardHeader>
          <CardContent className="grid gap-4">
            {gettingFields.map((field) => (
              <TextEditor
                key={String(field.key)}
                field={field}
                value={typeof profile[field.key] === "string" ? profile[field.key] as string : ""}
                onChange={(value) => updateField(field.key, value as never)}
              />
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Social preferences</CardTitle></CardHeader>
          <CardContent className="grid gap-5">
            {arrayKeys.slice(3).map(([key, label]) => (
              <ArrayEditor
                key={key}
                label={label}
                values={profile[key]}
                onChange={(values) => updateField(key, values)}
              />
            ))}
            <SelectEditor
              label="Social personality"
              value={profile.social_personality ?? ""}
              options={[
                "Definitely an introvert",
                "More introverted than extroverted",
                "Somewhere in between",
                "More extroverted than introverted",
                "Definitely an extrovert",
              ]}
              onChange={(value) => updateField("social_personality", value || null)}
            />
            <SelectEditor
              label="Meeting preference"
              value={profile.meeting_preference ?? ""}
              options={[
                "Absolutely!",
                "Sure, I'm open to it.",
                "Maybe, depending on the circumstances.",
                "I'd prefer to just browse the directory.",
              ]}
              onChange={(value) => updateField("meeting_preference", value || null)}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Directory visibility</CardTitle></CardHeader>
          <CardContent>
            <label className="flex items-start gap-3">
              <button
                type="button"
                role="switch"
                aria-checked={profile.is_visible}
                onClick={() => updateField("is_visible", !profile.is_visible)}
                className={`mt-0.5 flex h-6 w-11 shrink-0 items-center rounded-full p-1 transition-colors ${profile.is_visible ? "bg-primary" : "bg-muted"}`}
              >
                <span className={`size-4 rounded-full bg-white transition-transform ${profile.is_visible ? "translate-x-5" : "translate-x-0"}`} />
              </button>
              <span>
                <span className="block font-semibold">{profile.is_visible ? "Visible in the directory" : "Hidden from the directory"}</span>
                <span className="mt-1 block text-sm text-muted-foreground">Disabling visibility hides your profile without deleting your account or profile information.</span>
              </span>
            </label>
          </CardContent>
        </Card>

        <div className="sticky bottom-0 -mx-4 border-t border-border bg-background/95 px-4 py-3 backdrop-blur-md sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:px-0">
          <div className="flex items-center justify-between gap-3">
            <span
              role="status"
              className={`text-xs font-medium ${dirty ? "text-primary" : "text-muted-foreground"}`}
            >
              {dirty ? "Unsaved profile changes" : "All changes saved"}
            </span>
            <div className="flex items-center gap-2">
            <Button type="button" variant="outline" disabled={!dirty || saving} onClick={() => {
              if (savedProfile) setProfile({ ...savedProfile });
              setMessage("");
              setError("");
            }}>
              <RotateCcw /> Reset
            </Button>
            <Button type="submit" disabled={!dirty || saving}>
              {saving ? <LoaderCircle className="animate-spin" /> : <Check />}
              {saving ? "Saving..." : dirty ? "Save changes" : "Saved"}
            </Button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}

function SelectEditor({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
}) {
  const id = `profile-${label.toLowerCase().replaceAll(" ", "-")}`;
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-semibold">{label}</label>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-10 w-full rounded-xl border border-input bg-input/30 px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <option value="">Not specified</option>
        {options.map((option) => <option key={option} value={option}>{option}</option>)}
      </select>
    </div>
  );
}
