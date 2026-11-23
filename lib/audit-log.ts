import "server-only";

import { supabaseAdmin } from "@/lib/supabase/admin";

export type AuditAction =
    | "registration.received"
    | "registration.student_created"
    | "registration.profile_created"
    | "registration.photos_finalized"
    | "registration.completed"
    | "registration.failed"
    | "account.claim_code_redeemed"
    | "account.linking_failed"
    | "profile.updated"
    | "profile.visibility_changed"
    | "photo.profile_replaced"
    | "photo.additional_uploaded"
    | "photo.additional_deleted"
    | "photo.upload_failed"
    | "claim_code.generated"
    | "claim_code.email_sent"
    | "claim_code.email_failed"
    | "claim_code.resend_requested";

export type AuditActorType = "system" | "student" | "admin";

export type AuditJson = Record<string, unknown> | unknown[] | null;

type WriteAuditLogInput = {
    action: AuditAction;
    actorType: AuditActorType;
    actorId?: string | number | null;
    studentId?: string | null;
    submissionId?: string | null;
    oldData?: AuditJson;
    newData?: AuditJson;
};

export async function writeAuditLog(input: WriteAuditLogInput): Promise<void> {
    try {
        const { error } = await supabaseAdmin.from("audit_logs").insert({
            action: input.action,
            actor_type: input.actorType,
            actor_id: input.actorId == null ? null : String(input.actorId),
            student_id: input.studentId ?? null,
            submission_id: input.submissionId ?? null,
            old_data: input.oldData ?? null,
            new_data: input.newData ?? null,
        });

        if (error) {
            console.error("Audit log insertion failed:", {
                action: input.action,
                code: error.code,
                message: error.message,
            });
        }
    } catch (error) {
        console.error("Audit log insertion threw an unexpected error:", {
            action: input.action,
            error: error instanceof Error ? error.name : "UnknownError",
        });
    }
}
