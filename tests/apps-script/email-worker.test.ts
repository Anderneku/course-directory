import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import vm from "node:vm";
import { beforeEach, describe, expect, it, vi } from "vitest";

const CLAIM_CODE = "ABCD-EF01-2345-6789";
const LEASE_TOKEN = "ae1f0ebc-14b6-459d-a118-6ce0d5300128";
const JOB_ID = "c1b6ec8c-1296-4ea6-9d62-a5d4213e15af";

type AppsScriptContext = {
    processEmailQueue: () => void;
    claimNextEmailJob: () => unknown;
    resendClaimCode: (
      submissionId: string,
      email: string,
      fullName: string,
    ) => unknown;
    setupEmailWorker: () => void;
};

type EmailJob = {
    id: string;
    leaseToken: string;
    submissionId: string;
    email: string;
    fullName: string;
    claimCode: string;
    attempt: number;
};

const code = readFileSync(resolve(process.cwd(), "Code.gs"), "utf8");

function apiResponse(body: unknown, status = 200) {
    return {
        getResponseCode: () => status,
        getContentText: () => JSON.stringify(body),
    };
}

function validJob(overrides: Partial<EmailJob> = {}): EmailJob {
    return {
        id: JOB_ID,
        leaseToken: LEASE_TOKEN,
        submissionId: "submission-test",
        email: "student@example.test",
        fullName: "Test Student",
        claimCode: CLAIM_CODE,
        attempt: 1,
        ...overrides,
    };
}

function createAppsScriptHarness(options?: {
    nextResponses?: Array<{ body: unknown; status?: number }>;
    completionResponses?: Array<{ body: unknown; status?: number }>;
    resendResponses?: Array<{ body: unknown; status?: number }>;
    lockAvailable?: boolean;
    sendError?: Error;
    triggerHandlers?: string[];
}) {
    const nextResponses = [...(options?.nextResponses ?? [])];
    const completionResponses = [...(options?.completionResponses ?? [])];
    const resendResponses = [...(options?.resendResponses ?? [])];
    const mailCalls: unknown[] = [];
    const completionPayloads: unknown[] = [];
    const resendPayloads: unknown[] = [];
    const logs: string[] = [];
    const triggerHandlers = [...(options?.triggerHandlers ?? [])];
    const createdTriggers: Array<{ handler: string; interval: number }> = [];
    const deletedTriggers: string[] = [];
    const lock = {
        tryLock: vi.fn(() => options?.lockAvailable ?? true),
        releaseLock: vi.fn(),
    };
    const fetch = vi.fn((url: string, request: { payload?: string }) => {
        if (url.endsWith("/email/next")) {
            const next = nextResponses.shift() ?? {
                body: { success: true, job: null },
            };
            return apiResponse(next.body, next.status);
        }

        if (url.endsWith("/email/complete")) {
            completionPayloads.push(JSON.parse(request.payload ?? "{}"));
            const completion = completionResponses.shift() ?? {
                body: { success: true, completed: true },
            };
            return apiResponse(completion.body, completion.status);
        }

        if (url.endsWith("/claim-code/resend")) {
            resendPayloads.push(JSON.parse(request.payload ?? "{}"));
            const resend = resendResponses.shift() ?? {
                body: {
                    success: true,
                    claimCode: CLAIM_CODE,
                    expiresAt: "2030-01-01T00:00:00.000Z",
                },
            };
            return apiResponse(resend.body, resend.status);
        }

        throw new Error("Unexpected URLFetchApp endpoint.");
    });
    const scriptApp = {
        getProjectTriggers: vi.fn(() => triggerHandlers.map((handler) => ({
            getHandlerFunction: () => handler,
        }))),
        deleteTrigger: vi.fn((trigger: { getHandlerFunction: () => string }) => {
            const handler = trigger.getHandlerFunction();
            const index = triggerHandlers.indexOf(handler);
            if (index !== -1) triggerHandlers.splice(index, 1);
            deletedTriggers.push(handler);
        }),
        newTrigger: vi.fn((handler: string) => ({
            timeBased: () => ({
                everyMinutes: (interval: number) => ({
                    create: () => {
                        triggerHandlers.push(handler);
                        createdTriggers.push({ handler, interval });
                    },
                }),
            }),
        })),
    };

    const sandbox = vm.createContext({
        PropertiesService: {
            getScriptProperties: () => ({
                getProperty: (key: string) =>
                    key === "WEBHOOK_SECRET" ? "test-webhook-secret" : null,
            }),
        },
        LockService: {
            getScriptLock: () => lock,
        },
        UrlFetchApp: { fetch },
        MailApp: {
            sendEmail: vi.fn((message: unknown) => {
                mailCalls.push(message);
                if (options?.sendError) throw options.sendError;
            }),
        },
        ScriptApp: scriptApp,
        Logger: {
            log: (...args: unknown[]) => logs.push(args.join(" ")),
        },
    }) as unknown as AppsScriptContext;

    vm.runInContext(code, sandbox);

    return {
        sandbox,
        fetch,
        lock,
        logs,
        mailCalls,
        completionPayloads,
        resendPayloads,
        createdTriggers,
        deletedTriggers,
        scriptApp,
    };
}

describe("Apps Script email worker", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("sends a claimed job to its recipient and completes with its lease token", () => {
        const harness = createAppsScriptHarness({
            nextResponses: [
                { body: { success: true, job: validJob() } },
            ],
        });

        harness.sandbox.processEmailQueue();

        expect(harness.mailCalls).toHaveLength(1);
        expect(harness.mailCalls[0]).toMatchObject({
            to: "student@example.test",
            subject: "Your Course Directory Linking Code",
            body: expect.stringContaining(CLAIM_CODE),
        });
        expect(harness.completionPayloads).toEqual([{
            jobId: JOB_ID,
            leaseToken: LEASE_TOKEN,
            success: true,
        }]);
        expect(harness.logs.join("\n")).not.toContain(CLAIM_CODE);
    });

    it("reports a MailApp send failure with the same lease token", () => {
        const harness = createAppsScriptHarness({
            nextResponses: [
                { body: { success: true, job: validJob() } },
            ],
            sendError: new Error("provider-specific exception"),
        });

        harness.sandbox.processEmailQueue();

        expect(harness.completionPayloads).toEqual([{
            jobId: JOB_ID,
            leaseToken: LEASE_TOKEN,
            success: false,
            error: "MailApp send failed.",
        }]);
        expect(harness.logs.join("\n")).not.toContain(CLAIM_CODE);
        expect(harness.logs.join("\n")).not.toContain("provider-specific exception");
    });

    it("does not treat a failed completion request as an unsent email", () => {
        const harness = createAppsScriptHarness({
            nextResponses: [
                { body: { success: true, job: validJob() } },
            ],
            completionResponses: [
                { body: { success: false, message: "temporary failure" }, status: 500 },
            ],
        });

        harness.sandbox.processEmailQueue();

        expect(harness.mailCalls).toHaveLength(1);
        expect(harness.completionPayloads).toHaveLength(1);
        expect(harness.completionPayloads[0]).toMatchObject({
            jobId: JOB_ID,
            leaseToken: LEASE_TOKEN,
            success: true,
        });
        expect(harness.logs.join("\n")).toContain("The processing lease will eventually expire.");
        expect(harness.logs.join("\n")).not.toContain(CLAIM_CODE);
    });

    it("requires both success and completed in the completion response", () => {
        const harness = createAppsScriptHarness({
            nextResponses: [
                { body: { success: true, job: validJob() } },
            ],
            completionResponses: [
                { body: { success: true, completed: false } },
            ],
        });

        harness.sandbox.processEmailQueue();

        expect(harness.mailCalls).toHaveLength(1);
        expect(harness.logs.join("\n")).toContain(
            "The processing lease will eventually expire."
        );
    });

    it("rejects an incomplete job without logging its claim code", () => {
        const harness = createAppsScriptHarness({
            nextResponses: [{
                body: {
                    success: true,
                    job: validJob({ leaseToken: "" }),
                },
            }],
        });

        expect(() => harness.sandbox.claimNextEmailJob()).toThrow(
            "Email worker returned an incomplete job."
        );
        expect(harness.logs.join("\n")).not.toContain(CLAIM_CODE);
        expect(harness.mailCalls).toHaveLength(0);
    });

    it("does not send email when claiming fails", () => {
        const harness = createAppsScriptHarness({
            nextResponses: [{
                body: { success: false, message: "unavailable" },
                status: 503,
            }],
        });

        expect(() => harness.sandbox.processEmailQueue()).toThrow(
            "Email worker API failed. HTTP 503"
        );
        expect(harness.mailCalls).toHaveLength(0);
    });

    it("respects the three-job batch limit", () => {
        const harness = createAppsScriptHarness({
            nextResponses: [
                { body: { success: true, job: validJob() } },
                { body: { success: true, job: validJob({ id: "job-2" }) } },
                { body: { success: true, job: validJob({ id: "job-3" }) } },
                { body: { success: true, job: validJob({ id: "job-4" }) } },
            ],
        });

        harness.sandbox.processEmailQueue();

        expect(harness.mailCalls).toHaveLength(3);
        expect(harness.fetch.mock.calls.filter(([url]) => url.endsWith("/email/next")))
            .toHaveLength(3);
    });

    it("uses the lock to prevent overlapping email-worker executions", () => {
        const harness = createAppsScriptHarness({ lockAvailable: false });

        harness.sandbox.processEmailQueue();

        expect(harness.fetch).not.toHaveBeenCalled();
        expect(harness.mailCalls).toHaveLength(0);
        expect(harness.lock.releaseLock).not.toHaveBeenCalled();
    });

    it("installs one every-minute email trigger and removes pre-existing duplicates", () => {
        const harness = createAppsScriptHarness();

        harness.sandbox.setupEmailWorker();
        harness.sandbox.setupEmailWorker();

        expect(harness.createdTriggers).toEqual([{
            handler: "processEmailQueue",
            interval: 1,
        }]);

        const duplicateHarness = createAppsScriptHarness({
            triggerHandlers: [
                "processEmailQueue",
                "processEmailQueue",
                "processPhotoQueue",
            ],
        });

        duplicateHarness.sandbox.setupEmailWorker();
        expect(duplicateHarness.deletedTriggers).toEqual(["processEmailQueue"]);
        expect(duplicateHarness.createdTriggers).toHaveLength(0);
    });

    it("has one email worker trigger setup and no hardcoded personal test address", () => {
        expect(code.match(/function\s+setupEmailWorker\s*\(/g)).toHaveLength(1);
        expect(code.match(/function\s+processEmailQueue\s*\(/g)).toHaveLength(1);
        expect(code).not.toContain("@gmail.com");
        expect(code).not.toContain("TEST-123456");
    });

    it("sends a manual resend using the existing authenticated API contract", () => {
        const harness = createAppsScriptHarness();

        const result = harness.sandbox.resendClaimCode(
            " submission-42 ",
            "student@example.test",
            " Student Name ",
        );

        expect(result).toEqual({
            success: true,
            expiresAt: "2030-01-01T00:00:00.000Z",
        });
        expect(harness.resendPayloads).toEqual([{
            submissionId: "submission-42",
            email: "student@example.test",
        }]);
        expect(harness.mailCalls[0]).toMatchObject({
            to: "student@example.test",
            subject: "Your Course Directory Linking Code",
            body: expect.stringContaining(CLAIM_CODE),
        });
        expect(harness.logs.join("\n")).not.toContain(CLAIM_CODE);
    });

    it("rejects invalid manual resend inputs before making an API request", () => {
        const harness = createAppsScriptHarness();

        expect(() => harness.sandbox.resendClaimCode(
            "",
            "student@example.test",
            "Student Name",
        )).toThrow("A submission ID is required.");
        expect(() => harness.sandbox.resendClaimCode(
            "submission-42",
            "invalid-email",
            "Student Name",
        )).toThrow("A valid email address is required.");
        expect(() => harness.sandbox.resendClaimCode(
            "submission-42",
            "student@example.test",
            " ",
        )).toThrow("A full name is required.");

        expect(harness.fetch).not.toHaveBeenCalled();
    });

    it("does not send when the manual resend API rejects the request", () => {
        const harness = createAppsScriptHarness({
            resendResponses: [{
                body: { success: false, message: "rate limited" },
                status: 429,
            }],
        });

        expect(() => harness.sandbox.resendClaimCode(
            "submission-42",
            "student@example.test",
            "Student Name",
        )).toThrow("Claim-code resend API rejected the request. HTTP 429");
        expect(harness.mailCalls).toHaveLength(0);
        expect(harness.logs.join("\n")).not.toContain(CLAIM_CODE);
    });

    it("does not send or log when the manual resend response has no claim code", () => {
        const harness = createAppsScriptHarness({
            resendResponses: [{
                body: { success: true, expiresAt: "2030-01-01T00:00:00.000Z" },
            }],
        });

        expect(() => harness.sandbox.resendClaimCode(
            "submission-42",
            "student@example.test",
            "Student Name",
        )).toThrow("Claim-code resend API returned no claim code.");
        expect(harness.mailCalls).toHaveLength(0);
        expect(harness.logs.join("\n")).not.toContain(CLAIM_CODE);
    });

    it("does not log claim codes or provider errors when manual email delivery fails", () => {
        const harness = createAppsScriptHarness({
            sendError: new Error(`Mail provider rejected ${CLAIM_CODE}`),
        });

        expect(() => harness.sandbox.resendClaimCode(
            "submission-42",
            "student@example.test",
            "Student Name",
        )).toThrow("The claim code was issued but the email could not be submitted.");
        expect(harness.logs.join("\n")).not.toContain(CLAIM_CODE);
        expect(harness.logs.join("\n")).not.toContain("Mail provider rejected");
    });
});
