import "server-only";

import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";

import { supabaseAdmin } from "@/lib/supabase/admin";
import { writeAuditLog } from "@/lib/audit-log";
import {
    getRegistrationPhotoStoragePath,
    optimizeRegistrationPhoto,
} from "@/lib/registration-photo-optimization";

const BUCKET_NAME = "student-photos";
const MAX_PHOTO_SIZE = 10 * 1024 * 1024;

const photoSchema = z.object({
    photoType: z.enum(["profile", "additional"]),
    sortOrder: z.number().int().min(0),
    storagePath: z.string().min(1).max(500),
    mimeType: z.enum([
        "image/jpeg",
        "image/png",
        "image/webp",
    ]),
    fileSize: z.number().int().positive().max(MAX_PHOTO_SIZE),
});

const requestSchema = z.object({
    submissionId: z.string().trim().min(1).max(200),
    photos: z.array(photoSchema).min(1).max(6),
    optimize: z.boolean().optional(),
});

type SupportedMimeType =
    | "image/jpeg"
    | "image/png"
    | "image/webp";

function verifyWebhookSecret(request: Request): boolean {
    const expectedSecret = process.env.WEBHOOK_SECRET;
    const receivedSecret = request.headers.get("x-webhook-secret");

    if (!expectedSecret || !receivedSecret) {
        return false;
    }

    const expected = Buffer.from(expectedSecret, "utf8");
    const received = Buffer.from(receivedSecret, "utf8");

    if (expected.length !== received.length) {
        return false;
    }

    return timingSafeEqual(expected, received);
}

function detectImageMimeType(buffer: Buffer): SupportedMimeType | null {
    if (
        buffer.length >= 3 &&
        buffer[0] === 0xff &&
        buffer[1] === 0xd8 &&
        buffer[2] === 0xff
    ) {
        return "image/jpeg";
    }

    if (
        buffer.length >= 8 &&
        buffer.subarray(0, 8).equals(
            Buffer.from([
                0x89, 0x50, 0x4e, 0x47,
                0x0d, 0x0a, 0x1a, 0x0a,
            ])
        )
    ) {
        return "image/png";
    }

    if (
        buffer.length >= 12 &&
        buffer.toString("ascii", 0, 4) === "RIFF" &&
        buffer.toString("ascii", 8, 12) === "WEBP"
    ) {
        return "image/webp";
    }

    return null;
}

function isValidStoragePath(
    path: string,
    studentId: string,
    photoType: "profile" | "additional"
): boolean {
    const parts = path.split("/");

    if (parts.length !== 3) {
        return false;
    }

    const [pathStudentId, pathPhotoType, filename] = parts;

    if (pathStudentId !== studentId) {
        return false;
    }

    if (pathPhotoType !== photoType) {
        return false;
    }

    const filenamePattern =
        new RegExp(
            "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.jpg$",
            "i"
        );

    return filenamePattern.test(filename);
}

type FinalisePhoto = z.infer<typeof photoSchema>;

async function cleanupUnfinalizedUploads(
    studentId: string,
    photos: FinalisePhoto[]
): Promise<void> {
    const candidates = [...new Set(
        photos
            .filter((photo) =>
                isValidStoragePath(
                    photo.storagePath,
                    studentId,
                    photo.photoType
                )
            )
            .map((photo) => photo.storagePath)
    )];

    if (candidates.length === 0) return;

    try {
        const { data: existingPhotos, error: lookupError } = await supabaseAdmin
            .from("student_photos")
            .select("storage_path")
            .eq("student_id", studentId);

        if (lookupError) {
            console.error("Could not check photo references before cleanup:", {
                code: lookupError.code,
                message: lookupError.message,
            });
            return;
        }

        const referencedPaths = new Set(
            (existingPhotos ?? []).map((photo) => photo.storage_path)
        );
        const unreferencedPaths = candidates.filter(
            (path) => !referencedPaths.has(path)
        );

        if (unreferencedPaths.length === 0) return;

        const { error: removeError } = await supabaseAdmin.storage
            .from(BUCKET_NAME)
            .remove(unreferencedPaths);

        if (removeError) {
            console.error("Could not clean up unfinalized registration photos:", {
                code: removeError.name,
                message: removeError.message,
                count: unreferencedPaths.length,
            });
        }
    } catch (error) {
        console.error("Unexpected registration photo cleanup error:", {
            error: error instanceof Error ? error.name : "UnknownError",
        });
    }
}


export async function POST(request: Request) {
    let cleanupStudentId: string | null = null;
    let cleanupPhotos: FinalisePhoto[] = [];

    try {
        // 1. Authenticate the webhook.
        if (!verifyWebhookSecret(request)) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Unauthorized.",
                },
                {
                    status: 401,
                    headers: { "Cache-Control": "no-store" },
                }
            );
        }

        // 2. Parse and validate the request.
        const body = await request.json();

        const parsed = requestSchema.safeParse(body);

        if (!parsed.success) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Invalid request data.",
                    errors: parsed.error.flatten(),
                },
                {
                    status: 400,
                    headers: { "Cache-Control": "no-store" },
                }
            );
        }

        const { submissionId, photos } = parsed.data;
        const shouldOptimize = parsed.data.optimize === true;

        // 3. Resolve the student from the processed registration.
        const { data: submission, error: submissionError } =
            await supabaseAdmin
                .from("registration_submissions")
                .select("student_id")
                .eq("submission_id", submissionId)
                .eq("processing_status", "processed")
                .maybeSingle();

        if (submissionError) {
            console.error("Submission lookup failed:", submissionError);

            return NextResponse.json(
                {
                    success: false,
                    message: "Unable to verify the registration.",
                },
                {
                    status: 500,
                    headers: { "Cache-Control": "no-store" },
                }
            );
        }

        if (!submission?.student_id) {
            return NextResponse.json(
                {
                    success: false,
                    message: "No processed registration was found.",
                },
                {
                    status: 404,
                    headers: { "Cache-Control": "no-store" },
                }
            );
        }

        const studentId = submission.student_id;
        cleanupStudentId = studentId;
        cleanupPhotos = photos;

        // 4. Validate photo counts.
        const profilePhotos = photos.filter(
            (photo) => photo.photoType === "profile"
        );
        const additionalPhotos = photos.filter(
            (photo) => photo.photoType === "additional"
        );

        if (profilePhotos.length !== 1) {
            await cleanupUnfinalizedUploads(studentId, photos);
            return NextResponse.json(
                {
                    success: false,
                    message: "Exactly one profile photo is required.",
                },
                {
                    status: 400,
                    headers: { "Cache-Control": "no-store" },
                }
            );
        }

        if (additionalPhotos.length > 5) {
            await cleanupUnfinalizedUploads(studentId, photos);
            return NextResponse.json(
                {
                    success: false,
                    message: "A maximum of five additional photos is allowed.",
                },
                {
                    status: 400,
                    headers: { "Cache-Control": "no-store" },
                }
            );
        }

        // 5. Validate duplicate paths and sort positions.
        const paths = new Set<string>();
        const sortPositions = new Set<string>();

        for (const photo of photos) {
            if (paths.has(photo.storagePath)) {
                await cleanupUnfinalizedUploads(studentId, photos);
                return NextResponse.json(
                    {
                        success: false,
                        message: "Duplicate storage paths were supplied.",
                    },
                    {
                        status: 400,
                        headers: { "Cache-Control": "no-store" },
                    }
                );
            }

            paths.add(photo.storagePath);

            const sortKey = `${photo.photoType}:${photo.sortOrder}`;

            if (sortPositions.has(sortKey)) {
                await cleanupUnfinalizedUploads(studentId, photos);
                return NextResponse.json(
                    {
                        success: false,
                        message: "Duplicate photo sort positions were supplied.",
                    },
                    {
                        status: 400,
                        headers: { "Cache-Control": "no-store" },
                    }
                );
            }

            sortPositions.add(sortKey);

            if (
                photo.photoType === "profile" &&
                photo.sortOrder !== 0
            ) {
                await cleanupUnfinalizedUploads(studentId, photos);
                return NextResponse.json(
                    {
                        success: false,
                        message: "The profile photo must have sort order 0.",
                    },
                    {
                        status: 400,
                        headers: { "Cache-Control": "no-store" },
                    }
                );
            }

            if (
                !isValidStoragePath(
                    photo.storagePath,
                    studentId,
                    photo.photoType
                ) ||
                photo.storagePath !== getRegistrationPhotoStoragePath(
                    studentId,
                    submissionId,
                    photo.photoType,
                    photo.sortOrder
                )
            ) {
                await cleanupUnfinalizedUploads(studentId, photos);
                return NextResponse.json(
                    {
                        success: false,
                        message: "An invalid photo storage path was supplied.",
                    },
                    {
                        status: 400,
                        headers: { "Cache-Control": "no-store" },
                    }
                );
            }
        }

        // 6. Download and verify every actual Storage object.
        const verifiedPhotos = [];

        for (const photo of photos) {
            const { data: file, error: downloadError } =
                await supabaseAdmin.storage
                    .from(BUCKET_NAME)
                    .download(photo.storagePath);

            if (downloadError || !file) {
                console.error(
                    "Photo download verification failed:",
                    downloadError
                );
                await cleanupUnfinalizedUploads(studentId, photos);

                return NextResponse.json(
                    {
                        success: false,
                        message: "One or more uploaded photos could not be verified.",
                    },
                    {
                        status: 422,
                        headers: { "Cache-Control": "no-store" },
                    }
                );
            }

            const actualSize = file.size;

            if (actualSize < 1 || actualSize > MAX_PHOTO_SIZE) {
                await cleanupUnfinalizedUploads(studentId, photos);
                return NextResponse.json(
                    {
                        success: false,
                        message: "An uploaded photo has an invalid file size.",
                    },
                    {
                        status: 422,
                        headers: { "Cache-Control": "no-store" },
                    }
                );
            }

            if (actualSize !== photo.fileSize) {
                await cleanupUnfinalizedUploads(studentId, photos);
                return NextResponse.json(
                    {
                        success: false,
                        message: "An uploaded photo's file size does not match.",
                    },
                    {
                        status: 422,
                        headers: { "Cache-Control": "no-store" },
                    }
                );
            }

            const buffer = Buffer.from(await file.arrayBuffer());
            const actualMimeType = detectImageMimeType(buffer);

            if (!actualMimeType || actualMimeType !== photo.mimeType) {
                await cleanupUnfinalizedUploads(studentId, photos);
                return NextResponse.json(
                    {
                        success: false,
                        message: "An uploaded file is not a valid supported image.",
                    },
                    {
                        status: 422,
                        headers: { "Cache-Control": "no-store" },
                    }
                );
            }

            let finalizedSize = actualSize;
            let finalizedMimeType = actualMimeType;

            if (shouldOptimize) {
                let optimizedBytes: Buffer;
                try {
                    optimizedBytes = await optimizeRegistrationPhoto(
                        buffer,
                        photo.photoType,
                        actualMimeType
                    );
                } catch (error) {
                    console.error("Registration photo optimization failed:", {
                        photoType: photo.photoType,
                        sortOrder: photo.sortOrder,
                        error: error instanceof Error ? error.name : "UnknownError",
                    });
                    await cleanupUnfinalizedUploads(studentId, photos);
                    return NextResponse.json(
                        {
                            success: false,
                            message: "An uploaded photo could not be optimized.",
                        },
                        {
                            status: 422,
                            headers: { "Cache-Control": "no-store" },
                        }
                    );
                }

                const { error: optimizationUploadError } =
                    await supabaseAdmin.storage
                        .from(BUCKET_NAME)
                        .upload(photo.storagePath, optimizedBytes, {
                            contentType: "image/jpeg",
                            cacheControl: "3600",
                            upsert: true,
                        });

                if (optimizationUploadError) {
                    console.error("Optimized registration photo storage failed:", {
                        code: optimizationUploadError.name,
                        message: optimizationUploadError.message,
                    });
                    await cleanupUnfinalizedUploads(studentId, photos);
                    return NextResponse.json(
                        {
                            success: false,
                            message: "Unable to store an optimized photo.",
                        },
                        {
                            status: 500,
                            headers: { "Cache-Control": "no-store" },
                        }
                    );
                }

                finalizedSize = optimizedBytes.length;
                finalizedMimeType = "image/jpeg";
            }

            verifiedPhotos.push({
                photo_type: photo.photoType,
                sort_order: photo.sortOrder,
                storage_path: photo.storagePath,
                mime_type: finalizedMimeType,
                file_size: finalizedSize,
            });
        }

        // 7. Atomically finalize all photo records in PostgreSQL.
        const { data: result, error: rpcError } =
            await supabaseAdmin.rpc("finalize_student_photos", {
                p_submission_id: submissionId,
                p_photos: verifiedPhotos,
            });

        if (rpcError) {
            console.error("Photo finalization RPC failed:", rpcError);
            await cleanupUnfinalizedUploads(studentId, photos);
            await writeAuditLog({
                action: "photo.upload_failed",
                actorType: "system",
                actorId: "google-apps-script",
                studentId,
                submissionId,
                newData: {
                    reason: "database_finalization_failed",
                    code: rpcError.code,
                },
            });

            return NextResponse.json(
                {
                    success: false,
                    message: "Unable to finalize the uploaded photos.",
                },
                {
                    status: 500,
                    headers: { "Cache-Control": "no-store" },
                }
            );
        }

        await writeAuditLog({
            action: "registration.photos_finalized",
            actorType: "system",
            actorId: "google-apps-script",
            studentId,
            submissionId,
            newData: {
                photoCount: verifiedPhotos.length,
                alreadyFinalized: result?.alreadyFinalized ?? false,
            },
        });

        return NextResponse.json(
            {
                success: true,
                studentId,
                photoCount: verifiedPhotos.length,
                alreadyFinalized: result?.alreadyFinalized ?? false,
            },
            {
                status: 200,
                headers: { "Cache-Control": "no-store" },
            }
        );
    } catch (error) {
        console.error("Photo finalization error:", error);
        if (cleanupStudentId) {
            await cleanupUnfinalizedUploads(cleanupStudentId, cleanupPhotos);
        }

        return NextResponse.json(
            {
                success: false,
                message: "An unexpected error occurred while finalizing photos.",
            },
            {
                status: 500,
                headers: { "Cache-Control": "no-store" },
            }
        );
    }
}
