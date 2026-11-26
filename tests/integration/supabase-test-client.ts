import { createClient } from "@supabase/supabase-js";

type TestEnvironment = Record<string, string | undefined>;

function getApplicationSupabaseUrls(env: TestEnvironment): string[] {
    const urls = [
        env.SUPABASE_URL,
        env.NEXT_PUBLIC_SUPABASE_URL,
    ].filter((value): value is string => Boolean(value));

    const additionalUrls = env.APP_SUPABASE_URLS_FOR_TEST_GUARD;
    if (additionalUrls) {
        let parsed: unknown;
        try {
            parsed = JSON.parse(additionalUrls);
        } catch {
            throw new Error(
                "Application Supabase URL guard configuration is invalid."
            );
        }

        if (
            !Array.isArray(parsed) ||
            parsed.some((value) => typeof value !== "string")
        ) {
            throw new Error(
                "Application Supabase URL guard configuration is invalid."
            );
        }

        urls.push(...parsed);
    }

    return [...new Set(urls)];
}

function isLocalSupabaseUrl(url: URL): boolean {
    return (
        url.protocol === "http:" &&
        (url.hostname === "127.0.0.1" || url.hostname === "localhost") &&
        url.port === "54321" &&
        (url.pathname === "" || url.pathname === "/") &&
        !url.username &&
        !url.password &&
        !url.search &&
        !url.hash
    );
}

function getRemoteProjectRef(url: URL): string | null {
    if (
        url.protocol !== "https:" ||
        url.port ||
        (url.pathname !== "" && url.pathname !== "/") ||
        url.username ||
        url.password ||
        url.search ||
        url.hash
    ) {
        return null;
    }

    const match = /^([a-z0-9-]+)\.supabase\.co$/i.exec(url.hostname);
    return match?.[1]?.toLowerCase() ?? null;
}

export function readTestDatabaseConfig(env: TestEnvironment = process.env) {
    const url = env.TEST_SUPABASE_URL;
    const serviceRoleKey = env.TEST_SUPABASE_SERVICE_ROLE_KEY;
    const webhookSecret = env.TEST_WEBHOOK_SECRET;

    if (!url || !serviceRoleKey || !webhookSecret) {
        throw new Error(
            "Integration tests require TEST_SUPABASE_URL, " +
            "TEST_SUPABASE_SERVICE_ROLE_KEY, and TEST_WEBHOOK_SECRET."
        );
    }

    if (env.TEST_DATABASE_ISOLATED !== "true") {
        throw new Error(
            "Integration tests require TEST_DATABASE_ISOLATED=true for a dedicated test database."
        );
    }

    let parsedUrl: URL;
    try {
        parsedUrl = new URL(url);
    } catch {
        throw new Error("TEST_SUPABASE_URL must be an absolute URL.");
    }

    if (
        env.SUPABASE_SERVICE_ROLE_KEY &&
        serviceRoleKey === env.SUPABASE_SERVICE_ROLE_KEY
    ) {
        throw new Error(
            "Integration tests refuse to use configured application Supabase credentials."
        );
    }

    const applicationUrls = getApplicationSupabaseUrls(env);
    for (const applicationUrl of applicationUrls) {
        let parsedApplicationUrl: URL;
        try {
            parsedApplicationUrl = new URL(applicationUrl);
        } catch {
            throw new Error(
                "Cannot verify the test database against the configured application Supabase URL."
            );
        }

        if (parsedApplicationUrl.origin === parsedUrl.origin) {
            throw new Error(
                "Integration tests refuse to use the configured application Supabase URL."
            );
        }
    }

    if (isLocalSupabaseUrl(parsedUrl)) {
        return { url, serviceRoleKey, webhookSecret };
    }

    const projectRef = getRemoteProjectRef(parsedUrl);
    const allowedProjectRef = env.TEST_SUPABASE_ALLOWED_PROJECT_REF
        ?.trim()
        .toLowerCase();

    if (!projectRef) {
        throw new Error(
            "Test database must be local Supabase or an allowlisted Supabase project URL."
        );
    }

    if (!allowedProjectRef || projectRef !== allowedProjectRef) {
        throw new Error(
            "Remote integration tests require TEST_SUPABASE_ALLOWED_PROJECT_REF to match the dedicated test project."
        );
    }

    if (
        applicationUrls.some((applicationUrl) => {
            const applicationRef = getRemoteProjectRef(
                new URL(applicationUrl)
            );
            return applicationRef === projectRef;
        })
    ) {
        throw new Error(
            "Integration tests refuse to use the configured application Supabase project."
        );
    }

    return { url, serviceRoleKey, webhookSecret };
}

export function createTestSupabaseClient() {
    const { url, serviceRoleKey } = readTestDatabaseConfig();

    return createClient(url, serviceRoleKey, {
        auth: {
            persistSession: false,
            autoRefreshToken: false,
        },
    });
}
