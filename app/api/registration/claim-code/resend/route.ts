
import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { z } from "zod";

import { generateClaimCode } from "@/lib/claims/claim-code";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { writeAuditLog } from "@/lib/audit-log";

const resendSchema = z.object({
    submissionId: z.string().trim().min(1),
    email: z.string().trim().email(),
});

type ResendAuditInput = Parameters<typeof writeAuditLog>[0];

async function writeAuditLogSafely(input: ResendAuditInput): Promise<void> {
    try {
        await writeAuditLog(input);
    } catch (error) {
        console.error("Claim-code resend audit logging failed:", {
            action: input.action,
            error: error instanceof Error ? error.name : "UnknownError",
        });
    }
}

function isValidWebhookSecret(provided: string | null): boolean {
    const expected = process.env.WEBHOOK_SECRET;

    if (!provided || !expected) {
        return false;
    }

    const providedBuffer = Buffer.from(provided);
    const expectedBuffer = Buffer.from(expected);

    if (providedBuffer.length !== expectedBuffer.length) {
        return false;
    }

    return timingSafeEqual(providedBuffer, expectedBuffer);
}

export async function POST(request: NextRequest) {
    // Authenticate the server-to-server request.
    if (!isValidWebhookSecret(request.headers.get("x-webhook-secret"))) {
        return NextResponse.json(
            { success: false, message: "Unauthorized." },
            { status: 401 }
        );
    }

    let body: unknown;

    try {
        body = await request.json();
    } catch {
        return NextResponse.json(
            { success: false, message: "Invalid JSON body." },
            { status: 400 }
        );
    }

    const parsed = resendSchema.safeParse(body);

    if (!parsed.success) {
        return NextResponse.json(
            { success: false, message: "Invalid request data." },
            { status: 400 }
        );
    }

    const { submissionId, email } = parsed.data;
    await writeAuditLogSafely({
        action: "claim_code.resend_requested",
        actorType: "system",
        actorId: "google-apps-script",
        submissionId,
        newData: { emailDomain: email.split("@")[1] ?? null },
    });

    // Generate a completely new, cryptographically random code.
    const { code, codeHash } = generateClaimCode();

    const expiresAt = new Date(
        Date.now() + 24 * 60 * 60 * 1000
    ).toISOString();

    const { data, error } = await supabaseAdmin.rpc(
        "resend_claim_code",
        {
            p_submission_id: submissionId,
            p_email: email,
            p_code_hash: codeHash,
            p_expires_at: expiresAt,
        }
    );

    if (error) {
        console.error("Claim-code resend RPC failed:", error.message);
        await writeAuditLogSafely({
            action: "claim_code.resend_requested",
            actorType: "system",
            actorId: "google-apps-script",
            submissionId,
            newData: { result: "failed", reason: "database_operation_failed" },
        });

        return NextResponse.json(
            { success: false, message: "Unable to resend claim code." },
            { status: 500 }
        );
    }

    if (!data?.success) {
        console.error("Claim-code resend rejected by RPC:", {
            reason: data?.reason,
            retryAfterSeconds: data?.retryAfterSeconds,
            submissionId,
        });
        if (
            data?.reason === "cooldown" ||
            data?.reason === "hourly_limit"
        ) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Please wait before requesting another code.",
                    retryAfterSeconds: data.retryAfterSeconds,
                },
                { status: 429 }
            );
        }

        return NextResponse.json(
            {
                success: false,
                message: "Unable to issue a claim code for this registration.",
            },
            { status: 400 }
        );
    }

    // This is the only response containing the plaintext code.
    // Do not log it.
    await writeAuditLogSafely({
        action: "claim_code.generated",
        actorType: "system",
        actorId: "google-apps-script",
        submissionId,
        newData: { expiresAt, operation: "resend" },
    });

    return NextResponse.json(
        {
            success: true,
            claimCode: code,
            expiresAt,
        },
        {
            status: 200,
            headers: {
                "Cache-Control": "no-store",
            },
        }
    );
}
