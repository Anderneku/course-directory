
import "server-only";

import { NextResponse } from "next/server";

import { validateTelegramInitData } from "@/lib/telegram/validate-init-data";
import { supabaseAdmin } from "@/lib/supabase/admin";

type AuthenticatedStudent = {
    studentId: string;
    telegramUserId: number;
};

type AuthenticationResult =
    | {
        success: true;
        student: AuthenticatedStudent;
    }
    | {
        success: false;
        response: NextResponse;
    };

export async function getAuthenticatedStudent(
    request: Request
): Promise<AuthenticationResult> {
    const initData = request.headers.get("x-telegram-init-data");

    if (!initData) {
        return {
            success: false,
            response: NextResponse.json(
                { success: false, message: "Authentication required." },
                { status: 401 }
            ),
        };
    }

    const telegramUser = validateTelegramInitData(initData);

    if (!telegramUser) {
        return {
            success: false,
            response: NextResponse.json(
                { success: false, message: "Your Telegram session is invalid or expired. Reopen the Mini App." },
                { status: 401 }
            ),
        };
    }

    const { data: student, error } = await supabaseAdmin
        .from("students")
        .select("id")
        .eq("telegram_user_id", telegramUser.id)
        .maybeSingle();

    if (error) {
        console.error("Authenticated student lookup failed:", error.message);

        return {
            success: false,
            response: NextResponse.json(
                { success: false, message: "Unable to verify your student account." },
                { status: 500 }
            ),
        };
    }

    if (!student) {
        return {
            success: false,
            response: NextResponse.json(
                { success: false, message: "Your Telegram account is not linked to a student profile." },
                { status: 403 }
            ),
        };
    }

    return {
        success: true,
        student: {
            studentId: student.id,
            telegramUserId: telegramUser.id,
        },
    };
}
