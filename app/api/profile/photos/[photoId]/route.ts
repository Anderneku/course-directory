
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { supabaseAdmin } from "@/lib/supabase/admin";
import { getAuthenticatedStudent } from "@/lib/telegram/get-authenticated-student";
import { writeAuditLog } from "@/lib/audit-log";

type RouteContext = {
    params: Promise<{
        photoId: string;
    }>;
};

export async function DELETE(
    request: NextRequest,
    context: RouteContext
) {
    try {
        // 1. Authenticate the Telegram user.
        const auth = await getAuthenticatedStudent(request);

        if (!auth.success) {
            return auth.response;
        }

        const studentId = auth.student.studentId;

        // 2. Validate the photo ID.
        const { photoId } = await context.params;
        const validation = z.string().uuid().safeParse(photoId);

        if (!validation.success) {
            return NextResponse.json(
                { success: false, message: "Invalid photo ID." },
                { status: 400 }
            );
        }

        // 3. Delete the photo metadata transactionally.
        // The RPC only permits deletion of additional photos belonging
        // to the authenticated student.
        const { data, error } = await supabaseAdmin.rpc(
            "delete_student_additional_photo",
            {
                p_student_id: studentId,
                p_photo_id: photoId,
            }
        );

        if (error || !data?.success) {
            console.error("Additional photo deletion failed:", error);

            return NextResponse.json(
                {
                    success: false,
                    message: "The photo could not be found or deleted.",
                },
                { status: 404 }
            );
        }

        // 4. Remove the Storage object after the database succeeds.
        const storagePath = data.storagePath;

        if (typeof storagePath === "string") {
            const { error: storageError } = await supabaseAdmin.storage
                .from("student-photos")
                .remove([storagePath]);

            if (storageError) {
                // The metadata is already deleted, so this is an orphaned
                // Storage object rather than a broken profile reference.
                console.error("Failed to remove deleted photo from Storage:", {
                    storagePath,
                    error: storageError,
                });
            }
        }

        await writeAuditLog({
            action: "photo.additional_deleted",
            actorType: "student",
            actorId: studentId,
            studentId,
            newData: { photoId, photoType: "additional", deleted: true },
        });

        return NextResponse.json(
            {
                success: true,
                message: "Additional photo deleted successfully.",
            },
            {
                status: 200,
                headers: {
                    "Cache-Control": "no-store",
                },
            }
        );
    } catch (error) {
        console.error("Profile photo deletion error:", error);

        return NextResponse.json(
            {
                success: false,
                message: "An unexpected error occurred while deleting the photo.",
            },
            { status: 500 }
        );
    }
}
