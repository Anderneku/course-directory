
import "server-only";

export class TelegramMembershipError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "TelegramMembershipError";
    }
}

export async function isTelegramGroupMember(
    telegramUserId: number
): Promise<boolean> {
    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    const groupId = process.env.TELEGRAM_GROUP_ID;

    if (!botToken || !groupId) {
        throw new TelegramMembershipError("Telegram configuration is missing.");
    }

    try {
        const response = await fetch(
            `https://api.telegram.org/bot${botToken}/getChatMember`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    chat_id: groupId,
                    user_id: telegramUserId,
                }),
                cache: "no-store",
                signal: AbortSignal.timeout(10_000),
            },
        );

        if (!response.ok) {
            throw new TelegramMembershipError("Telegram membership request failed.");
        }

        const result: unknown = await response.json();

        if (
            !result ||
            typeof result !== "object" ||
            !("ok" in result) ||
            result.ok !== true ||
            !("result" in result) ||
            !result.result ||
            typeof result.result !== "object" ||
            !("status" in result.result) ||
            typeof result.result.status !== "string"
        ) {
            throw new TelegramMembershipError(
                "Telegram could not verify group membership.",
            );
        }

        const member = result.result;

        if (
            member.status === "creator" ||
            member.status === "administrator" ||
            member.status === "member"
        ) {
            return true;
        }

        if (member.status === "restricted") {
            if (
                !("is_member" in member) ||
                typeof member.is_member !== "boolean"
            ) {
                throw new TelegramMembershipError(
                    "Telegram returned an invalid restricted membership response.",
                );
            }

            return member.is_member;
        }

        if (member.status === "left" || member.status === "kicked") {
            return false;
        }

        throw new TelegramMembershipError(
            "Telegram returned an unknown membership status.",
        );
    } catch (error) {
        if (error instanceof TelegramMembershipError) throw error;

        throw new TelegramMembershipError(
            "Telegram membership verification is temporarily unavailable.",
        );
    }
}
