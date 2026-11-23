
import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual, randomUUID } from "node:crypto";
import { z } from "zod";

import { supabaseAdmin } from "@/lib/supabase/admin";

const BUCKET = "student-photos";
const MAX_ADDITIONAL_PHOTOS = 5;

const allowedMimeTypes = [
    "image/jpeg",
    "image/png",
    "image/webp",
] as const;

const photoSchema = z.object({
    mimeType: z.enum(allowedMimeTypes),
});

const requestSchema = z.object({
    submissionId: z.string().trim().min(1).max(200),
    profilePhoto: photoSchema,
    additionalPhotos: z
        .array(photoSchema)
        .max(MAX_ADDITIONAL_PHOTOS)
        .default([]),
});

function isValidWebhookSecret(provided: string | null): boolean {
    const expected = process.env.WEBHOOK_SECRET;

    if (!provided || !expected) return false;

    const providedBuffer = Buffer.from(provided);
    const expectedBuffer = Buffer.from(expected);

    if (providedBuffer.length !== expectedBuffer.length) {
        return false;
    }

    return timingSafeEqual(providedBuffer, expectedBuffer);
}

function extensionForMimeType(mimeType: string): string {
    switch (mimeType) {
        case "image/jpeg":
            return "jpg";
        case "image/png":
            return "png";
        case "image/webp":
            return "webp";
        default:
            throw new Error("Unsupported image type.");
    }
}

export async function POST(request: NextRequest) {
    // 1. Authenticate Apps Script.
    if (!isValidWebhookSecret(request.headers.get("x-webhook-secret"))) {
        return NextResponse.json(
            { success: false, message: "Unauthorized." },
            { status: 401 }
        );
    }

    // 2. Parse and validate the request.
    let body: unknown;

    try {
        body = await request.json();
    } catch {
        return NextResponse.json(
            { success: false, message: "Invalid JSON body." },
            { status: 400 }
        );
    }

    const parsed = requestSchema.safeParse(body);

    if (!parsed.success) {
        return NextResponse.json(
            {
                success: false,
                message: "Invalid photo upload request.",
                errors: parsed.error.flatten(),
            },
            { status: 400 }
        );
    }

    const { submissionId, profilePhoto, additionalPhotos } = parsed.data;

    // 3. Resolve the student from a processed registration.
    const { data: registration, error: registrationError } =
        await supabaseAdmin
            .from("registration_submissions")
            .select("student_id, processing_status")
            .eq("submission_id", submissionId)
            .maybeSingle();

    if (registrationError) {
        console.error(
            "Registration lookup failed:",
            registrationError.message
        );

        return NextResponse.json(
            { success: false, message: "Unable to verify registration." },
            { status: 500 }
        );
    }

    if (
        !registration ||
        registration.processing_status !== "processed" ||
        !registration.student_id
    ) {
        return NextResponse.json(
            { success: false, message: "Processed registration not found." },
            { status: 404 }
        );
    }

    const studentId = registration.student_id;

    // 4. Check whether this student's photos were already finalized.
    const { data: existingPhotos, error: photosError } =
        await supabaseAdmin
            .from("student_photos")
            .select("photo_type, sort_order")
            .eq("student_id", studentId);

    if (photosError) {
        console.error(
            "Existing photo lookup failed:",
            photosError.message
        );

        return NextResponse.json(
            { success: false, message: "Unable to check existing photos." },
            { status: 500 }
        );
    }

    const currentPhotos = existingPhotos ?? [];

    if (currentPhotos.length > 0) {
        const profilePhotos = currentPhotos.filter(
            (photo) => photo.photo_type === "profile"
        );

        const additionalPhotoRows = currentPhotos
            .filter((photo) => photo.photo_type === "additional")
            .sort((a, b) => a.sort_order - b.sort_order);

        const expectedAdditionalCount = additionalPhotos.length;

        const profileIsCorrect =
            profilePhotos.length === 1 &&
            profilePhotos[0].sort_order === 0;

        const additionalPhotosAreCorrect =
            additionalPhotoRows.length === expectedAdditionalCount &&
            additionalPhotoRows.every(
                (photo, index) => photo.sort_order === index + 1
            );

        if (profileIsCorrect && additionalPhotosAreCorrect) {
            // All expected records already exist. Do not upload again.
            return NextResponse.json(
                {
                    success: true,
                    alreadyFinalized: true,
                    studentId,
                    uploads: [],
                },
                {
                    status: 200,
                    headers: {
                        "Cache-Control": "no-store",
                    },
                }
            );
        }

        // Some records exist, but the expected set is incomplete or inconsistent.
        return NextResponse.json(
            {
                success: false,
                message:
                    "Existing photo records do not match this submission. Manual review is required.",
            },
            { status: 409 }
        );
    }

    // 5. Generate server-controlled paths and signed upload URLs.
    const requestedPhotos = [
        {
            photoType: "profile" as const,
            photo: profilePhoto,
            sortOrder: 0,
        },
        ...additionalPhotos.map((photo, index) => ({
            photoType: "additional" as const,
            photo,
            sortOrder: index + 1,
        })),
    ];

    const uploads = [];

    for (const item of requestedPhotos) {
        const extension = extensionForMimeType(item.photo.mimeType);
        const filename = `${randomUUID()}.${extension}`;
        const path = `${studentId}/${item.photoType}/${filename}`;

        const { data, error } = await supabaseAdmin.storage
            .from(BUCKET)
            .createSignedUploadUrl(path);

        if (error || !data) {
            console.error(
                "Signed upload URL creation failed:",
                error?.message
            );

            return NextResponse.json(
                { success: false, message: "Unable to prepare photo uploads." },
                { status: 500 }
            );
        }

        uploads.push({
            photoType: item.photoType,
            sortOrder: item.sortOrder,
            mimeType: item.photo.mimeType,
            path,
            signedUrl: data.signedUrl,
        });
    }

    // 6. Return upload instructions to Apps Script.
    return NextResponse.json(
        {
            success: true,
            alreadyFinalized: false,
            studentId,
            uploads,
        },
        {
            status: 200,
            headers: {
                "Cache-Control": "no-store",
            },
        }
    );
}
