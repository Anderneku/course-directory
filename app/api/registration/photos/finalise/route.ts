
import "server-only";

import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";

import { supabaseAdmin } from "@/lib/supabase/admin";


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
    // JPEG: FF D8 FF
    if (
        buffer.length >= 3 &&
        buffer[0] === 0xff &&
        buffer[1] === 0xd8 &&
        buffer[2] === 0xff
    ) {
        return "image/jpeg";
    }

    // PNG: 89 50 4E 47 0D 0A 1A 0A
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

    // WebP: RIFF....WEBP
    if (
        buffer.length >= 12 &&
        buffer.toString("ascii", 0, 4) === "RIFF" &&
        buffer.toString("ascii", 8, 12) === "WEBP"
    ) {
        return "image/webp";
    }

    return null;
}

function expectedExtension(mimeType: SupportedMimeType): string {
    switch (mimeType) {
        case "image/jpeg":
            return "jpg";
        case "image/png":
            return "png";
        case "image/webp":
            return "webp";
    }
}


function isValidStoragePath(
    path: string,
    studentId: string,
    photoType: "profile" | "additional",
    mimeType: SupportedMimeType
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

    const extension = expectedExtension(mimeType);

    const filenamePattern =
        new RegExp(
            `^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.${extension}$`,
            "i"
        );

    return filenamePattern.test(filename);
}


export async function POST(request: Request) {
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

        // 3. Validate photo counts.
        const profilePhotos = photos.filter(
            (photo) => photo.photoType === "profile"
        );

        const additionalPhotos = photos.filter(
            (photo) => photo.photoType === "additional"
        );

        if (profilePhotos.length !== 1) {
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

        // 4. Resolve the student from the processed registration.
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

        // 5. Validate duplicate paths and sort positions.
        const paths = new Set<string>();
        const sortPositions = new Set<string>();

        for (const photo of photos) {
            if (paths.has(photo.storagePath)) {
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

            // Ensure the path belongs to this student and has
            // the correct photo type and file extension.
            if (
                !isValidStoragePath(
                    photo.storagePath,
                    studentId,
                    photo.photoType,
                    photo.mimeType
                )
            ) {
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

            // Compare the supplied size with the actual Storage object.
            if (actualSize !== photo.fileSize) {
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

            verifiedPhotos.push({
                photo_type: photo.photoType,
                sort_order: photo.sortOrder,
                storage_path: photo.storagePath,
                mime_type: actualMimeType,
                file_size: actualSize,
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
