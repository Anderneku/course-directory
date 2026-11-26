import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
    rpc: vi.fn(),
    writeAuditLog: vi.fn(),
}));

vi.mock("@/lib/supabase/admin", () => ({
    supabaseAdmin: { rpc: mocks.rpc },
}));
vi.mock("@/lib/audit-log", () => ({
    writeAuditLog: mocks.writeAuditLog,
}));
vi.mock("server-only", () => ({}));

import { POST } from "@/app/api/registration/email/complete/route";

const JOB_ID = "c1b6ec8c-1296-4ea6-9d62-a5d4213e15af";
const LEASE_TOKEN = "ae1f0ebc-14b6-459d-a118-6ce0d5300128";

function request(body: unknown, secret = "unit-test-webhook-secret") {
    return new NextRequest("http://localhost/api/registration/email/complete", {
        method: "POST",
        headers: {
            "content-type": "application/json",
            "x-webhook-secret": secret,
        },
        body: JSON.stringify(body),
    });
}

describe("POST /api/registration/email/complete", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.rpc.mockResolvedValue({ data: true, error: null });
        mocks.writeAuditLog.mockResolvedValue(undefined);
    });

    it("passes the lease token to the RPC and audits only successful completion", async () => {
        const response = await POST(request({
            jobId: JOB_ID,
            leaseToken: LEASE_TOKEN,
            success: true,
        }));

        expect(response.status).toBe(200);
        expect(await response.json()).toMatchObject({
            success: true,
            completed: true,
        });
        expect(mocks.rpc).toHaveBeenCalledWith("complete_email_outbox_job", {
            p_job_id: JOB_ID,
            p_lease_token: LEASE_TOKEN,
            p_success: true,
            p_error: null,
        });
        expect(mocks.writeAuditLog).toHaveBeenCalledTimes(1);
        expect(mocks.writeAuditLog).toHaveBeenCalledWith(expect.objectContaining({
            action: "claim_code.email_sent",
        }));
    });

    it("returns 409 and does not audit when the RPC rejects a stale lease", async () => {
        mocks.rpc.mockResolvedValue({ data: false, error: null });

        const response = await POST(request({
            jobId: JOB_ID,
            leaseToken: LEASE_TOKEN,
            success: true,
        }));

        expect(response.status).toBe(409);
        expect(await response.json()).toMatchObject({
            success: false,
            completed: false,
        });
        expect(mocks.writeAuditLog).not.toHaveBeenCalled();
    });

    it("rejects a missing or malformed lease token before calling the RPC", async () => {
        for (const body of [
            { jobId: JOB_ID, success: true },
            { jobId: JOB_ID, leaseToken: "not-a-uuid", success: true },
        ]) {
            const response = await POST(request(body));
            expect(response.status).toBe(400);
        }

        expect(mocks.rpc).not.toHaveBeenCalled();
        expect(mocks.writeAuditLog).not.toHaveBeenCalled();
    });

    it("rejects invalid webhook authentication", async () => {
        const response = await POST(request({
            jobId: JOB_ID,
            leaseToken: LEASE_TOKEN,
            success: true,
        }, "wrong-secret"));

        expect(response.status).toBe(401);
        expect(mocks.rpc).not.toHaveBeenCalled();
    });

    it("does not audit when the RPC reports a database error", async () => {
        mocks.rpc.mockResolvedValue({
            data: null,
            error: { code: "XX000", message: "private database detail" },
        });

        const response = await POST(request({
            jobId: JOB_ID,
            leaseToken: LEASE_TOKEN,
            success: false,
            error: "MailApp send failed.",
        }));

        expect(response.status).toBe(500);
        expect(await response.text()).not.toContain("private database detail");
        expect(mocks.writeAuditLog).not.toHaveBeenCalled();
    });

    it("does not turn a successful completion into a failure when auditing rejects", async () => {
        mocks.writeAuditLog.mockRejectedValue(new Error("audit unavailable"));

        const response = await POST(request({
            jobId: JOB_ID,
            leaseToken: LEASE_TOKEN,
            success: true,
        }));

        expect(response.status).toBe(200);
        expect(await response.json()).toMatchObject({ success: true });
    });
});
