"use client";

import type { Person } from "@/lib/people";

const storageKey = (personId: string) => `course-directory:profile:${personId}`;

function isPerson(value: unknown): value is Person {
  if (!value || typeof value !== "object") return false;

  const person = value as Partial<Person>;
  return (
    typeof person.id === "string" &&
    typeof person.src === "string" &&
    typeof person.alt === "string" &&
    typeof person.firstName === "string" &&
    typeof person.lastName === "string" &&
    typeof person.nickname === "string" &&
    Array.isArray(person.details) &&
    person.details.every(
      (detail) =>
        detail &&
        typeof detail.label === "string" &&
        typeof detail.value === "string",
    ) &&
    Array.isArray(person.photos) &&
    person.photos.every(
      (photo) =>
        photo &&
        typeof photo.src === "string" &&
        typeof photo.alt === "string",
    )
  );
}

export function getSavedProfile(personId: string): Person | null {
  const serializedProfile = window.localStorage.getItem(storageKey(personId));
  if (!serializedProfile) return null;

  let profile: unknown;
  try {
    profile = JSON.parse(serializedProfile);
  } catch (error) {
    throw new Error("The saved profile could not be read.", { cause: error });
  }

  if (!isPerson(profile) || profile.id !== personId) {
    throw new Error("The saved profile has an invalid format.");
  }

  return profile;
}

export function saveProfile(person: Person) {
  try {
    window.localStorage.setItem(storageKey(person.id), JSON.stringify(person));
  } catch (error) {
    throw new Error(
      "The profile could not be saved in this browser. Check available storage and try again.",
      { cause: error },
    );
  }
}
