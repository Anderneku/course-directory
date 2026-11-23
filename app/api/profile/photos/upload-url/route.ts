
import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { z } from "zod";

import { supabaseAdmin } from "@/lib/supabase/admin";
import { getAuthenticatedStudent } from "@/lib/telegram/get-authenticated-student";

const BUCKET = "student-photos";
const MAX_ADDITIONAL_PHOTOS = 5;

const mimeExtensions = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
} as const;

const requestSchema = z.object({
    photoType: z.enum(["profile", "additional"]),
    mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]),
}).strict();

export async function POST(request: NextRequest) {
    try {
        // 1. Authenticate the Telegram user.
        const auth = await getAuthenticatedStudent(request);

        if (!auth.success) {
            return auth.response;
        }

        const studentId = auth.student.studentId;

        // 2. Validate the request body.
        const body: unknown = await request.json();
        const validation = requestSchema.safeParse(body);

        if (!validation.success) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Invalid photo upload request.",
                    errors: validation.error.flatten(),
                },
                { status: 400 }
            );
        }

        const { photoType, mimeType } = validation.data;

        // 3. Check the additional-photo limit before issuing an upload URL.
        // This is an early check for user experience. The finalization RPC
        // will enforce the limit again to handle concurrent uploads.
        if (photoType === "additional") {
            const { count, error } = await supabaseAdmin
                .from("student_photos")
                .select("id", { count: "exact", head: true })
                .eq("student_id", studentId)
                .eq("photo_type", "additional");

            if (error) {
                console.error("Failed to check additional photo count:", error);

                return NextResponse.json(
                    {
                        success: false,
                        message: "Unable to verify your available photo slots.",
                    },
                    { status: 500 }
                );
            }

            if ((count ?? 0) >= MAX_ADDITIONAL_PHOTOS) {
                return NextResponse.json(
                    {
                        success: false,
                        message: "You can upload a maximum of five additional photos.",
                    },
                    { status: 409 }
                );
            }
        }

        // 4. Generate a unique storage path.
        const extension = mimeExtensions[mimeType];
        const filename = `${randomUUID()}.${extension}`;
        const storagePath = `${studentId}/${photoType}/${filename}`;

        // 5. Create a signed upload URL.
        const { data, error } = await supabaseAdmin.storage
            .from(BUCKET)
            .createSignedUploadUrl(storagePath);

        if (error || !data) {
            console.error("Failed to create signed upload URL:", error);

            return NextResponse.json(
                {
                    success: false,
                    message: "Unable to prepare your photo upload.",
                },
                { status: 500 }
            );
        }

        // 6. Return the signed URL and path.
        return NextResponse.json(
            {
                success: true,
                signedUrl: data.signedUrl,
                token: data.token,
                storagePath: data.path,
                photoType,
                mimeType,
            },
            {
                status: 200,
                headers: {
                    "Cache-Control": "no-store",
                },
            }
        );
    } catch (error) {
        console.error("Profile photo upload URL error:", error);

        return NextResponse.json(
            {
                success: false,
                message: "An unexpected error occurred while preparing the upload.",
            },
            { status: 500 }
        );
    }
}
