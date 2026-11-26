import { unstable_rethrow } from "next/navigation";
import { NextRequest, NextResponse } from "next/server";

import { supabaseAdmin } from "@/lib/supabase/admin";
import { requireLinkedStudent } from "@/lib/telegram/require-linked-student";
import { authErrorResponse } from "@/lib/telegram/auth-response";

export async function GET(request: NextRequest) {
    try {
        // Authenticate the Telegram user.
        const student = await requireLinkedStudent(request);

        // Retrieve the student's identity information.
        const { data: studentData, error: studentError } =
            await supabaseAdmin
                .from("students")
                .select(`
          id,
          full_name,
          matric_number,
          email,
        `)
                .eq("id", student.id)
                .maybeSingle();

        if (studentError) {
            throw new Error("STUDENT_FETCH_FAILED");
        }

        if (!studentData) {
            return NextResponse.json(
                {
                    success: false,
                    error: "STUDENT_NOT_FOUND",
                },
                { status: 404 }
            );
        }

        // Retrieve the student's editable profile information.
        const { data: profileData, error: profileError } =
            await supabaseAdmin
                .from("student_profiles")
                .select("*")
                .eq("student_id", student.id)
                .maybeSingle();

        if (profileError) {
            throw new Error("PROFILE_FETCH_FAILED");
        }

        return NextResponse.json(
            {
                success: true,
                student: studentData,
                profile: profileData,
            },
            {
                status: 200,
                headers: {
                    "Cache-Control": "no-store",
                },
            }
        );
    } catch (error) {
        unstable_rethrow(error);
        return authErrorResponse(error);
    }
}
