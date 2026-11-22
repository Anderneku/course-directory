
import "server-only";

import { NextRequest } from "next/server";

import { validateTelegramInitData } from "./validate-init-data";
import {
    isTelegramGroupMember,
    TelegramMembershipError,
} from "./check-membership";
import { supabaseAdmin } from "@/lib/supabase/admin";

export type LinkedStudent = {
    id: string;
};

/**
 * A predictable error type for authentication failures.
 * API routes can use its status and code to produce consistent responses.
 */
export class TelegramAuthError extends Error {
    status: number;
    code: string;

    constructor(code: string, status: number) {
        super(code);

        this.name = "TelegramAuthError";
        this.code = code;
        this.status = status;
    }
}

/**
 * Authenticates a Telegram Mini App request and returns
 * the database ID of the linked student.
 *
 * Authentication steps:
 * 1. Read raw Telegram initData from the request header.
 * 2. Validate Telegram's HMAC signature.
 * 3. Verify that the Telegram user belongs to the course group.
 * 4. Find the student linked to that Telegram account.
 */
export async function requireLinkedStudent(
    request: NextRequest
): Promise<LinkedStudent> {
    // 1. Read raw Telegram initData.
    const initData = request.headers.get("x-telegram-init-data");

    if (!initData) {
        throw new TelegramAuthError("MISSING_TELEGRAM_AUTH", 401);
    }

    // 2. Validate Telegram's signature.
    const telegramUser = validateTelegramInitData(initData);

    if (!telegramUser) {
        throw new TelegramAuthError("INVALID_TELEGRAM_AUTH", 401);
    }

    // 3. Verify course group membership.
    let isMember: boolean;

    try {
        isMember = await isTelegramGroupMember(telegramUser.id);
    } catch (error) {
        if (!(error instanceof TelegramMembershipError)) throw error;

        throw new TelegramAuthError(
            "MEMBERSHIP_CHECK_FAILED",
            503
        );
    }

    if (!isMember) {
        throw new TelegramAuthError("NOT_A_GROUP_MEMBER", 403);
    }

    // 4. Find the student linked to this Telegram account.
    const { data: student, error } = await supabaseAdmin
        .from("students")
        .select("id")
        .eq("telegram_user_id", telegramUser.id)
        .maybeSingle();

    if (error) {
        console.error("Linked student lookup failed:", error);
        throw new TelegramAuthError("STUDENT_LOOKUP_FAILED", 500);
    }

    if (!student) {
        throw new TelegramAuthError("STUDENT_NOT_LINKED", 403);
    }

    // 5. Return the authenticated student's database ID.
    return {
        id: student.id,
    };
}
