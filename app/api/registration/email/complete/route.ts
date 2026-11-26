import { NextResponse } from "next/server";
import { z } from "zod";

import { writeAuditLog } from "@/lib/audit-log";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { isValidWebhookSecret } from "@/lib/webhook-auth";

const completionSchema = z.object({
    jobId: z.string().uuid(),
    leaseToken: z.string().uuid(),
    success: z.boolean(),
    error: z.string().optional(),
}).strict();

export async function POST(request: Request) {
    if (!isValidWebhookSecret(request.headers.get("x-webhook-secret"))) {
        return NextResponse.json(
            { success: false, message: "Unauthorized." },
            { status: 401, headers: { "Cache-Control": "no-store" } }
        );
    }

    let body: unknown;
    try {
        body = await request.json();
    } catch {
        return NextResponse.json(
            { success: false, message: "Invalid JSON body." },
            { status: 400, headers: { "Cache-Control": "no-store" } }
        );
    }

    const parsed = completionSchema.safeParse(body);
    if (!parsed.success) {
        return NextResponse.json(
            { success: false, message: "Invalid email job completion." },
            { status: 400, headers: { "Cache-Control": "no-store" } }
        );
    }

    const input = parsed.data;
    try {
        const { data, error } = await supabaseAdmin.rpc(
            "complete_email_outbox_job",
            {
                p_job_id: input.jobId,
                p_lease_token: input.leaseToken,
                p_success: input.success,
                p_error: input.error ?? null,
            }
        );

        if (error) {
            console.error("Email outbox completion failed:", {
                jobId: input.jobId,
                code: error.code,
                message: error.message,
            });
            return NextResponse.json(
                { success: false, message: "Unable to complete the email job." },
                { status: 500, headers: { "Cache-Control": "no-store" } }
            );
        }
        if (data !== true) {
            return NextResponse.json(
                {
                    success: false,
                    completed: false,
                    message: "Email job lease is invalid or has expired.",
                },
                {
                    status: 409,
                    headers: { "Cache-Control": "no-store" },
                }
            );
        }
    } catch (error) {
        console.error("Email outbox completion failed:", {
            jobId: input.jobId,
            error: error instanceof Error ? error.name : "UnknownError",
        });
        return NextResponse.json(
            { success: false, message: "Unable to complete the email job." },
            { status: 500, headers: { "Cache-Control": "no-store" } }
        );
    }

    try {
        await writeAuditLog({
            action: input.success ? "claim_code.email_sent" : "claim_code.email_failed",
            actorType: "system",
            actorId: "google-apps-script",
            newData: { emailJobId: input.jobId },
        });
    } catch (auditError) {
        console.error("Email job audit logging failed:", {
            jobId: input.jobId,
            error: auditError instanceof Error ? auditError.name : "UnknownError",
        });
    }


    return NextResponse.json(
        { success: true, completed: true },
        { headers: { "Cache-Control": "no-store" } }
    );
}
