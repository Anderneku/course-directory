import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
    rpc: vi.fn(),
    writeAuditLog: vi.fn(),
    generateClaimCode: vi.fn(),
}));

vi.mock("@/lib/supabase/admin", () => ({
    supabaseAdmin: { rpc: mocks.rpc },
}));
vi.mock("@/lib/audit-log", () => ({
    writeAuditLog: mocks.writeAuditLog,
}));
vi.mock("@/lib/claims/claim-code", () => ({
    generateClaimCode: mocks.generateClaimCode,
}));
vi.mock("server-only", () => ({}));

import { POST } from "@/app/api/registration/claim-code/resend/route";

const CLAIM_CODE = "ABCD-EF01-2345-6789";

function request(
    body: unknown,
    secret = "unit-test-webhook-secret",
) {
    return new NextRequest(
        "http://localhost/api/registration/claim-code/resend",
        {
            method: "POST",
            headers: {
                "content-type": "application/json",
                "x-webhook-secret": secret,
            },
            body: JSON.stringify(body),
        },
    );
}

describe("POST /api/registration/claim-code/resend", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.generateClaimCode.mockReturnValue({
            code: CLAIM_CODE,
            codeHash: "hashed-claim-code",
        });
        mocks.rpc.mockResolvedValue({
            data: { success: true, studentId: "student-id" },
            error: null,
        });
        mocks.writeAuditLog.mockResolvedValue(undefined);
    });

    it("returns an issued code when audit writes fail", async () => {
        mocks.writeAuditLog.mockRejectedValue(new Error("audit unavailable"));

        const response = await POST(request({
            submissionId: "submission-test",
            email: "student@example.test",
        }));

        expect(response.status).toBe(200);
        expect(await response.json()).toMatchObject({
            success: true,
            claimCode: CLAIM_CODE,
        });
        expect(mocks.rpc).toHaveBeenCalledWith("resend_claim_code", {
            p_submission_id: "submission-test",
            p_email: "student@example.test",
            p_code_hash: "hashed-claim-code",
            p_expires_at: expect.any(String),
        });
        expect(mocks.writeAuditLog).toHaveBeenCalledTimes(2);
    });

    it("preserves resend rate limits when audit writes fail", async () => {
        mocks.writeAuditLog.mockRejectedValue(new Error("audit unavailable"));
        mocks.rpc.mockResolvedValue({
            data: {
                success: false,
                reason: "cooldown",
                retryAfterSeconds: 30,
            },
            error: null,
        });

        const response = await POST(request({
            submissionId: "submission-test",
            email: "student@example.test",
        }));

        expect(response.status).toBe(429);
        expect(await response.json()).toMatchObject({
            success: false,
            retryAfterSeconds: 30,
        });
    });

    it("rejects invalid authentication before issuing a code", async () => {
        const response = await POST(request({
            submissionId: "submission-test",
            email: "student@example.test",
        }, "wrong-secret"));

        expect(response.status).toBe(401);
        expect(mocks.rpc).not.toHaveBeenCalled();
    });
});
