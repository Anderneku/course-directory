
import { NextResponse } from "next/server";
import { z } from "zod";

import { getAuthenticatedStudent } from "@/lib/telegram/get-authenticated-student";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { writeAuditLog } from "@/lib/audit-log";

// All editable profile fields.
// Limits prevent unnecessarily large database payloads.
const profileSchema = z.object({
    display_name: z.string().trim().min(1).max(100).optional(),
    bio: z.string().trim().max(2000).optional(),
    personality_traits: z.string().trim().max(500).optional(),

    hobbies: z.array(z.string().trim().min(1).max(100)).max(30).optional(),
    free_time_activities: z.string().trim().max(1000).optional(),
    sports: z.array(z.string().trim().min(1).max(100)).max(30).optional(),

    music_genres: z.array(z.string().trim().min(1).max(100)).max(30).optional(),
    music_artists: z.string().trim().max(1000).optional(),
    favourite_media: z.string().trim().max(1000).optional(),

    conversation_topics: z.string().trim().max(1000).optional(),
    interesting_fact: z.string().trim().max(1000).optional(),
    wants_to_try: z.string().trim().max(1000).optional(),

    social_personality: z.string().trim().max(100).nullable().optional(),
    ideal_free_day: z.string().trim().max(1000).optional(),
    passion: z.string().trim().max(1000).optional(),

    preferred_group_activities: z
        .array(z.string().trim().min(1).max(100))
        .max(30)
        .optional(),

    preferred_conversation_topics: z
        .array(z.string().trim().min(1).max(100))
        .max(30)
        .optional(),

    meeting_preference: z.string().trim().max(200).nullable().optional(),
    is_visible: z.boolean().optional(),
}).strict();

export async function GET(request: Request) {
    try {
        // 1. Authenticate the student.
        const auth = await getAuthenticatedStudent(request);

        if (!auth.success) {
            return auth.response;
        }

        const { studentId } = auth.student;

        // 2. Retrieve profile and photo metadata concurrently.
        const [profileResult, photosResult] = await Promise.all([
            supabaseAdmin
                .from("student_profiles")
                .select("*")
                .eq("student_id", studentId)
                .maybeSingle(),

            supabaseAdmin
                .from("student_photos")
                .select("id, photo_type, storage_path, sort_order, created_at")
                .eq("student_id", studentId)
                .order("photo_type")
                .order("sort_order"),
        ]);

        if (profileResult.error || photosResult.error) {
            console.error("Profile retrieval failed:", {
                profileError: profileResult.error?.message,
                photosError: photosResult.error?.message,
            });

            return NextResponse.json(
                {
                    success: false,
                    message: "Unable to retrieve your profile.",
                },
                { status: 500 }
            );
        }

        if (!profileResult.data) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Your profile record could not be found.",
                },
                { status: 404 }
            );
        }

        // 3. Generate temporary URLs for private photos.
        const photos = await Promise.all(
            (photosResult.data ?? []).map(async (photo) => {
                const { data, error } = await supabaseAdmin.storage
                    .from("student-photos")
                    .createSignedUrl(photo.storage_path, 6 * 60 * 60);

                if (error || !data) {
                    console.error(
                        "Photo URL generation failed:",
                        error?.message
                    );

                    return null;
                }

                return {
                    id: photo.id,
                    photoType: photo.photo_type,
                    sortOrder: photo.sort_order,
                    url: data.signedUrl,
                    createdAt: photo.created_at,
                };
            })
        );

        return NextResponse.json(
            {
                success: true,
                profile: profileResult.data,
                photos: photos.filter((photo) => photo !== null),
            },
            {
                headers: {
                    "Cache-Control": "no-store",
                },
            }
        );

    } catch (error) {
        console.error("Profile GET error:", error);

        return NextResponse.json(
            {
                success: false,
                message: "An unexpected error occurred.",
            },
            { status: 500 }
        );
    }
}

export async function PATCH(request: Request) {
    try {
        // 1. Authenticate the student.
        const auth = await getAuthenticatedStudent(request);

        if (!auth.success) {
            return auth.response;
        }

        const { studentId } = auth.student;

        // 2. Parse the request.
        let body: unknown;

        try {
            body = await request.json();
        } catch {
            return NextResponse.json(
                { success: false, message: "Invalid JSON body." },
                { status: 400 }
            );
        }

        // 3. Validate the submitted fields.
        const parsed = profileSchema.safeParse(body);

        if (!parsed.success) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Invalid profile information.",
                    errors: parsed.error.flatten(),
                },
                { status: 400 }
            );
        }

        const updates = parsed.data;

        // Reject empty updates.
        if (Object.keys(updates).length === 0) {
            return NextResponse.json(
                {
                    success: false,
                    message: "No profile changes were provided.",
                },
                { status: 400 }
            );
        }

        const { data: oldProfile } = await supabaseAdmin
            .from("student_profiles")
            .select(Object.keys(updates).join(","))
            .eq("student_id", studentId)
            .maybeSingle();

        // 4. Update only the authenticated student's profile.
        const { data: profile, error } = await supabaseAdmin
            .from("student_profiles")
            .update({
                ...updates,
                updated_at: new Date().toISOString(),
            })
            .eq("student_id", studentId)
            .select("*")
            .maybeSingle();

        if (error) {
            console.error("Profile update failed:", error.message);

            return NextResponse.json(
                {
                    success: false,
                    message: "Unable to save your profile.",
                },
                { status: 500 }
            );
        }

        if (!profile) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Your profile record could not be found.",
                },
                { status: 404 }
            );
        }

        // 5. Return the updated profile.
        const oldProfileRecord = oldProfile as Record<string, unknown> | null;
        const updatesRecord = updates as Record<string, unknown>;
        const oldData: Record<string, unknown> = {};
        const newData: Record<string, unknown> = {};
        for (const key of Object.keys(updates)) {
            if (key === "is_visible") {
                oldData[key] = oldProfileRecord?.[key] ?? null;
                newData[key] = updatesRecord[key];
            } else {
                oldData[key] = typeof oldProfileRecord?.[key] === "string"
                    ? oldProfileRecord[key]
                    : Array.isArray(oldProfileRecord?.[key])
                        ? oldProfileRecord[key]
                        : null;
                newData[key] = updatesRecord[key];
            }
        }

        await writeAuditLog({
            action: "profile.updated",
            actorType: "student",
            actorId: studentId,
            studentId,
            oldData,
            newData,
        });

        if (
            Object.prototype.hasOwnProperty.call(updates, "is_visible") &&
            oldProfileRecord?.is_visible !== updates.is_visible
        ) {
            await writeAuditLog({
                action: "profile.visibility_changed",
                actorType: "student",
                actorId: studentId,
                studentId,
                oldData: { is_visible: oldProfileRecord?.is_visible ?? null },
                newData: { is_visible: updates.is_visible },
            });
        }

        return NextResponse.json(
            {
                success: true,
                message: "Your profile has been updated.",
                profile,
            },
            {
                headers: {
                    "Cache-Control": "no-store",
                },
            }
        );

    } catch (error) {
        console.error("Profile PATCH error:", error);

        return NextResponse.json(
            {
                success: false,
                message: "An unexpected error occurred.",
            },
            { status: 500 }
        );
    }
}
