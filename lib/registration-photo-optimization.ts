import "server-only";

import { createHash } from "node:crypto";
import sharp from "sharp";

export const MAX_REGISTRATION_PHOTO_SIZE = 10 * 1024 * 1024;

export type RegistrationPhotoType = "profile" | "additional";
export type RegistrationPhotoMimeType =
    | "image/jpeg"
    | "image/png"
    | "image/webp";

export function getRegistrationPhotoStoragePath(
    studentId: string,
    submissionId: string,
    photoType: RegistrationPhotoType,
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
    const uuid = `${value.slice(0, 8)}-${value.slice(8, 12)}-${value.slice(12, 16)}-${value.slice(16, 20)}-${value.slice(20)}`;

    return `${studentId}/${photoType}/${uuid}.jpg`;
}

export class RegistrationPhotoValidationError extends Error {
    readonly reason: "empty" | "too_large" | "unsupported" | "mime_mismatch" | "invalid_image";

    constructor(
        message: string,
        reason: "empty" | "too_large" | "unsupported" | "mime_mismatch" | "invalid_image"
    ) {
        super(message);
        this.name = "RegistrationPhotoValidationError";
        this.reason = reason;
    }
}

export function detectRegistrationPhotoMimeType(
    bytes: Buffer
): RegistrationPhotoMimeType | null {
    if (
        bytes.length >= 3 &&
        bytes[0] === 0xff &&
        bytes[1] === 0xd8 &&
        bytes[2] === 0xff
    ) {
        return "image/jpeg";
    }

    if (
        bytes.length >= 8 &&
        bytes.subarray(0, 8).equals(
            Buffer.from([
                0x89, 0x50, 0x4e, 0x47,
                0x0d, 0x0a, 0x1a, 0x0a,
            ])
        )
    ) {
        return "image/png";
    }

    if (
        bytes.length >= 12 &&
        bytes.toString("ascii", 0, 4) === "RIFF" &&
        bytes.toString("ascii", 8, 12) === "WEBP"
    ) {
        return "image/webp";
    }

    return null;
}

export async function optimizeRegistrationPhoto(
    input: Buffer,
    photoType: RegistrationPhotoType,
    declaredMimeType?: string
): Promise<Buffer> {
    if (input.length === 0) {
        throw new RegistrationPhotoValidationError(
            "The image is empty.",
            "empty"
        );
    }

    if (input.length > MAX_REGISTRATION_PHOTO_SIZE) {
        throw new RegistrationPhotoValidationError(
            "The image exceeds the 10 MiB limit.",
            "too_large"
        );
    }

    const detectedMimeType = detectRegistrationPhotoMimeType(input);
    if (!detectedMimeType) {
        throw new RegistrationPhotoValidationError(
            "Only valid JPEG, PNG, and WebP images are supported.",
            "unsupported"
        );
    }

    if (declaredMimeType && declaredMimeType !== detectedMimeType) {
        throw new RegistrationPhotoValidationError(
            "The declared file type does not match the image contents.",
            "mime_mismatch"
        );
    }

    try {
        const image = sharp(input, {
            failOn: "warning",
            limitInputPixels: 40_000_000,
            sequentialRead: true,
        });
        const metadata = await image.metadata();

        if (
            metadata.format !== detectedMimeType.slice("image/".length) ||
            !metadata.width ||
            !metadata.height
        ) {
            throw new Error("Image metadata does not match its signature.");
        }

        const maxDimension = photoType === "profile" ? 600 : 1200;
        const optimized = await image
            .rotate()
            .resize(maxDimension, maxDimension, {
                fit: "inside",
                withoutEnlargement: true,
            })
            .flatten({ background: { r: 255, g: 255, b: 255 } })
            .jpeg({
                quality: 82,
                mozjpeg: true,
                progressive: true,
            })
            .toBuffer();

        if (optimized.length === 0 || optimized.length > MAX_REGISTRATION_PHOTO_SIZE) {
            throw new Error("Optimized image size is outside the allowed range.");
        }

        return optimized;
    } catch (error) {
        if (error instanceof RegistrationPhotoValidationError) {
            throw error;
        }

        throw new RegistrationPhotoValidationError(
            "The image could not be decoded or optimized.",
            "invalid_image"
        );
    }
}
