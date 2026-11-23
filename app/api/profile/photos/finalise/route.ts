
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { supabaseAdmin } from "@/lib/supabase/admin";
import { getAuthenticatedStudent } from "@/lib/telegram/get-authenticated-student";
import { writeAuditLog } from "@/lib/audit-log";

const BUCKET = "student-photos";
const MAX_FILE_SIZE = 10 * 1024 * 1024;

const mimeExtensions = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
} as const;

const requestSchema = z.object({
    photoType: z.enum(["profile", "additional"]),
    storagePath: z.string().min(1).max(500),
    mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]),
    fileSize: z.number().int().min(1).max(MAX_FILE_SIZE),
}).strict();

function getActualMimeType(bytes: Buffer): string | null {
    // JPEG
    if (
        bytes.length >= 3 &&
        bytes[0] === 0xff &&
        bytes[1] === 0xd8 &&
        bytes[2] === 0xff
    ) {
        return "image/jpeg";
    }

    // PNG
    if (
        bytes.length >= 8 &&
        bytes.subarray(0, 8).equals(
            Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
        )
    ) {
        return "image/png";
    }

    // WebP: RIFF....WEBP
    if (
        bytes.length >= 12 &&
        bytes.toString("ascii", 0, 4) === "RIFF" &&
        bytes.toString("ascii", 8, 12) === "WEBP"
    ) {
        return "image/webp";
    }

    return null;
}

async function removeUploadedObject(storagePath: string) {
    const { error } = await supabaseAdmin.storage
        .from(BUCKET)
        .remove([storagePath]);

    if (error) {
        console.error("Failed to clean up uploaded photo:", {
            storagePath,
            error,
        });
    }
}

export async function POST(request: NextRequest) {
    let uploadedPath: string | null = null;

    try {
        // 1. Authenticate the Telegram user.
        const auth = await getAuthenticatedStudent(request);

        if (!auth.success) {
            return auth.response;
        }

        const studentId = auth.student.studentId;

        // 2. Parse and validate the request.
        let body: unknown;

        try {
            body = await request.json();
        } catch {
            return NextResponse.json(
                { success: false, message: "Invalid JSON request body." },
                { status: 400 }
            );
        }

        const validation = requestSchema.safeParse(body);

        if (!validation.success) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Invalid photo finalization request.",
                    errors: validation.error.flatten(),
                },
                { status: 400 }
            );
        }

        const { photoType, storagePath, mimeType, fileSize } = validation.data;

        // 3. Validate that the path belongs to this authenticated student.
        const extension = mimeExtensions[mimeType];

        const expectedPath = new RegExp(
            `^${studentId}/${photoType}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.${extension}$`
        );

        if (!expectedPath.test(storagePath)) {
            await writeAuditLog({
                action: "photo.upload_failed",
                actorType: "student",
                actorId: studentId,
                studentId,
                newData: { photoType, reason: "invalid_storage_path" },
            });
            return NextResponse.json(
                { success: false, message: "Invalid photo storage path." },
                { status: 400 }
            );
        }

        uploadedPath = storagePath;

        // 4. Download the uploaded object from private Storage.
        const { data: file, error: downloadError } =
            await supabaseAdmin.storage
                .from(BUCKET)
                .download(storagePath);

        if (downloadError || !file) {
            await writeAuditLog({
                action: "photo.upload_failed",
                actorType: "student",
                actorId: studentId,
                studentId,
                newData: { photoType, reason: "uploaded_object_not_found" },
            });
            return NextResponse.json(
                { success: false, message: "Uploaded photo could not be found." },
                { status: 400 }
            );
        }

        // 5. Verify the actual file size.
        if (file.size !== fileSize || file.size > MAX_FILE_SIZE || file.size < 1) {
            await removeUploadedObject(storagePath);
            uploadedPath = null;
            await writeAuditLog({
                action: "photo.upload_failed",
                actorType: "student",
                actorId: studentId,
                studentId,
                newData: { photoType, reason: "invalid_file_size" },
            });

            return NextResponse.json(
                { success: false, message: "The uploaded photo has an invalid file size." },
                { status: 400 }
            );
        }

        // 6. Verify the actual file signature.
        const bytes = Buffer.from(await file.arrayBuffer());
        const actualMimeType = getActualMimeType(bytes);

        if (actualMimeType !== mimeType) {
            await removeUploadedObject(storagePath);
            uploadedPath = null;
            await writeAuditLog({
                action: "photo.upload_failed",
                actorType: "student",
                actorId: studentId,
                studentId,
                newData: { photoType, reason: "invalid_mime_type" },
            });

            return NextResponse.json(
                { success: false, message: "The uploaded file does not match its declared image type." },
                { status: 400 }
            );
        }

        // 7. Finalize the photo in the database.
        if (photoType === "profile") {
            const { data, error } = await supabaseAdmin.rpc(
                "replace_student_profile_photo",
                {
                    p_student_id: studentId,
                    p_storage_path: storagePath,
                }
            );

            if (error || !data?.success) {
                console.error("Profile photo replacement failed:", error);
                await writeAuditLog({
                    action: "photo.upload_failed",
                    actorType: "student",
                    actorId: studentId,
                    studentId,
                    newData: { photoType: "profile", reason: "finalization_failed" },
                });

                await removeUploadedObject(storagePath);
                uploadedPath = null;

                return NextResponse.json(
                    { success: false, message: "Unable to update your profile photo." },
                    { status: 409 }
                );
            }

            // The database now points to the new photo.
            uploadedPath = null;

            // Delete the old Storage object only after the database succeeds.
            const oldStoragePath = data.oldStoragePath;

            if (typeof oldStoragePath === "string") {
                await removeUploadedObject(oldStoragePath);
            }
            await writeAuditLog({
                action: "photo.profile_replaced",
                actorType: "student",
                actorId: studentId,
                studentId,
                newData: { photoType: "profile", replaced: true },
            });
        } else {
            const { data, error } = await supabaseAdmin.rpc(
                "add_student_additional_photo",
                {
                    p_student_id: studentId,
                    p_storage_path: storagePath,
                }
            );

            if (error || !data?.success) {
                console.error("Additional photo finalization failed:", error);
                await writeAuditLog({
                    action: "photo.upload_failed",
                    actorType: "student",
                    actorId: studentId,
                    studentId,
                    newData: {
                        photoType: "additional",
                        reason: error?.message?.includes("Maximum of five") ? "photo_limit" : "finalization_failed",
                    },
                });

                await removeUploadedObject(storagePath);
                uploadedPath = null;

                return NextResponse.json(
                    {
                        success: false,
                        message: error?.message?.includes("Maximum of five")
                            ? "You can upload a maximum of five additional photos."
                            : "Unable to add your photo.",
                    },
                    { status: 409 }
                );
            }

            uploadedPath = null;
            await writeAuditLog({
                action: "photo.additional_uploaded",
                actorType: "student",
                actorId: studentId,
                studentId,
                newData: { photoType: "additional", uploaded: true },
            });
        }

        return NextResponse.json(
            {
                success: true,
                message: photoType === "profile"
                    ? "Profile photo updated successfully."
                    : "Additional photo added successfully.",
            },
            {
                status: 200,
                headers: {
                    "Cache-Control": "no-store",
                },
            }
        );
    } catch (error) {
        console.error("Profile photo finalization error:", error);

        // Clean up an uploaded object if finalization did not complete.
        if (uploadedPath) {
            await removeUploadedObject(uploadedPath);
        }

        return NextResponse.json(
            {
                success: false,
                message: "An unexpected error occurred while saving your photo.",
            },
            { status: 500 }
        );
    }
}
