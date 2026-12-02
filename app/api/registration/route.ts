import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { writeAuditLog } from "@/lib/audit-log";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { isValidWebhookSecret } from "@/lib/webhook-auth";

const registrationSchema = z.object({
    submissionId: z.string().min(1),

    student: z.object({
        fullName: z.string().trim().min(2),
        matricNumber: z.string().trim().min(3),
        email: z.string().trim().email(),
    }),

    profile: z.object({
        displayName: z.string().trim().min(1),
        bio: z.string().max(1000).default(""),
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

type RegistrationAuditInput = Parameters<typeof writeAuditLog>[0];

async function writeAuditLogSafely(input: RegistrationAuditInput): Promise<void> {
    try {
        await writeAuditLog(input);
    } catch (error) {
        console.error("Registration audit logging failed:", {
            action: input.action,
            error: error instanceof Error ? error.name : "UnknownError",
        });
    }
}

function logDatabaseError(stage: string, error: {
    code?: string;
    message: string;
    details?: string;
    hint?: string;
}) {
    console.error("Registration database operation failed:", {
        stage,
        code: error.code,
        message: error.message,
        details: error.details,
        hint: error.hint,
    });
}

export async function POST(request: NextRequest) {
    if (!isValidWebhookSecret(request.headers.get("x-webhook-secret"))) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    try {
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
        await writeAuditLogSafely({
            action: "registration.received",
            actorType: "system",
            actorId: "google-apps-script",
            submissionId: input.submissionId,
            newData: { status: "received" },
        });

        const { data: registration, error: registrationError } =
            await supabaseAdmin.rpc("register_student_with_email_job", {
                p_submission_id: input.submissionId,
                p_raw_data: body,
                p_student: input.student,
                p_profile: input.profile,
            });

        if (registrationError) {
            logDatabaseError("register_student_with_email_job", registrationError);
            await writeAuditLogSafely({
                action: "registration.failed",
                actorType: "system",
                actorId: "google-apps-script",
                submissionId: input.submissionId,
                newData: {
                    stage: "register_student_with_email_job",
                    code: registrationError.code,
                    reason: "database_operation_failed",
                },
            });

            return NextResponse.json(
                { success: false, message: "Registration failed." },
                { status: 500, headers: { "Cache-Control": "no-store" } }
            );
        }

        if (
            !registration ||
            typeof registration !== "object" ||
            Array.isArray(registration) ||
            typeof registration.duplicate !== "boolean" ||
            typeof registration.studentId !== "string" ||
            registration.studentId.length === 0
        ) {
            console.error("Registration RPC returned an invalid result.");
            await writeAuditLogSafely({
                action: "registration.failed",
                actorType: "system",
                actorId: "google-apps-script",
                submissionId: input.submissionId,
                newData: {
                    stage: "register_student_with_email_job",
                    reason: "invalid_rpc_result",
                },
            });

            return NextResponse.json(
                { success: false, message: "Registration failed." },
                { status: 500 }
            );
        }

        const { data: emailJob, error: emailJobError } = await supabaseAdmin
            .from("email_outbox")
            .select("id")
            .eq("submission_id", input.submissionId)
            .maybeSingle();

        if (emailJobError) {
            logDatabaseError("email_outbox_lookup", emailJobError);
            await writeAuditLogSafely({
                action: "registration.failed",
                actorType: "system",
                actorId: "google-apps-script",
                studentId: registration.studentId,
                submissionId: input.submissionId,
                newData: { stage: "email_outbox_lookup", reason: "database_operation_failed" },
            });

            return NextResponse.json(
                { success: false, message: "Registration failed." },
                { status: 500, headers: { "Cache-Control": "no-store" } }
            );
        }

        if (!emailJob || typeof emailJob.id !== "string" || !emailJob.id) {
            console.error("Registration completed without a matching email outbox job.", {
                submissionId: input.submissionId,
            });
            await writeAuditLogSafely({
                action: "registration.failed",
                actorType: "system",
                actorId: "google-apps-script",
                studentId: registration.studentId,
                submissionId: input.submissionId,
                newData: { stage: "email_outbox_lookup", reason: "job_not_found" },
            });

            return NextResponse.json(
                { success: false, message: "Registration failed." },
                { status: 500, headers: { "Cache-Control": "no-store" } }
            );
        }

        if (!registration.duplicate) {
            await writeAuditLogSafely({
                action: "registration.student_created",
                actorType: "system",
                actorId: "google-apps-script",
                studentId: registration.studentId,
                submissionId: input.submissionId,
                newData: { status: "created" },
            });
            await writeAuditLogSafely({
                action: "registration.profile_created",
                actorType: "system",
                actorId: "google-apps-script",
                studentId: registration.studentId,
                submissionId: input.submissionId,
                newData: { status: "created" },
            });
        }

        await writeAuditLogSafely({
            action: "registration.completed",
            actorType: "system",
            actorId: "google-apps-script",
            studentId: registration.studentId,
            submissionId: input.submissionId,
            newData: { duplicate: registration.duplicate },
        });

        return NextResponse.json(
            {
                success: true,
                duplicate: registration.duplicate,
                studentId: registration.studentId,
                emailJobId: emailJob.id,
            },
            { headers: { "Cache-Control": "no-store" } }
        );
    } catch (error) {
        console.error("Registration API error:", error);

        return NextResponse.json(
            { error: "Invalid request or server error." },
            { status: 500 }
        );
    }
}
