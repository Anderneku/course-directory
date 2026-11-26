import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";
import { loadEnv } from "vite";

const projectRoot = fileURLToPath(new URL(".", import.meta.url));
const testEnv = loadEnv("test", projectRoot, "TEST_");
const loadedEnv = loadEnv("test", projectRoot, "");

for (const [key, value] of Object.entries(testEnv)) {
    if (process.env[key] === undefined) {
        process.env[key] = value;
    }
}

const applicationSupabaseUrls = [
    process.env.SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    loadedEnv.SUPABASE_URL,
    loadedEnv.NEXT_PUBLIC_SUPABASE_URL,
].filter((value): value is string => Boolean(value));

if (applicationSupabaseUrls.length > 0) {
    process.env.APP_SUPABASE_URLS_FOR_TEST_GUARD = JSON.stringify(
        [...new Set(applicationSupabaseUrls)]
    );
}

export default defineConfig({
    resolve: {
        alias: {
            "@": resolve(projectRoot),
        },
    },
    test: {
        environment: "node",
        setupFiles: ["tests/setup.ts"],
        include: ["tests/**/*.test.ts"],
    },
});
