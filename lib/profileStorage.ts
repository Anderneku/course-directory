"use client";

import type { Person } from "@/lib/people";
import {
  meetingPreferenceOptions,
  socialPersonalityOptions,
} from "@/lib/studentProfile";

const storageKey = (personId: string) => `course-directory:profile:${personId}`;

function isPerson(value: unknown): value is Person {
  if (!value || typeof value !== "object") return false;

  const person = value as Partial<Person>;
  const isStringArray = (items: unknown) =>
    Array.isArray(items) && items.every((item) => typeof item === "string");

  return (
    typeof person.id === "string" &&
    person.student_id === person.id &&
    typeof person.src === "string" &&
    typeof person.alt === "string" &&
    typeof person.display_name === "string" &&
    typeof person.bio === "string" &&
    typeof person.personality_traits === "string" &&
    isStringArray(person.hobbies) &&
    typeof person.free_time_activities === "string" &&
    isStringArray(person.sports) &&
    isStringArray(person.music_genres) &&
    typeof person.music_artists === "string" &&
    typeof person.favourite_media === "string" &&
    typeof person.conversation_topics === "string" &&
    typeof person.interesting_fact === "string" &&
    typeof person.wants_to_try === "string" &&
    (person.social_personality === null ||
      socialPersonalityOptions.some(
        (option) => option === person.social_personality,
      )) &&
    typeof person.ideal_free_day === "string" &&
    typeof person.passion === "string" &&
    isStringArray(person.preferred_group_activities) &&
    isStringArray(person.preferred_conversation_topics) &&
    (person.meeting_preference === null ||
      meetingPreferenceOptions.some(
        (option) => option === person.meeting_preference,
      )) &&
    typeof person.is_visible === "boolean" &&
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
