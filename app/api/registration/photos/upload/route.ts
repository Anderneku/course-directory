import { createHash, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import { z } from "zod";

import { writeAuditLog } from "@/lib/audit-log";
import { supabaseAdmin } from "@/lib/supabase/admin";
import {
    detectRegistrationPhotoMimeType,
    MAX_REGISTRATION_PHOTO_SIZE,
    optimizeRegistrationPhoto,
    RegistrationPhotoValidationError,
} from "@/lib/registration-photo-optimization";

const BUCKET = "student-photos";

const requestSchema = z.object({
    submissionId: z.string().trim().min(1).max(200),
    photoType: z.enum(["profile", "additional"]),
    sortOrder: z.number().int().min(0).max(5),
});

function isValidWebhookSecret(provided: string | null): boolean {
    const expected = process.env.WEBHOOK_SECRET;
    if (!provided || !expected) return false;

    const providedBuffer = Buffer.from(provided);
    const expectedBuffer = Buffer.from(expected);
    return providedBuffer.length === expectedBuffer.length &&
        timingSafeEqual(providedBuffer, expectedBuffer);
}

function deterministicPhotoUuid(
    submissionId: string,
    photoType: "profile" | "additional",
    sortOrder: number
): string {
    const hex = createHash("sha256")
        .update(`registration-photo\0${submissionId}\0${photoType}\0${sortOrder}`)
        .digest("hex")
        .slice(0, 32)
        .split("");

    hex[12] = "5";
    hex[16] = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);

    const value = hex.join("");
    return `${value.slice(0, 8)}-${value.slice(8, 12)}-${value.slice(12, 16)}-${value.slice(16, 20)}-${value.slice(20)}`;
}

function jsonResponse(body: object, status = 200) {
    return NextResponse.json(body, {
        status,
        headers: { "Cache-Control": "no-store" },
    });
}

async function writeAuditLogSafely(input: Parameters<typeof writeAuditLog>[0]) {
    try {
        await writeAuditLog(input);
    } catch (error) {
        console.error("Registration photo audit logging failed:", {
            action: input.action,
            error: error instanceof Error ? error.name : "UnknownError",
        });
    }
}

export async function POST(request: NextRequest) {
    if (!isValidWebhookSecret(request.headers.get("x-webhook-secret"))) {
        return jsonResponse({ success: false, message: "Unauthorized." }, 401);
    }

    let formData: FormData;
    try {
        formData = await request.formData();
    } catch {
        return jsonResponse({ success: false, message: "Invalid multipart form data." }, 400);
    }

    const file = formData.get("file");
    const rawSortOrder = formData.get("sortOrder");
    const parsed = requestSchema.safeParse({
        submissionId: formData.get("submissionId"),
        photoType: formData.get("photoType"),
        sortOrder:
            typeof rawSortOrder === "string" && /^\d+$/.test(rawSortOrder)
                ? Number(rawSortOrder)
                : Number.NaN,
    });

    if (!parsed.success || !(file instanceof File)) {
        return jsonResponse(
            { success: false, message: "Invalid photo upload request." },
            400
        );
    }

    const { submissionId, photoType, sortOrder } = parsed.data;
    if (
        (photoType === "profile" && sortOrder !== 0) ||
        (photoType === "additional" && (sortOrder < 1 || sortOrder > 5))
    ) {
        return jsonResponse(
            { success: false, message: "Invalid photo sort order." },
            400
        );
    }

    if (file.size < 1 || file.size > MAX_REGISTRATION_PHOTO_SIZE) {
        return jsonResponse(
            { success: false, message: "The image must be between 1 byte and 10 MiB." },
            400
        );
    }

    const { data: registration, error: registrationError } = await supabaseAdmin
        .from("registration_submissions")
        .select("student_id, processing_status")
        .eq("submission_id", submissionId)
        .maybeSingle();

    if (registrationError) {
        console.error("Registration photo submission lookup failed:", {
            code: registrationError.code,
            message: registrationError.message,
        });
        return jsonResponse({ success: false, message: "Unable to verify registration." }, 500);
    }

    if (
        !registration ||
        registration.processing_status !== "processed" ||
        !registration.student_id
    ) {
        return jsonResponse({ success: false, message: "Processed registration not found." }, 404);
    }

    const studentId = registration.student_id;
    const filename = `${deterministicPhotoUuid(
        submissionId,
        photoType,
        sortOrder
    )}.jpg`;
    const storagePath = `${studentId}/${photoType}/${filename}`;

    const { data: existingPhotos, error: existingPhotosError } = await supabaseAdmin
        .from("student_photos")
        .select("photo_type, sort_order, storage_path")
        .eq("student_id", studentId);

    if (existingPhotosError) {
        console.error("Existing registration photo lookup failed:", {
            code: existingPhotosError.code,
            message: existingPhotosError.message,
        });
        return jsonResponse({ success: false, message: "Unable to check existing photos." }, 500);
    }

    const currentPhotos = existingPhotos ?? [];
    if (currentPhotos.length > 0) {
        for (const photo of currentPhotos) {
            if (
                (photo.photo_type !== "profile" && photo.photo_type !== "additional") ||
                typeof photo.sort_order !== "number" ||
                !Number.isInteger(photo.sort_order) ||
                (photo.photo_type === "profile" && photo.sort_order !== 0) ||
                (photo.photo_type === "additional" &&
                    (photo.sort_order < 1 || photo.sort_order > 5))
            ) {
                return jsonResponse({
                    success: false,
                    message: "Existing photo records do not match the submission.",
                }, 409);
            }

            const expectedExistingPath = `${studentId}/${photo.photo_type}/${deterministicPhotoUuid(
                submissionId,
                photo.photo_type,
                photo.sort_order
            )}.jpg`;

            if (photo.storage_path !== expectedExistingPath) {
                return jsonResponse({
                    success: false,
                    message: "Existing photo records do not match the submission.",
                }, 409);
            }
        }

        const finalizedPhoto = currentPhotos.find(
            (photo) => photo.photo_type === photoType && photo.sort_order === sortOrder
        );
        if (!finalizedPhoto) {
            return jsonResponse({
                success: false,
                message: "The existing finalized photo set does not match the submission.",
            }, 409);
        }

        if (finalizedPhoto.storage_path !== storagePath) {
            return jsonResponse({
                success: false,
                message: "The existing finalized photo set does not match the submission.",
            }, 409);
        }

        const { data: storedFile, error: storedFileError } = await supabaseAdmin.storage
            .from(BUCKET)
            .download(storagePath);
        if (storedFileError || !storedFile) {
            console.error("Finalized registration photo could not be retrieved:", {
                code: storedFileError?.name,
                message: storedFileError?.message,
            });
            return jsonResponse({ success: false, message: "Unable to verify the finalized photo." }, 500);
        }

        const storedBytes = Buffer.from(await storedFile.arrayBuffer());
        const storedMimeType = detectRegistrationPhotoMimeType(storedBytes);
        if (
            storedMimeType !== "image/jpeg" ||
            storedBytes.length === 0 ||
            storedBytes.length > MAX_REGISTRATION_PHOTO_SIZE
        ) {
            return jsonResponse({ success: false, message: "The finalized photo is invalid." }, 409);
        }

        try {
            await sharp(storedBytes, {
                failOn: "warning",
                limitInputPixels: 40_000_000,
            }).stats();
        } catch {
            return jsonResponse({ success: false, message: "The finalized photo is invalid." }, 409);
        }

        return jsonResponse({
            success: true,
            alreadyFinalized: true,
            storagePath,
            photoType,
            mimeType: "image/jpeg",
            fileSize: storedBytes.length,
            sortOrder,
        });
    }

    const originalBytes = Buffer.from(await file.arrayBuffer());
    let optimizedBytes: Buffer;
    try {
        optimizedBytes = await optimizeRegistrationPhoto(
            originalBytes,
            photoType,
            file.type || undefined
        );
    } catch (error) {
        const reason = error instanceof RegistrationPhotoValidationError
            ? error.reason
            : "optimization_failed";
        await writeAuditLogSafely({
            action: "photo.upload_failed",
            actorType: "system",
            actorId: "google-apps-script",
            studentId,
            submissionId,
            newData: { photoType, sortOrder, reason },
        });
        return jsonResponse({
            success: false,
            message: error instanceof RegistrationPhotoValidationError
                ? error.message
                : "The image could not be optimized.",
        }, 400);
    }

    const { error: uploadError } = await supabaseAdmin.storage
        .from(BUCKET)
        .upload(storagePath, optimizedBytes, {
            contentType: "image/jpeg",
            cacheControl: "3600",
            upsert: true,
        });

    if (uploadError) {
        console.error("Optimized registration photo upload failed:", {
            code: uploadError.name,
            message: uploadError.message,
        });
        await writeAuditLogSafely({
            action: "photo.upload_failed",
            actorType: "system",
            actorId: "google-apps-script",
            studentId,
            submissionId,
            newData: { photoType, sortOrder, reason: "storage_upload_failed" },
        });
        return jsonResponse({ success: false, message: "Unable to store the optimized photo." }, 500);
    }

    return jsonResponse({
        success: true,
        alreadyFinalized: false,
        storagePath,
        photoType,
        mimeType: "image/jpeg",
        fileSize: optimizedBytes.length,
        sortOrder,
        originalSize: originalBytes.length,
        optimizedSize: optimizedBytes.length,
        compressionRatio: Number(
            (optimizedBytes.length / originalBytes.length).toFixed(3)
        ),
    });
}
