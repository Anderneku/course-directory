
import "server-only";

import { randomBytes, createHash } from "node:crypto";

/**
 * Generates a cryptographically random claim code.
 *
 * Returns:
 * - code: the original code, for delivery to the student
 * - codeHash: SHA-256 hash, for storage in Supabase
 */
export function generateClaimCode() {
    // 16 random bytes = 128 bits of randomness.
    const rawCode = randomBytes(16).toString("hex").toUpperCase();

    // Format it into groups to make it easier to read.
    const code = rawCode.match(/.{1,4}/g)!.join("-");

    // Hash the unformatted code.
    const codeHash = hashClaimCode(rawCode);

    return {
        code,
        codeHash,
    };
}

/**
 * Normalizes and hashes a claim code.
 *
 * Used when a student submits their code.
 */
export function hashClaimCode(code: string): string {
    const normalizedCode = code
        .replace(/-/g, "")
        .trim()
        .toUpperCase();

    return createHash("sha256")
        .update(normalizedCode, "utf8")
        .digest("hex");
}
