import { unstable_rethrow } from "next/navigation";
import { NextResponse } from "next/server";
import { authErrorResponse } from "@/lib/telegram/auth-response";
import { getStudentDirectory } from "@/lib/data/students";

export async function GET() {
    try {
        const students = await getStudentDirectory();

        return NextResponse.json(
            {
                success: true,
                students,
            },
            {
                headers: {
                    "Cache-Control": "no-store",
                },
            },
        );
    } catch (error) {
        unstable_rethrow(error);
        return authErrorResponse(error);
    }
}
