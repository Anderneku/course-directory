import { supabaseAdmin } from "@/lib/supabase/admin";
import { createHash } from "crypto";

const normalizedCode = claimCode
    .replace(/-/g, "")
    .trim()
    .toUpperCase();

const codeHash = createHash("sha256")
    .update(normalizedCode)
    .digest("hex");

const { data, error } = await supabaseAdmin.rpc(
    "redeem_claim_code",
    {
        p_code_hash: codeHash,
        p_telegram_user_id: telegramUser.id,
        p_telegram_username: telegramUser.username ?? null,
    }
);

if (error) {
    return Response.json(
        { success: false, message: "Invalid or expired linking code." },
        { status: 400 }
    );
}

return Response.json({
    success: true,
    studentId: data.studentId,
});