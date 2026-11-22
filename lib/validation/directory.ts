
import { z } from "zod";

// The possible values of social_personality.
const socialPersonalitySchema = z.enum([
    "Definitely an introvert",
    "More introverted than extroverted",
    "Somewhere in between",
    "More extroverted than introverted",
    "Definitely an extrovert",
]);

// The possible values of meeting_preference.
const meetingPreferenceSchema = z.enum([
    "Absolutely!",
    "Sure, I'm open to it.",
    "Maybe, depending on the circumstances.",
    "I'd prefer to just browse the directory.",
]);

// A single student photo.
const directoryPhotoSchema = z.object({
    id: z.string().uuid(),
    photo_type: z.enum(["profile", "additional"]),
    storage_path: z.string().min(1),
    sort_order: z.number().int().nonnegative(),
    url: z.string().url(),
});

// A student returned by the directory API.
export const directoryStudentSchema = z.object({
    // Student profile fields.
    student_id: z.string().uuid(),
    display_name: z.string(),
    bio: z.string(),
    personality_traits: z.string(),
    hobbies: z.array(z.string()),
    free_time_activities: z.string(),
    sports: z.array(z.string()),
    music_genres: z.array(z.string()),
    music_artists: z.string(),
    favourite_media: z.string(),
    conversation_topics: z.string(),
    interesting_fact: z.string(),
    wants_to_try: z.string(),
    social_personality: socialPersonalitySchema.nullable(),
    ideal_free_day: z.string(),
    passion: z.string(),
    preferred_group_activities: z.array(z.string()),
    preferred_conversation_topics: z.array(z.string()),
    meeting_preference: meetingPreferenceSchema.nullable(),
    is_visible: z.boolean(),
    created_at: z.string(),
    updated_at: z.string(),

    // Student record fields.
    id: z.string().uuid(),
    full_name: z.string(),
    department: z.string(),
    academic_level: z.string(),

    // Signed photo URLs.
    photos: z.array(directoryPhotoSchema),
});

// The complete API response.
export const directoryResponseSchema = z.object({
    success: z.literal(true),
    students: z.array(directoryStudentSchema),
});
