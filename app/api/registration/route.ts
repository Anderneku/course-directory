
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { generateClaimCode } from "@/lib/claims/claim-code";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { writeAuditLog } from "@/lib/audit-log";

const registrationSchema = z.object({
    submissionId: z.string().min(1),

    student: z.object({
        fullName: z.string().trim().min(2),
        matricNumber: z.string().trim().min(3),
        email: z.string().trim().email(),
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
        await writeAuditLog({
            action: "registration.received",
            actorType: "system",
            actorId: "google-apps-script",
            submissionId: input.submissionId,
            newData: { status: "received" },
        });

        // 3. Register the student before issuing any claim code.
        const { data: registration, error: registrationError } = await supabaseAdmin.rpc(
            "register_student",
            {
                p_submission_id: input.submissionId,
                p_raw_data: body,
                p_student: input.student,
                p_profile: input.profile,
            }
        );

        // if (registrationError) {
        //     console.error("Registration RPC error:", registrationError);
        //     return NextResponse.json(
        //         { success: false, message: "Registration failed." },
        //         { status: 500 }
        //     );
        // }
        if (registrationError) {
            console.error("Registration RPC error:", {
                code: registrationError.code,
                message: registrationError.message,
                details: registrationError.details,
                hint: registrationError.hint,
            });
            await writeAuditLog({
                action: "registration.failed",
                actorType: "system",
                actorId: "google-apps-script",
                submissionId: input.submissionId,
                newData: {
                    stage: "register_student",
                    code: registrationError.code,
                    reason: "database_operation_failed",
                },
            });

            return NextResponse.json(
                {
                    success: false,
                    message: "Registration failed.",
                    debug: {
                        code: registrationError.code,
                        message: registrationError.message,
                        details: registrationError.details,
                        hint: registrationError.hint,
                    },
                },
                {
                    status: 500,
                    headers: {
                        "Cache-Control": "no-store",
                    },
                }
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
            await writeAuditLog({
                action: "registration.failed",
                actorType: "system",
                actorId: "google-apps-script",
                submissionId: input.submissionId,
                newData: { stage: "register_student", reason: "invalid_rpc_result" },
            });
            return NextResponse.json(
                { success: false, message: "Registration failed." },
                { status: 500 }
            );
        }

        if (registration.duplicate) {
            await writeAuditLog({
                action: "registration.completed",
                actorType: "system",
                actorId: "google-apps-script",
                studentId: registration.studentId,
                submissionId: input.submissionId,
                newData: { duplicate: true },
            });
            return NextResponse.json({
                success: true,
                duplicate: true,
                studentId: registration.studentId,
            });
        }

        const expiresAt = new Date(
            Date.now() + 24 * 60 * 60 * 1000
        ).toISOString();
        await writeAuditLog({
            action: "registration.student_created",
            actorType: "system",
            actorId: "google-apps-script",
            studentId: registration.studentId,
            submissionId: input.submissionId,
            newData: { status: "created" },
        });
        await writeAuditLog({
            action: "registration.profile_created",
            actorType: "system",
            actorId: "google-apps-script",
            studentId: registration.studentId,
            submissionId: input.submissionId,
            newData: { status: "created" },
        });

        const { code, codeHash } = generateClaimCode();

        const { error: claimError } = await supabaseAdmin.rpc(
            "issue_claim_code",
            {
                p_student_id: registration.studentId,
                p_code_hash: codeHash,
                p_expires_at: expiresAt,
            }
        );

        if (claimError) {
            console.error("Claim code RPC error:", claimError);
            await writeAuditLog({
                action: "registration.failed",
                actorType: "system",
                actorId: "google-apps-script",
                studentId: registration.studentId,
                submissionId: input.submissionId,
                newData: { stage: "issue_claim_code", reason: "database_operation_failed" },
            });
            return NextResponse.json(
                { success: false, message: "Unable to create linking code." },
                { status: 500 }
            );
        }

        await writeAuditLog({
            action: "claim_code.generated",
            actorType: "system",
            actorId: "google-apps-script",
            studentId: registration.studentId,
            submissionId: input.submissionId,
            newData: { expiresAt },
        });
        await writeAuditLog({
            action: "registration.completed",
            actorType: "system",
            actorId: "google-apps-script",
            studentId: registration.studentId,
            submissionId: input.submissionId,
            newData: { duplicate: false },
        });

        return NextResponse.json({
            success: true,
            duplicate: false,
            studentId: registration.studentId,
            claimCode: code,
        });

    } catch (error) {
        console.error("Registration API error:", error);
        await writeAuditLog({
            action: "registration.failed",
            actorType: "system",
            actorId: "google-apps-script",
            newData: { stage: "unexpected_error", reason: "server_error" },
        });

        return NextResponse.json(
            { error: "Invalid request or server error." },
            { status: 500 }
        );
    }
}
