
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

export async function uploadProfilePhoto(
    file: File,
    photoType: PhotoType,
    initData: string
): Promise<{
    storagePath: string;
    photoType: PhotoType;
    mimeType: string;
    fileSize: number;
}> {
    // 1. Validate the file locally for immediate feedback.
    if (!ALLOWED_TYPES.includes(file.type as (typeof ALLOWED_TYPES)[number])) {
        throw new Error("Only JPEG, PNG, and WebP images are supported.");
    }

    if (file.size < 1 || file.size > MAX_FILE_SIZE) {
        throw new Error("The image must be smaller than or equal to 10 MB.");
    }

    // 2. Request a signed upload URL from our API.
    const urlResponse = await fetch("/api/profile/photos/upload-url", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "x-telegram-init-data": initData,
        },
        body: JSON.stringify({
            photoType,
            mimeType: file.type,
        }),
        cache: "no-store",
    });

    const urlResult = (await urlResponse.json()) as
        | UploadUrlResponse
        | UploadUrlError;

    if (!urlResponse.ok || !urlResult.success) {
        throw new Error(
            urlResult.success
                ? "Unable to prepare the photo upload."
                : urlResult.message
        );
    }

    // 3. Upload directly to Supabase Storage.
    const uploadResponse = await fetch(urlResult.signedUrl, {
        method: "PUT",
        headers: {
            "Content-Type": file.type,
        },
        body: file,
    });

    if (!uploadResponse.ok) {
        throw new Error("The photo could not be uploaded. Please try again.");
    }

    // 4. Return metadata needed by the finalization API.
    return {
        storagePath: urlResult.storagePath,
        photoType,
        mimeType: file.type,
        fileSize: file.size,
    };
}
