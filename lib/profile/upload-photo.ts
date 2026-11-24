
const MAX_FILE_SIZE = 10 * 1024 * 1024;

const ALLOWED_TYPES = [
    "image/jpeg",
    "image/png",
    "image/webp",
] as const;

type PhotoType = "profile" | "additional";

type UploadUrlResponse = {
    success: true;
    signedUrl: string;
    token: string;
    storagePath: string;
    photoType: PhotoType;
    mimeType: string;
};

type UploadUrlError = {
    success: false;
    message: string;
};

const IMAGE_SETTINGS: Record<
    PhotoType,
    { maxDimension: number; targetSize: number }
> = {
    profile: {
        maxDimension: 600,
        targetSize: 150 * 1024,
    },
    additional: {
        maxDimension: 1200,
        targetSize: 350 * 1024,
    },
};

async function compressImage(
    file: File,
    photoType: PhotoType,
): Promise<File> {
    const settings = IMAGE_SETTINGS[photoType];

    let bitmap: ImageBitmap;

    try {
        bitmap = await createImageBitmap(file, {
            imageOrientation: "from-image",
        });
    } catch {
        throw new Error("This image could not be opened. Please try another image.");
    }

    try {
        const scale = Math.min(
            1,
            settings.maxDimension / Math.max(bitmap.width, bitmap.height),
        );

        const width = Math.max(1, Math.round(bitmap.width * scale));
        const height = Math.max(1, Math.round(bitmap.height * scale));

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;

        const context = canvas.getContext("2d");

        if (!context) {
            throw new Error("Image compression is unavailable in this browser.");
        }

        // JPEG does not support transparency. Use white as the background.
        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, width, height);

        context.drawImage(bitmap, 0, 0, width, height);

        const encode = (quality: number): Promise<Blob> =>
            new Promise((resolve, reject) => {
                canvas.toBlob(
                    (blob) => {
                        if (blob) {
                            resolve(blob);
                        } else {
                            reject(new Error("Unable to compress this image."));
                        }
                    },
                    "image/jpeg",
                    quality,
                );
            });

        let quality = 0.82;
        let compressed = await encode(quality);

        // Reduce quality progressively if the image exceeds its target.
        while (
            compressed.size > settings.targetSize &&
            quality > 0.62
        ) {
            quality = Math.max(0.62, quality - 0.08);
            compressed = await encode(quality);
        }

        return new File(
            [compressed],
            `${file.name.replace(/\.[^.]+$/, "")}.jpg`,
            {
                type: "image/jpeg",
                lastModified: Date.now(),
            },
        );
    } finally {
        bitmap.close();
    }
}

export async function uploadProfilePhoto(
    file: File,
    photoType: PhotoType,
    initData: string,
): Promise<{
    storagePath: string;
    photoType: PhotoType;
    mimeType: string;
    fileSize: number;
}> {
    // 1. Validate the original file before processing.
    if (
        !ALLOWED_TYPES.includes(
            file.type as (typeof ALLOWED_TYPES)[number],
        )
    ) {
        throw new Error("Only JPEG, PNG, and WebP images are supported.");
    }

    if (file.size < 1 || file.size > MAX_FILE_SIZE) {
        throw new Error(
            "The image must be smaller than or equal to 10 MB.",
        );
    }

    // 2. Compress before requesting the upload URL.
    const compressedFile = await compressImage(file, photoType);

    // 3. Request a signed upload URL using the compressed MIME type.
    const urlResponse = await fetch(
        "/api/profile/photos/upload-url",
        {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "x-telegram-init-data": initData,
            },
            body: JSON.stringify({
                photoType,
                mimeType: compressedFile.type,
            }),
            cache: "no-store",
        },
    );

    const urlResult = (await urlResponse.json()) as
        | UploadUrlResponse
        | UploadUrlError;

    if (!urlResponse.ok || !urlResult.success) {
        throw new Error(
            urlResult.success
                ? "Unable to prepare the photo upload."
                : urlResult.message,
        );
    }

    // 4. Upload the compressed file to Supabase.
    const uploadResponse = await fetch(urlResult.signedUrl, {
        method: "PUT",
        headers: {
            "Content-Type": compressedFile.type,
        },
        body: compressedFile,
    });

    if (!uploadResponse.ok) {
        throw new Error(
            "The photo could not be uploaded. Please try again.",
        );
    }

    // 5. Return the compressed file's actual metadata.
    return {
        storagePath: urlResult.storagePath,
        photoType,
        mimeType: compressedFile.type,
        fileSize: compressedFile.size,
    };
}
