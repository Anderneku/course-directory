
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { supabaseAdmin } from "@/lib/supabase/admin";

const registrationSchema = z.object({
    submissionId: z.string().min(1),

    student: z.object({
        fullName: z.string().trim().min(2),
        matricNumber: z.string().trim().min(3),
        email: z.string().trim().email(),
        telegramUsername: z.string().optional().default(""),
        department: z.string().trim().min(1),
        academicLevel: z.string().trim().min(1),
    }),

    profile: z.object({
        displayName: z.string().trim().min(1),
        bio: z.string().max(300).default(""),
        personalityTraits: z.string().default(""),
        hobbies: z.array(z.string()).default([]),
        freeTimeActivities: z.string().default(""),
        sports: z.array(z.string()).default([]),
        musicGenres: z.array(z.string()).default([]),
        musicArtists: z.string().default(""),
        favouriteMedia: z.string().default(""),
        conversationTopics: z.string().default(""),
        interestingFact: z.string().default(""),
        wantsToTry: z.string().default(""),
        socialPersonality: z.string().optional().default(""),
        idealFreeDay: z.string().default(""),
        passion: z.string().default(""),
        preferredGroupActivities: z.array(z.string()).default([]),
        preferredConversationTopics: z.array(z.string()).default([]),
        meetingPreference: z.string().optional().default(""),
    }),
});

export async function POST(request: NextRequest) {
    // 1. Verify webhook secret.
    const suppliedSecret = request.headers.get("x-webhook-secret");
    const expectedSecret = process.env.WEBHOOK_SECRET;

    if (!expectedSecret || suppliedSecret !== expectedSecret) {
        return NextResponse.json(
            { error: "Unauthorized" },
            { status: 401 }
        );
    }

    try {
        // 2. Parse and validate request body.
        const body = await request.json();
        const parsed = registrationSchema.safeParse(body);

        if (!parsed.success) {
            return NextResponse.json(
                {
                    error: "Invalid registration data",
                    details: parsed.error.flatten(),
                },
                { status: 400 }
            );
        }

        const input = parsed.data;

        // 3. Call the PostgreSQL transaction function.
        const { data, error } = await supabaseAdmin.rpc(
            "register_student",
            {
                p_submission_id: input.submissionId,
                p_raw_data: body,
                p_student: input.student,
                p_profile: input.profile
            }
        );

        if (error) {
            console.error("Registration RPC error:", error);

            // PostgreSQL unique constraint violation.
            if (error.code === "23505") {
                return NextResponse.json(
                    {
                        error: "A student with this matric number or email already exists.",
                    },
                    { status: 409 }
                );
            }

            return NextResponse.json(
                { error: "Could not process registration." },
                { status: 500 }
            );
        }

        return NextResponse.json(data, { status: 200 });

    } catch (error) {
        console.error("Registration API error:", error);

        return NextResponse.json(
            { error: "Invalid request or server error." },
            { status: 500 }
        );
    }
}
