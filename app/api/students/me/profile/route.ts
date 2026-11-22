
import { NextRequest, NextResponse } from "next/server";

import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireLinkedStudent } from "@/lib/telegram/require-linked-student";
import { authErrorResponse } from "@/lib/telegram/auth-response";

// These are the only fields students are allowed to update.
const allowedFields = [
    "display_name",
    "bio",
    "personality_traits",
    "hobbies",
    "free_time_activities",
    "sports",
    "music_genres",
    "music_artists",
    "favourite_media",
    "conversation_topics",
    "interesting_fact",
    "wants_to_try",
    "social_personality",
    "ideal_free_day",
    "passion",
    "preferred_group_activities",
    "preferred_conversation_topics",
    "meeting_preference",
    "is_visible",
] as const;

const textLimits: Record<string, number> = {
    display_name: 80,
    bio: 300,
    personality_traits: 300,
    free_time_activities: 2000,
    music_artists: 500,
    favourite_media: 500,
    conversation_topics: 2000,
    interesting_fact: 2000,
    wants_to_try: 500,
    ideal_free_day: 2000,
    passion: 2000,
};

const arrayFields = [
    "hobbies",
    "sports",
    "music_genres",
    "preferred_group_activities",
    "preferred_conversation_topics",
];

const socialPersonalityOptions = [
    "Definitely an introvert",
    "More introverted than extroverted",
    "Somewhere in between",
    "More extroverted than introverted",
    "Definitely an extrovert",
];

const meetingPreferenceOptions = [
    "Absolutely!",
    "Sure, I'm open to it.",
    "Maybe, depending on the circumstances.",
    "I'd prefer to just browse the directory.",
];

function validateProfileUpdate(body: unknown): {
    valid: boolean;
    data?: Record<string, unknown>;
    error?: string;
} {
    if (
        !body ||
        typeof body !== "object" ||
        Array.isArray(body)
    ) {
        return {
            valid: false,
            error: "INVALID_REQUEST_BODY",
        };
    }

    const input = body as Record<string, unknown>;
    const keys = Object.keys(input);

    if (keys.length === 0) {
        return {
            valid: false,
            error: "NO_FIELDS_PROVIDED",
        };
    }

    // Reject fields that students must never be able to change.
    const unknownFields = keys.filter(
        (key) =>
            !allowedFields.includes(
                key as (typeof allowedFields)[number]
            )
    );

    if (unknownFields.length > 0) {
        return {
            valid: false,
            error: "INVALID_PROFILE_FIELDS",
        };
    }

    for (const [key, value] of Object.entries(input)) {
        if (arrayFields.includes(key as (typeof arrayFields)[number])) {
            if (
                !Array.isArray(value) ||
                value.length > 30 ||
                !value.every(
                    (item) =>
                        typeof item === "string" &&
                        item.length <= 80
                )
            ) {
                return {
                    valid: false,
                    error: `INVALID_${key.toUpperCase()}`,
                };
            }

            continue;
        }

        if (key === "is_visible") {
            if (typeof value !== "boolean") {
                return {
                    valid: false,
                    error: "INVALID_IS_VISIBLE",
                };
            }

            continue;
        }

        if (key === "social_personality") {
            if (
                value !== null &&
                !socialPersonalityOptions.includes(value as string)
            ) {
                return {
                    valid: false,
                    error: "INVALID_SOCIAL_PERSONALITY",
                };
            }

            continue;
        }

        if (key === "meeting_preference") {
            if (
                value !== null &&
                !meetingPreferenceOptions.includes(value as string)
            ) {
                return {
                    valid: false,
                    error: "INVALID_MEETING_PREFERENCE",
                };
            }

            continue;
        }

        const maxLength = textLimits[key] ?? 2000;

        if (
            typeof value !== "string" ||
            value.length > maxLength
        ) {
            return {
                valid: false,
                error: `INVALID_${key.toUpperCase()}`,
            };
        }
    }

    return {
        valid: true,
        data: input,
    };
}

export async function PATCH(request: NextRequest) {
    try {
        // Authenticate the student.
        const student = await requireLinkedStudent(request);

        // Parse the submitted JSON.
        let body: unknown;

        try {
            body = await request.json();
        } catch {
            return NextResponse.json(
                {
                    success: false,
                    error: "INVALID_JSON",
                },
                { status: 400 }
            );
        }

        // Validate the fields before sending them to Supabase.
        const validation = validateProfileUpdate(body);

        if (!validation.valid || !validation.data) {
            return NextResponse.json(
                {
                    success: false,
                    error: validation.error,
                },
                { status: 400 }
            );
        }

        // Update only the authenticated student's profile.
        const { data: updatedProfile, error } =
            await supabaseAdmin
                .from("student_profiles")
                .update(validation.data)
                .eq("student_id", student.id)
                .select("*")
                .maybeSingle();

        if (error) {
            throw new Error("PROFILE_UPDATE_FAILED");
        }

        if (!updatedProfile) {
            return NextResponse.json(
                {
                    success: false,
                    error: "PROFILE_NOT_FOUND",
                },
                { status: 404 }
            );
        }

        return NextResponse.json(
            {
                success: true,
                message: "Profile updated successfully.",
                profile: updatedProfile,
            },
            {
                status: 200,
                headers: {
                    "Cache-Control": "no-store",
                },
            }
        );
    } catch (error) {
        return authErrorResponse(error);
    }
}
