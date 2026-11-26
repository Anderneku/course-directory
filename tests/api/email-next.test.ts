import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
    rpc: vi.fn(),
    from: vi.fn(),
    generateClaimCode: vi.fn(),
}));

vi.mock("@/lib/supabase/admin", () => ({
    supabaseAdmin: { rpc: mocks.rpc, from: mocks.from },
}));
vi.mock("@/lib/claims/claim-code", () => ({
    generateClaimCode: mocks.generateClaimCode,
}));
vi.mock("server-only", () => ({}));

import { POST } from "@/app/api/registration/email/next/route";

const JOB_ID = "c1b6ec8c-1296-4ea6-9d62-a5d4213e15af";
const STUDENT_ID = "6a07c46d-a5ef-4bb5-b294-4f3f811df3c4";
const LEASE_TOKEN = "ae1f0ebc-14b6-459d-a118-6ce0d5300128";
const CLAIM_CODE = "ABCD-EF01-2345-6789";

function request(secret = "unit-test-webhook-secret") {
    return new NextRequest("http://localhost/api/registration/email/next", {
        method: "POST",
        headers: { "x-webhook-secret": secret },
    });
}

function queryResult(data: unknown, error: unknown = null) {
    const query = {
        select: vi.fn(),
        eq: vi.fn(),
        maybeSingle: vi.fn().mockResolvedValue({ data, error }),
    };
    query.select.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    return query;
}

describe("POST /api/registration/email/next", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.generateClaimCode.mockReturnValue({
            code: CLAIM_CODE,
            codeHash: "hashed-claim-code",
        });
        mocks.rpc.mockImplementation(async (name: string) => {
            if (name === "claim_email_outbox_job") {
                return {
                    data: { id: JOB_ID, lease_token: LEASE_TOKEN },
                    error: null,
                };
            }
            return { data: null, error: null };
        });
        mocks.from.mockImplementation((table: string) => {
            if (table === "email_outbox") {
                return queryResult({
                    id: JOB_ID,
                    submission_id: "submission-test",
                    student_id: STUDENT_ID,
                    attempts: 2,
                });
            }
            return queryResult({
                full_name: "Test Student",
                email: "student@example.test",
            });
        });
    });

    it("returns the claim code and lease token while issuing only its hash", async () => {
        const response = await POST(request());
        const result = await response.json();

        expect(response.status).toBe(200);
        expect(result).toEqual({
            success: true,
            job: {
                id: JOB_ID,
                submissionId: "submission-test",
                studentId: STUDENT_ID,
                email: "student@example.test",
                fullName: "Test Student",
                claimCode: CLAIM_CODE,
                attempt: 2,
                leaseToken: LEASE_TOKEN,
            },
        });
        expect(mocks.rpc).toHaveBeenNthCalledWith(1, "claim_email_outbox_job", {
            p_lease_seconds: 300,
        });
        expect(mocks.rpc).toHaveBeenNthCalledWith(2, "issue_claim_code", {
            p_student_id: STUDENT_ID,
            p_code_hash: "hashed-claim-code",
            p_expires_at: expect.any(String),
        });
    });

    it("returns a successful null job for an empty queue", async () => {
        mocks.rpc.mockResolvedValueOnce({ data: null, error: null });

        const response = await POST(request());
        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({ success: true, job: null });
        expect(mocks.from).not.toHaveBeenCalled();
    });

    it("rejects invalid webhook authentication", async () => {
        const response = await POST(request("wrong-secret"));
        expect(response.status).toBe(401);
        expect(mocks.rpc).not.toHaveBeenCalled();
    });

    it("fails safely when the claim RPC omits its lease token", async () => {
        mocks.rpc.mockResolvedValueOnce({
            data: { id: JOB_ID },
            error: null,
        });

        const response = await POST(request());
        expect(response.status).toBe(500);
        expect(await response.text()).not.toContain(CLAIM_CODE);
        expect(mocks.from).not.toHaveBeenCalled();
    });

    it("marks the claimed job failed when student preparation fails", async () => {
        mocks.from.mockImplementation((table: string) => {
            if (table === "email_outbox") {
                return queryResult({
                    id: JOB_ID,
                    submission_id: "submission-test",
                    student_id: STUDENT_ID,
                    attempts: 1,
                });
            }
            return queryResult(null, { code: "DBERR", message: "lookup failed" });
        });

        const response = await POST(request());
        expect(response.status).toBe(500);
        expect(mocks.rpc).toHaveBeenLastCalledWith("complete_email_outbox_job", {
            p_job_id: JOB_ID,
            p_lease_token: LEASE_TOKEN,
            p_success: false,
            p_error: "student_lookup_failed",
        });
    });
});
