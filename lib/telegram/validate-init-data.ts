
import "server-only";

import {
    createHmac,
    timingSafeEqual,
} from "node:crypto";

export type TelegramUser = {
    id: number;
    first_name: string;
    last_name?: string;
    username?: string;
};

export function validateTelegramInitData(
    initData: string
): TelegramUser | null {
    const botToken = process.env.TELEGRAM_BOT_TOKEN;

    if (!botToken || !initData) {
        return null;
    }

    const params = new URLSearchParams(initData);

    // Telegram's signature.
    const receivedHash = params.get("hash");

    if (!receivedHash || !/^[a-f0-9]{64}$/i.test(receivedHash)) {
        return null;
    }

    // Prevent excessively old initialization data.
    const authDate = Number(params.get("auth_date"));

    if (!Number.isFinite(authDate)) {
        return null;
    }

    const now = Math.floor(Date.now() / 1000);
    const maxAge = 60 * 60; // 1 hour

    if (authDate > now + 30 || now - authDate > maxAge) {
        return null;
    }

    // Exclude the hash and sort the remaining fields.
    const dataCheckString = [...params.entries()]
        .filter(([key]) => key !== "hash")
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([key, value]) => `${key}=${value}`)
        .join("\n");

    // Step 1: Derive the secret key from the bot token.
    const secretKey = createHmac(
        "sha256",
        "WebAppData"
    )
        .update(botToken)
        .digest();

    // Step 2: Calculate the expected Telegram hash.
    const calculatedHash = createHmac(
        "sha256",
        secretKey
    )
        .update(dataCheckString)
        .digest();

    const suppliedHash = Buffer.from(receivedHash, "hex");

    // Compare signatures safely.
    if (
        suppliedHash.length !== calculatedHash.length ||
        !timingSafeEqual(suppliedHash, calculatedHash)
    ) {
        return null;
    }

    // Only now can we trust the user data.
    const userString = params.get("user");

    if (!userString) {
        return null;
    }

    try {
        const user = JSON.parse(userString) as TelegramUser;

        if (
            !Number.isSafeInteger(user.id) ||
            user.id <= 0 ||
            typeof user.first_name !== "string"
        ) {
            return null;
        }

        return user;
    } catch {
        return null;
    }
}
