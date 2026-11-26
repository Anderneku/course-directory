import { NextResponse } from "next/server";
import { z } from "zod";

import { generateClaimCode } from "@/lib/claims/claim-code";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { isValidWebhookSecret } from "@/lib/webhook-auth";

const LEASE_SECONDS = 300;
const CLAIM_CODE_TTL_MS = 24 * 60 * 60 * 1000;
const leaseTokenSchema = z.string().uuid();

function jsonResponse(body: object, status = 200) {
    return NextResponse.json(body, {
        status,
        headers: { "Cache-Control": "no-store" },
    });
}

async function markJobFailed(
    jobId: string,
    leaseToken: string,
    reason: string
): Promise<void> {
    try {
        const { error } = await supabaseAdmin.rpc("complete_email_outbox_job", {
            p_job_id: jobId,
            p_lease_token: leaseToken,
            p_success: false,
            p_error: reason,
        });

        if (error) {
            console.error("Failed to release email outbox job for retry:", {
                jobId,
                code: error.code,
                message: error.message,
            });
        }
    } catch (error) {
        console.error("Failed to release email outbox job for retry:", {
            jobId,
            error: error instanceof Error ? error.name : "UnknownError",
        });
    }
}

export async function POST(request: Request) {
    if (!isValidWebhookSecret(request.headers.get("x-webhook-secret"))) {
        return jsonResponse({ success: false, message: "Unauthorized." }, 401);
    }

    let claimData: unknown;
    try {
        const { data, error } = await supabaseAdmin.rpc(
            "claim_email_outbox_job",
            { p_lease_seconds: LEASE_SECONDS }
        );

        if (error) {
            console.error("Email outbox claim failed:", {
                code: error.code,
                message: error.message,
            });
            return jsonResponse({ success: false, message: "Unable to claim an email job." }, 500);
        }

        claimData = data;
    } catch (error) {
        console.error("Email outbox claim failed:", {
            error: error instanceof Error ? error.name : "UnknownError",
        });
        return jsonResponse({ success: false, message: "Unable to claim an email job." }, 500);
    }

    const claimedJob = Array.isArray(claimData) ? claimData[0] : claimData;
    if (claimedJob == null) {
        return jsonResponse({ success: true, job: null });
    }

    const jobId =
        typeof claimedJob === "object" &&
        claimedJob !== null &&
        "id" in claimedJob &&
        typeof claimedJob.id === "string"
            ? claimedJob.id
            : null;

    const leaseTokenValue =
        typeof claimedJob === "object" &&
        claimedJob !== null &&
        "lease_token" in claimedJob
            ? claimedJob.lease_token
            : typeof claimedJob === "object" &&
                claimedJob !== null &&
                "leaseToken" in claimedJob
                ? claimedJob.leaseToken
                : null;
    const leaseTokenResult = leaseTokenSchema.safeParse(leaseTokenValue);

    if (!jobId || !leaseTokenResult.success) {
        console.error("Email outbox claim returned an invalid job.");
        return jsonResponse({ success: false, message: "Unable to prepare an email job." }, 500);
    }

    const leaseToken = leaseTokenResult.data;

    try {
        const { data: job, error: jobError } = await supabaseAdmin
            .from("email_outbox")
            .select("id, submission_id, student_id, attempts")
            .eq("id", jobId)
            .maybeSingle();

        if (jobError) {
            console.error("Email outbox job lookup failed:", {
                jobId,
                code: jobError.code,
                message: jobError.message,
            });
            await markJobFailed(jobId, leaseToken, "job_lookup_failed");
            return jsonResponse({ success: false, message: "Unable to prepare an email job." }, 500);
        }

        if (
            !job ||
            typeof job.submission_id !== "string" ||
            typeof job.student_id !== "string" ||
            typeof job.attempts !== "number"
        ) {
            console.error("Claimed email outbox job has invalid data.", { jobId });
            await markJobFailed(jobId, leaseToken, "invalid_job_data");
            return jsonResponse({ success: false, message: "Unable to prepare an email job." }, 500);
        }

        const { data: student, error: studentError } = await supabaseAdmin
            .from("students")
            .select("full_name, email")
            .eq("id", job.student_id)
            .maybeSingle();

        if (studentError || !student || !student.full_name || !student.email) {
            console.error("Email outbox student lookup failed:", {
                jobId,
                code: studentError?.code,
                message: studentError?.message,
            });
            await markJobFailed(jobId, leaseToken, "student_lookup_failed");
            return jsonResponse({ success: false, message: "Unable to prepare an email job." }, 500);
        }

        const { code, codeHash } = generateClaimCode();
        const expiresAt = new Date(Date.now() + CLAIM_CODE_TTL_MS).toISOString();
        const { error: issueError } = await supabaseAdmin.rpc("issue_claim_code", {
            p_student_id: job.student_id,
            p_code_hash: codeHash,
            p_expires_at: expiresAt,
        });

        if (issueError) {
            console.error("Email claim-code preparation failed:", {
                jobId,
                code: issueError.code,
                message: issueError.message,
            });
            await markJobFailed(jobId, leaseToken, "claim_code_issue_failed");
            return jsonResponse({ success: false, message: "Unable to prepare an email job." }, 500);
        }

        return jsonResponse({
            success: true,
            job: {
                id: job.id,
                submissionId: job.submission_id,
                studentId: job.student_id,
                email: student.email,
                fullName: student.full_name,
                claimCode: code,
                attempt: job.attempts,
                leaseToken,
            },
        });
    } catch (error) {
        console.error("Email outbox job preparation failed:", {
            jobId,
            error: error instanceof Error ? error.name : "UnknownError",
        });
        await markJobFailed(jobId, leaseToken, "job_preparation_failed");
        return jsonResponse({ success: false, message: "Unable to prepare an email job." }, 500);
    }
}
