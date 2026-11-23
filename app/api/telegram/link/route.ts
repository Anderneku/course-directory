
import { NextRequest } from "next/server";

import { validateTelegramInitData } from "@/lib/telegram/validate-init-data";
import {
    isTelegramGroupMember,
    TelegramMembershipError,
} from "@/lib/telegram/check-membership";
import { hashClaimCode } from "@/lib/claims/claim-code";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { writeAuditLog } from "@/lib/audit-log";

export async function POST(request: NextRequest) {
    try {
        const body: unknown = await request.json();

        if (!body || typeof body !== "object" || Array.isArray(body)) {
            return Response.json(
                { success: false, message: "Invalid request." },
                { status: 400 }
            );
        }

        const initData = "initData" in body ? body.initData : undefined;
        const claimCode = "claimCode" in body ? body.claimCode : undefined;

        if (
            typeof initData !== "string" ||
            typeof claimCode !== "string"
        ) {
            return Response.json(
                { success: false, message: "Invalid request." },
                { status: 400 }
            );
        }

        // 1. Verify Telegram's signed initialization data.
        const telegramUser = validateTelegramInitData(initData);

        if (!telegramUser) {
            return Response.json(
                { success: false, message: "Telegram authentication failed. Reopen the Mini App and try again." },
                { status: 401 }
            );
        }

        // 2. Check course group membership.
        const isMember = await isTelegramGroupMember(
            telegramUser.id
        );

        if (!isMember) {
            return Response.json(
                {
                    success: false,
                    message: "You must belong to the course Telegram group to use this directory.",
                },
                { status: 403 }
            );
        }

        // 3. Normalize and validate the claim code.
        const normalizedCode = claimCode
            .replace(/-/g, "")
            .trim()
            .toUpperCase();

        if (!/^[A-F0-9]{32}$/.test(normalizedCode)) {
            return Response.json(
                {
                    success: false,
                    message: "Invalid or expired linking code.",
                },
                { status: 400 }
            );
        }

        // 4. Hash the submitted code.
        const codeHash = hashClaimCode(normalizedCode);

        // 5. Redeem the code in Supabase.
        const { data, error } = await supabaseAdmin.rpc(
            "redeem_claim_code",
            {
                p_code_hash: codeHash,
                p_telegram_user_id: telegramUser.id,
            }
        );

        if (error || !data?.success) {
            await writeAuditLog({
                action: "account.linking_failed",
                actorType: "student",
                actorId: telegramUser.id,
                newData: { reason: error ? "database_error" : "invalid_or_used_code" },
            });
            return Response.json(
                {
                    success: false,
                    message: "Invalid, expired, or already used linking code.",
                },
                { status: 400 }
            );
        }

        // 6. Linking succeeded.
        await writeAuditLog({
            action: "account.claim_code_redeemed",
            actorType: "student",
            actorId: telegramUser.id,
            studentId: typeof data.studentId === "string" ? data.studentId : null,
            newData: { telegramUserId: telegramUser.id },
        });
        return Response.json({
            success: true,
            message: "Your Telegram account has been linked successfully.",
        });

    } catch (error) {
        console.error("Telegram linking error:", error);

        if (error instanceof TelegramMembershipError) {
            return Response.json(
                {
                    success: false,
                    message: "Group membership verification is temporarily unavailable.",
                },
                { status: 503 }
            );
        }

        return Response.json(
            {
                success: false,
                message: "Something went wrong. Please try again later.",
            },
            { status: 500 }
        );
    }
}
