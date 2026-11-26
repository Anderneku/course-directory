import { describe, expect, it } from "vitest";

import { readTestDatabaseConfig } from "../integration/supabase-test-client";

const LOCAL_TEST_ENV = {
    TEST_SUPABASE_URL: "http://127.0.0.1:54321",
    TEST_SUPABASE_SERVICE_ROLE_KEY: "local-test-service-role-key",
    TEST_WEBHOOK_SECRET: "test-webhook-secret",
    TEST_DATABASE_ISOLATED: "true",
};

const REMOTE_TEST_ENV = {
    ...LOCAL_TEST_ENV,
    TEST_SUPABASE_URL: "https://dedicated-test-ref.supabase.co",
    TEST_SUPABASE_ALLOWED_PROJECT_REF: "dedicated-test-ref",
};

describe("integration database safety", () => {
    it("requires explicit test-only credentials instead of production fallbacks", () => {
        expect(() => readTestDatabaseConfig({
            SUPABASE_URL: "https://production-ref.supabase.co",
            SUPABASE_SERVICE_ROLE_KEY: "production-secret",
        })).toThrow("Integration tests require TEST_SUPABASE_URL");
    });

    it("requires an explicit isolated-database confirmation", () => {
        expect(() => readTestDatabaseConfig({
            ...LOCAL_TEST_ENV,
            TEST_DATABASE_ISOLATED: "false",
        })).toThrow("TEST_DATABASE_ISOLATED=true");
    });

    it("accepts only the dedicated local Supabase endpoint without a remote allowlist", () => {
        expect(readTestDatabaseConfig(LOCAL_TEST_ENV)).toEqual({
            url: LOCAL_TEST_ENV.TEST_SUPABASE_URL,
            serviceRoleKey: LOCAL_TEST_ENV.TEST_SUPABASE_SERVICE_ROLE_KEY,
            webhookSecret: LOCAL_TEST_ENV.TEST_WEBHOOK_SECRET,
        });

        expect(() => readTestDatabaseConfig({
            ...LOCAL_TEST_ENV,
            TEST_SUPABASE_URL: "http://localhost:54322",
        })).toThrow("local Supabase or an allowlisted Supabase project URL");
    });

    it("accepts a remote Supabase target only when its project ref is allowlisted", () => {
        expect(readTestDatabaseConfig(REMOTE_TEST_ENV).url)
            .toBe(REMOTE_TEST_ENV.TEST_SUPABASE_URL);
    });

    it("rejects unapproved remote project URLs", () => {
        expect(() => readTestDatabaseConfig({
            ...REMOTE_TEST_ENV,
            TEST_SUPABASE_ALLOWED_PROJECT_REF: "",
        }))
            .toThrow("TEST_SUPABASE_ALLOWED_PROJECT_REF");
    });

    it("rejects project refs that do not match the allowlisted ref", () => {
        expect(() => readTestDatabaseConfig({
            ...REMOTE_TEST_ENV,
            TEST_SUPABASE_ALLOWED_PROJECT_REF: "another-test-ref",
        })).toThrow("TEST_SUPABASE_ALLOWED_PROJECT_REF");
    });

    it("rejects the configured application project even if it is in TEST variables", () => {
        expect(() => readTestDatabaseConfig({
            ...REMOTE_TEST_ENV,
            TEST_SUPABASE_URL: "https://production-ref.supabase.co",
            TEST_SUPABASE_ALLOWED_PROJECT_REF: "production-ref",
            APP_SUPABASE_URLS_FOR_TEST_GUARD:
                JSON.stringify(["https://production-ref.supabase.co"]),
        })).toThrow("configured application Supabase URL");
    });

    it("rejects application credentials reused as test credentials", () => {
        expect(() => readTestDatabaseConfig({
            ...REMOTE_TEST_ENV,
            SUPABASE_URL: "https://app-ref.supabase.co",
            SUPABASE_SERVICE_ROLE_KEY: REMOTE_TEST_ENV.TEST_SUPABASE_SERVICE_ROLE_KEY,
        })).toThrow("configured application Supabase credentials");
    });

    it("fails closed when the application URL guard is malformed", () => {
        expect(() => readTestDatabaseConfig({
            ...REMOTE_TEST_ENV,
            APP_SUPABASE_URLS_FOR_TEST_GUARD: "{",
        })).toThrow("Application Supabase URL guard configuration is invalid");
    });
});
