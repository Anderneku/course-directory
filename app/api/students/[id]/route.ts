
import { NextRequest, NextResponse } from "next/server";
import { requireLinkedStudent } from "@/lib/telegram/require-linked-student";
import { authErrorResponse } from "@/lib/telegram/auth-response";
import { getStudentById } from "@/lib/data/students";

type RouteContext = {
    params: Promise<{
        id: string;
    }>;
};

export async function GET(
    request: NextRequest,
    context: RouteContext,
) {
    try {
        await requireLinkedStudent(request);

        const { id } = await context.params;

        const student = await getStudentById(id);

        if (!student) {
            return NextResponse.json(
                {
                    success: false,
                    error: "STUDENT_NOT_FOUND",
                },
                {
                    status: 404,
                    headers: {
                        "Cache-Control": "no-store",
                    },
                },
            );
        }

        return NextResponse.json(
            {
                success: true,
                student,
            },
            {
                headers: {
                    "Cache-Control": "no-store",
                },
            },
        );
    } catch (error) {
        return authErrorResponse(error);
    }
}
