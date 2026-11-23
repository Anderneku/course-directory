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
    await writeAuditLog({
        action,
        actorType: "system",
        actorId: "google-apps-script",
        studentId: input.studentId ?? null,
        submissionId: input.submissionId ?? null,
        newData: {
            providerAccepted: input.providerAccepted,
            delivered: input.delivered,
            attempt: input.attempt,
            reason: input.reason,
        },
    });

    return NextResponse.json({ success: true }, {
        headers: { "Cache-Control": "no-store" },
    });
}
