import { timingSafeEqual } from "node:crypto";

export function isValidWebhookSecret(provided: string | null): boolean {
    const expected = process.env.WEBHOOK_SECRET;

    if (!provided || !expected) {
        return false;
    }

    const providedBuffer = Buffer.from(provided, "utf8");
    const expectedBuffer = Buffer.from(expected, "utf8");

    return providedBuffer.length === expectedBuffer.length &&
        timingSafeEqual(providedBuffer, expectedBuffer);
}
