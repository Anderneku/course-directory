import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { z } from "zod";

import { writeAuditLog, type AuditAction } from "@/lib/audit-log";

const auditSchema = z.object({
    action: z.enum([
        "claim_code.email_sent",
        "claim_code.email_failed",
        "claim_code.resend_requested",
    ]),
    submissionId: z.string().trim().min(1).max(255).optional(),
    studentId: z.string().uuid().optional(),
    providerAccepted: z.boolean().optional(),
    delivered: z.boolean().optional(),
    attempt: z.number().int().min(1).optional(),
    reason: z.string().trim().min(1).max(300).optional(),
}).strict();

function isValidWebhookSecret(provided: string | null): boolean {
    const expected = process.env.WEBHOOK_SECRET;
    if (!provided || !expected) return false;

    const providedBuffer = Buffer.from(provided);
    const expectedBuffer = Buffer.from(expected);
    return providedBuffer.length === expectedBuffer.length &&
        timingSafeEqual(providedBuffer, expectedBuffer);
}

export async function POST(request: NextRequest) {
    if (!isValidWebhookSecret(request.headers.get("x-webhook-secret"))) {
        return NextResponse.json({ success: false, message: "Unauthorized." }, { status: 401 });
    }

    let body: unknown;
    try {
        body = await request.json();
    } catch {
        return NextResponse.json({ success: false, message: "Invalid JSON body." }, { status: 400 });
    }

    const parsed = auditSchema.safeParse(body);
    if (!parsed.success) {
        return NextResponse.json({ success: false, message: "Invalid audit event." }, { status: 400 });
    }

    const input = parsed.data;
    const action = input.action as AuditAction;
    const safeReasons = new Set([
        "email_send_exception",
        "provider_error",
        "network_error",
        "timeout",
        "retry",
        "cooldown",
        "hourly_limit",
        "unknown",
    ]);
    const newData: Record<string, unknown> = {
        providerAccepted:
            input.action === "claim_code.email_sent"
                ? true
                : input.action === "claim_code.email_failed"
                    ? false
                    : input.providerAccepted ?? null,
        attempt: input.attempt ?? null,
        reason: input.reason && safeReasons.has(input.reason)
            ? input.reason
            : input.reason
                ? "redacted_error_details"
                : null,
    };

    if (input.action.startsWith("claim_code.email_")) {
        newData.delivered = null;
        newData.deliveryStatus = "unknown";
    } else {
        newData.delivered = input.delivered ?? null;
    }

    await writeAuditLog({
        action,
        actorType: "system",
        actorId: "google-apps-script",
        studentId: input.studentId ?? null,
        submissionId: input.submissionId ?? null,
        newData,
    });

    return NextResponse.json({ success: true }, {
        headers: { "Cache-Control": "no-store" },
    });
}
