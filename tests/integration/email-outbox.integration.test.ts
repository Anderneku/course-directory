import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
    createTestSupabaseClient,
} from "./supabase-test-client";

const supabase = createTestSupabaseClient();
const otherSupabase = createTestSupabaseClient();

type RegistrationFixture = {
    submissionId: string;
    studentId?: string;
    student: {
        fullName: string;
        matricNumber: string;
        email: string;
    };
    profile: Record<string, unknown>;
};

type ClaimedJob = {
    id: string;
    lease_token: string;
};

let fixture: RegistrationFixture = {
    submissionId: "",
    student: { fullName: "", matricNumber: "", email: "" },
    profile: {},
};

function getSingleRow(data: unknown): Record<string, unknown> | null {
    const value = Array.isArray(data) ? data[0] : data;
    return value !== null && typeof value === "object"
        ? value as Record<string, unknown>
        : null;
}

async function createRegistrationFixture(): Promise<RegistrationFixture> {
    const submissionId = `vitest-${randomUUID()}`;
    const student = {
        fullName: "Vitest Integration Student",
        matricNumber: `VTEST-${randomUUID()}`,
        email: `vitest-${randomUUID()}@example.test`,
    };
    const profile = {
        displayName: "Vitest",
        bio: "",
        personalityTraits: "",
        hobbies: [],
        freeTimeActivities: "",
        sports: [],
        musicGenres: [],
        musicArtists: "",
        favouriteMedia: "",
        conversationTopics: "",
        interestingFact: "",
        wantsToTry: "",
        socialPersonality: "",
        idealFreeDay: "",
        passion: "",
        preferredGroupActivities: [],
        preferredConversationTopics: [],
        meetingPreference: "",
    };

    fixture = { submissionId, student, profile };

    const { data, error } = await supabase.rpc(
        "register_student_with_email_job",
        {
            p_submission_id: submissionId,
            p_raw_data: { submissionId, student, profile },
            p_student: student,
            p_profile: profile,
        }
    );

    if (error) {
        throw new Error(`Test registration RPC failed: ${error.message}`);
    }

    const registration = getSingleRow(data);
    if (
        !registration ||
        registration.duplicate !== false ||
        typeof registration.studentId !== "string"
    ) {
        throw new Error("Test registration RPC returned an invalid result.");
    }

    fixture.studentId = registration.studentId;
    return fixture;
}

async function getOutboxRow() {
    const { data, error } = await supabase
        .from("email_outbox")
        .select(
            "id, submission_id, student_id, status, attempts, max_attempts, next_attempt_at, locked_until, lease_token, last_error, provider_accepted_at"
        )
        .eq("submission_id", fixture.submissionId)
        .maybeSingle();

    if (error) throw new Error(`Outbox lookup failed: ${error.message}`);
    return data;
}

async function assertNoOtherActiveOutboxJobs() {
    const { data, error } = await supabase
        .from("email_outbox")
        .select("submission_id")
        .in("status", ["pending", "processing"]);

    if (error) throw new Error(`Outbox isolation check failed: ${error.message}`);

    const unrelated = (data ?? []).filter(
        (row) => row.submission_id !== fixture.submissionId
    );
    if (unrelated.length > 0) {
        throw new Error(
            "Integration database has unrelated pending/processing email jobs. " +
            "Use an isolated test database before exercising global claim RPCs."
        );
    }
}

async function claimJob(
    client = supabase,
    leaseSeconds = 300
): Promise<ClaimedJob | null> {
    const { data, error } = await client.rpc("claim_email_outbox_job", {
        p_lease_seconds: leaseSeconds,
    });
    if (error) throw new Error(`Claim RPC failed: ${error.message}`);

    const row = getSingleRow(data);
    if (!row) return null;
    if (
        typeof row.id !== "string" ||
        typeof row.lease_token !== "string"
    ) {
        throw new Error("Claim RPC did not return id and lease_token.");
    }

    return { id: row.id, lease_token: row.lease_token };
}

async function completeJob(
    jobId: string,
    leaseToken: string,
    success: boolean,
    errorMessage: string | null = null
) {
    const { data, error } = await supabase.rpc(
        "complete_email_outbox_job",
        {
            p_job_id: jobId,
            p_lease_token: leaseToken,
            p_success: success,
            p_error: errorMessage,
        }
    );
    if (error) throw new Error(`Completion RPC failed: ${error.message}`);
    return data;
}

async function setJob(patch: Record<string, unknown>) {
    const { error } = await supabase
        .from("email_outbox")
        .update(patch)
        .eq("submission_id", fixture.submissionId);
    if (error) throw new Error(`Outbox fixture update failed: ${error.message}`);
}

async function cleanFixture() {
    if (!fixture?.submissionId) return;

    const removeBySubmission = await supabase
        .from("email_outbox")
        .delete()
        .eq("submission_id", fixture.submissionId);
    if (removeBySubmission.error) {
        throw new Error(`Outbox cleanup failed: ${removeBySubmission.error.message}`);
    }

    const removeSubmission = await supabase
        .from("registration_submissions")
        .delete()
        .eq("submission_id", fixture.submissionId);
    if (removeSubmission.error) {
        throw new Error(`Submission cleanup failed: ${removeSubmission.error.message}`);
    }

    let studentId = fixture.studentId;
    if (!studentId) {
        const studentLookup = await supabase
            .from("students")
            .select("id")
            .eq("email", fixture.student.email)
            .maybeSingle();
        if (studentLookup.error) {
            throw new Error(`Student cleanup lookup failed: ${studentLookup.error.message}`);
        }
        studentId = studentLookup.data?.id;
    }

    if (studentId) {
        const removeProfile = await supabase
            .from("student_profiles")
            .delete()
            .eq("student_id", studentId);
        if (removeProfile.error) {
            throw new Error(`Profile cleanup failed: ${removeProfile.error.message}`);
        }

        const removeStudent = await supabase
            .from("students")
            .delete()
            .eq("id", studentId);
        if (removeStudent.error) {
            throw new Error(`Student cleanup failed: ${removeStudent.error.message}`);
        }
    }

    fixture = {
        submissionId: "",
        student: { fullName: "", matricNumber: "", email: "" },
        profile: {},
    };
}

describe.sequential("Supabase email outbox RPC integration", () => {
    beforeEach(async () => {
        await createRegistrationFixture();
    });

    afterEach(async () => {
        await cleanFixture();
    });

    it("atomically creates student, profile, registration, and one outbox job; duplicates reuse it", async () => {
        const submission = await supabase
            .from("registration_submissions")
            .select("submission_id, student_id, processing_status")
            .eq("submission_id", fixture.submissionId)
            .maybeSingle();
        expect(submission.error).toBeNull();
        expect(submission.data?.student_id).toBe(fixture.studentId);

        const profile = await supabase
            .from("student_profiles")
            .select("student_id")
            .eq("student_id", fixture.studentId)
            .maybeSingle();
        expect(profile.error).toBeNull();
        expect(profile.data?.student_id).toBe(fixture.studentId);

        const firstJob = await getOutboxRow();
        expect(firstJob?.student_id).toBe(fixture.studentId);

        const duplicate = await supabase.rpc(
            "register_student_with_email_job",
            {
                p_submission_id: fixture.submissionId,
                p_raw_data: {
                    submissionId: fixture.submissionId,
                    student: fixture.student,
                    profile: fixture.profile,
                },
                p_student: fixture.student,
                p_profile: fixture.profile,
            }
        );
        expect(duplicate.error).toBeNull();
        expect(getSingleRow(duplicate.data)).toMatchObject({
            duplicate: true,
            studentId: fixture.studentId,
        });

        const jobs = await supabase
            .from("email_outbox")
            .select("id")
            .eq("submission_id", fixture.submissionId);
        expect(jobs.error).toBeNull();
        expect(jobs.data).toHaveLength(1);
    });

    it("does not leave an outbox or registration row after invalid student data fails", async () => {
        const submissionId = `vitest-invalid-${randomUUID()}`;
        const student = {
            fullName: "",
            matricNumber: "",
            email: `vitest-invalid-${randomUUID()}@example.test`,
        };
        fixture = {
            submissionId,
            student,
            profile: {},
        };

        const result = await supabase.rpc(
            "register_student_with_email_job",
            {
                p_submission_id: submissionId,
                p_raw_data: { submissionId, student, profile: {} },
                p_student: student,
                p_profile: {},
            }
        );

        expect(result.error || getSingleRow(result.data)?.success === false).toBeTruthy();

        const outbox = await supabase
            .from("email_outbox")
            .select("id")
            .eq("submission_id", submissionId);
        const submissions = await supabase
            .from("registration_submissions")
            .select("submission_id")
            .eq("submission_id", submissionId);
        expect(outbox.error).toBeNull();
        expect(submissions.error).toBeNull();
        expect(outbox.data).toHaveLength(0);
        expect(submissions.data).toHaveLength(0);
    });

    it("claims a pending job, increments attempts, and returns a lease token", async () => {
        await assertNoOtherActiveOutboxJobs();
        const before = await getOutboxRow();
        const claimed = await claimJob();
        const after = await getOutboxRow();

        expect(claimed?.id).toBe(before?.id);
        expect(claimed?.lease_token).toMatch(
            /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
        );
        expect(after?.status).toBe("processing");
        expect(after?.attempts).toBe(Number(before?.attempts) + 1);
        expect(after?.lease_token).toBe(claimed?.lease_token);
    });

    it("does not claim jobs scheduled for the future", async () => {
        await setJob({
            status: "pending",
            next_attempt_at: new Date(Date.now() + 60_000).toISOString(),
        });
        await assertNoOtherActiveOutboxJobs();

        expect(await claimJob()).toBeNull();
        expect((await getOutboxRow())?.status).toBe("pending");
    });

    it("marks exhausted pending jobs failed rather than claiming them", async () => {
        const row = await getOutboxRow();
        await setJob({
            status: "pending",
            attempts: row?.max_attempts,
            next_attempt_at: new Date(Date.now() - 60_000).toISOString(),
        });
        await assertNoOtherActiveOutboxJobs();

        expect(await claimJob()).toBeNull();
        expect((await getOutboxRow())?.status).toBe("failed");
    });

    it("reclaims expired processing jobs with a new lease token", async () => {
        await assertNoOtherActiveOutboxJobs();
        const firstClaim = await claimJob(supabase, 300);
        expect(firstClaim).not.toBeNull();

        await setJob({
            locked_until: new Date(Date.now() - 60_000).toISOString(),
        });
        const secondClaim = await claimJob(supabase, 300);

        expect(secondClaim?.id).toBe(firstClaim?.id);
        expect(secondClaim?.lease_token).not.toBe(firstClaim?.lease_token);
        expect((await getOutboxRow())?.status).toBe("processing");
    });

    it("rejects a stale lease and accepts only the current worker token", async () => {
        await assertNoOtherActiveOutboxJobs();
        const workerA = await claimJob(supabase, 300);
        expect(workerA).not.toBeNull();

        await setJob({
            locked_until: new Date(Date.now() - 60_000).toISOString(),
        });
        const workerB = await claimJob(supabase, 300);
        expect(workerB?.lease_token).not.toBe(workerA?.lease_token);

        expect(
            await completeJob(workerA!.id, workerA!.lease_token, true)
        ).toBe(false);
        expect(
            await completeJob(workerB!.id, workerB!.lease_token, true)
        ).toBe(true);

        const completed = await getOutboxRow();
        expect(completed?.status).toBe("sent");
        expect(completed?.provider_accepted_at).toBeTruthy();
        expect(completed?.locked_until).toBeNull();
        expect(completed?.lease_token).toBeNull();

        expect(
            await completeJob(workerB!.id, workerB!.lease_token, true)
        ).toBe(false);
    });

    it("schedules the configured retry delays without incrementing attempts on completion", async () => {
        const expectedDelayMinutes = [1, 5, 15, 60];
        const initial = await getOutboxRow();
        expect(Number(initial?.max_attempts)).toBeGreaterThanOrEqual(
            expectedDelayMinutes.length + 1
        );
        await assertNoOtherActiveOutboxJobs();

        for (const [index, delayMinutes] of expectedDelayMinutes.entries()) {
            if (index > 0) {
                await setJob({
                    next_attempt_at: new Date(Date.now() - 1_000).toISOString(),
                });
            }

            const claimed = await claimJob();
            expect(claimed).not.toBeNull();
            const beforeCompletion = await getOutboxRow();
            expect(beforeCompletion?.attempts).toBe(index + 1);
            const completedAt = Date.now();

            expect(
                await completeJob(
                    claimed!.id,
                    claimed!.lease_token,
                    false,
                    "provider_error"
                )
            ).toBe(true);

            const after = await getOutboxRow();
            const scheduledAt = new Date(after!.next_attempt_at).getTime();
            const delayMs = scheduledAt - completedAt;
            expect(after?.status).toBe("pending");
            expect(after?.last_error).toBe("provider_error");
            expect(after?.attempts).toBe(beforeCompletion?.attempts);
            expect(delayMs).toBeGreaterThanOrEqual(delayMinutes * 60_000 - 15_000);
            expect(delayMs).toBeLessThanOrEqual(delayMinutes * 60_000 + 30_000);
            expect(after?.locked_until).toBeNull();
            expect(after?.lease_token).toBeNull();
        }

        await setJob({ next_attempt_at: new Date(Date.now() - 1_000).toISOString() });
        const retry = await claimJob();
        expect(retry?.id).toBe((await getOutboxRow())?.id);
        expect((await getOutboxRow())?.attempts).toBe(5);
    });

    it("rejects an incorrect lease token without changing the claimed job", async () => {
        await assertNoOtherActiveOutboxJobs();
        const claimed = await claimJob();
        expect(claimed).not.toBeNull();

        expect(
            await completeJob(claimed!.id, randomUUID(), true)
        ).toBe(false);
        const row = await getOutboxRow();
        expect(row?.status).toBe("processing");
        expect(row?.lease_token).toBe(claimed?.lease_token);
    });

    it("returns null for an empty claimable queue", async () => {
        await setJob({
            status: "sent",
            next_attempt_at: new Date(Date.now() + 60_000).toISOString(),
        });
        await assertNoOtherActiveOutboxJobs();
        expect(await claimJob()).toBeNull();
    });

    it("allows only one concurrent worker to claim the fixture job", async () => {
        await assertNoOtherActiveOutboxJobs();
        const results = await Promise.all([
            claimJob(supabase),
            claimJob(otherSupabase),
        ]);
        const claimed = results.filter((result) => result !== null);

        expect(claimed).toHaveLength(1);
        expect(claimed[0]?.id).toBe((await getOutboxRow())?.id);
    });
});
