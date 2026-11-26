import { unstable_rethrow } from "next/navigation";
import { NextRequest, NextResponse } from "next/server";
import { requireLinkedStudent } from "@/lib/telegram/require-linked-student";
import { authErrorResponse } from "@/lib/telegram/auth-response";
import { getStudentDirectory } from "@/lib/data/students";

export async function GET(request: NextRequest) {
    try {
        // Verify Telegram authentication, group membership,
        // and that the Telegram account is linked to a student.
        await requireLinkedStudent(request);

        // Fetch and transform student records into DirectoryStudent[].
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
