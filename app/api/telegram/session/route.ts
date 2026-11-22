
import { NextRequest } from "next/server";

import { validateTelegramInitData } from "@/lib/telegram/validate-init-data";
import {
    isTelegramGroupMember,
    TelegramMembershipError,
} from "@/lib/telegram/check-membership";
import { supabaseAdmin } from "@/lib/supabase/admin";

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null;
}

function sessionResponse(body: object, status = 200) {
    return Response.json(body, {
        status,
        headers: { "Cache-Control": "no-store" },
    });
}

export async function POST(request: NextRequest) {
    try {
        const body: unknown = await request.json();

        if (!isRecord(body) || typeof body.initData !== "string") {
            return sessionResponse(
                { success: false, message: "Missing Telegram data." },
                400
            );
        }

        // 1. Verify Telegram identity.
        const telegramUser = validateTelegramInitData(
            body.initData
        );

        if (!telegramUser) {
            return sessionResponse(
                { success: false, message: "Invalid Telegram session." },
                401
            );
        }

        // 2. Verify course group membership.
        let isMember: boolean;
        try {
            isMember = await isTelegramGroupMember(telegramUser.id);
        } catch (error) {
            if (error instanceof TelegramMembershipError) {
                console.error("Telegram membership check failed:", error.message);
                return sessionResponse(
                    {
                        success: false,
                        message: "Group membership verification is temporarily unavailable.",
                    },
                    503
                );
            }

            throw error;
        }

        if (!isMember) {
            return sessionResponse({
                success: true,
                status: "not_member",
            });
        }

        // 3. Look for an existing Telegram account link.
        const { data: student, error } = await supabaseAdmin
            .from("students")
            .select("id")
            .eq("telegram_user_id", telegramUser.id)
            .maybeSingle();

        if (error) {
            throw error;
        }

        // 4. Decide which screen the frontend should display.
        if (!student) {
            return sessionResponse({
                success: true,
                status: "needs_link",
            });
        }

        return sessionResponse({
            success: true,
            status: "linked",
            studentId: student.id,
        });

    } catch (error) {
        console.error("Telegram session error:", error);

        return sessionResponse(
            {
                success: false,
                message: "Unable to verify your session.",
            },
            500
        );
    }
}
