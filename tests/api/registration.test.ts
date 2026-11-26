import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
    rpc: vi.fn(),
    from: vi.fn(),
    writeAuditLog: vi.fn(),
}));

vi.mock("@/lib/supabase/admin", () => ({
    supabaseAdmin: { rpc: mocks.rpc, from: mocks.from },
}));
vi.mock("@/lib/audit-log", () => ({
    writeAuditLog: mocks.writeAuditLog,
}));
vi.mock("server-only", () => ({}));

import { POST } from "@/app/api/registration/route";

const STUDENT_ID = "6a07c46d-a5ef-4bb5-b294-4f3f811df3c4";
const EMAIL_JOB_ID = "c1b6ec8c-1296-4ea6-9d62-a5d4213e15af";

const registration = {
    submissionId: "submission-test",
    student: {
        fullName: "  Test Student  ",
        matricNumber: " MAT-123 ",
        email: "student@example.test",
    },
    profile: {
        displayName: "Test",
    },
};

function request(body: unknown, secret = "unit-test-webhook-secret") {
    return new NextRequest("http://localhost/api/registration", {
        method: "POST",
        headers: {
            "content-type": "application/json",
            "x-webhook-secret": secret,
        },
        body: JSON.stringify(body),
    });
}

function emailJobQuery(data: unknown, error: unknown = null) {
    const query = {
        select: vi.fn(),
        eq: vi.fn(),
        maybeSingle: vi.fn().mockResolvedValue({ data, error }),
    };
    query.select.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    return query;
}

describe("POST /api/registration", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.rpc.mockResolvedValue({
            data: { duplicate: false, studentId: STUDENT_ID },
            error: null,
        });
        mocks.from.mockReturnValue(emailJobQuery({ id: EMAIL_JOB_ID }));
        mocks.writeAuditLog.mockResolvedValue(undefined);
    });

    it("registers through the atomic RPC and returns the existing outbox job id", async () => {
        const response = await POST(request(registration));
        const result = await response.json();

        expect(response.status).toBe(200);
        expect(result).toEqual({
            success: true,
            duplicate: false,
            studentId: STUDENT_ID,
            emailJobId: EMAIL_JOB_ID,
        });
        expect(result).not.toHaveProperty("claimCode");
        expect(mocks.rpc).toHaveBeenCalledWith(
            "register_student_with_email_job",
            {
                p_submission_id: registration.submissionId,
                p_raw_data: registration,
                p_student: {
                    fullName: "Test Student",
                    matricNumber: "MAT-123",
                    email: "student@example.test",
                },
                p_profile: expect.objectContaining({ displayName: "Test" }),
            }
        );
        expect(mocks.from).toHaveBeenCalledWith("email_outbox");
    });

    it("returns the same outbox job for a duplicate submission", async () => {
        mocks.rpc.mockResolvedValue({
            data: { duplicate: true, studentId: STUDENT_ID },
            error: null,
        });

        const response = await POST(request(registration));
        expect(response.status).toBe(200);
        expect(await response.json()).toMatchObject({
            success: true,
            duplicate: true,
            studentId: STUDENT_ID,
            emailJobId: EMAIL_JOB_ID,
        });
        expect(mocks.rpc).toHaveBeenCalledTimes(1);
    });

    it("rejects invalid registration data before the RPC", async () => {
        const response = await POST(request({
            ...registration,
            student: { ...registration.student, email: "not-an-email" },
        }));

        expect(response.status).toBe(400);
        expect(mocks.rpc).not.toHaveBeenCalled();
    });

    it("rejects invalid webhook authentication", async () => {
        const response = await POST(request(registration, "wrong-secret"));
        expect(response.status).toBe(401);
        expect(mocks.rpc).not.toHaveBeenCalled();
    });

    it("hides database details from failed registration responses", async () => {
        mocks.rpc.mockResolvedValue({
            data: null,
            error: {
                code: "XX000",
                message: "private database detail",
                details: "private SQL detail",
            },
        });

        const response = await POST(request(registration));
        expect(response.status).toBe(500);
        const responseText = await response.text();
        expect(responseText).not.toContain("private database detail");
        expect(responseText).not.toContain("private SQL detail");
    });

    it("keeps a successful registration successful when audit logging rejects", async () => {
        mocks.writeAuditLog.mockRejectedValue(new Error("audit unavailable"));

        const response = await POST(request(registration));
        expect(response.status).toBe(200);
        expect(await response.json()).toMatchObject({
            success: true,
            studentId: STUDENT_ID,
            emailJobId: EMAIL_JOB_ID,
        });
    });
});
