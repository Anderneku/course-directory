
import { NextResponse } from "next/server";
import { TelegramAuthError } from "./require-linked-student";

export function authErrorResponse(error: unknown) {
    if (error instanceof TelegramAuthError) {
        return NextResponse.json(
            {
                success: false,
                error: error.code,
            },
            {
                status: error.status,
                headers: {
                    "Cache-Control": "no-store",
                },
            }
        );
    }

    console.error("API error:", error);

    return NextResponse.json(
        {
            success: false,
            error: "INTERNAL_SERVER_ERROR",
        },
        {
            status: 500,
            headers: {
                "Cache-Control": "no-store",
            },
        }
    );
}
