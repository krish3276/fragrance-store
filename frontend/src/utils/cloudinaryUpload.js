import API from "../api/api";

async function uploadSignedImage(file, signatureEndpoint, body) {
    if (!file) {
        throw new Error("Please select an image file.");
    }

    const sigRes = await API.post(signatureEndpoint, body);
    const {
        timestamp,
        signature,
        apiKey,
        cloudName,
        folder,
        allowedFormats = ["jpg", "jpeg", "png", "webp"],
        maxFileSize = 5 * 1024 * 1024,
        uploadPreset
    } = sigRes.data?.data || {};

    if (!signature || !apiKey || !cloudName) {
        throw new Error("Incomplete Cloudinary upload signature received from server.");
    }

    if (file.size > maxFileSize) {
        const maxMb = Math.round(maxFileSize / (1024 * 1024));
        throw new Error(`Image "${file.name}" exceeds the ${maxMb}MB size limit.`);
    }

    const ext = String(file.name.split(".").pop() || "").toLowerCase();
    if (ext && !allowedFormats.includes(ext)) {
        throw new Error(`Unsupported format ".${ext}". Allowed: ${allowedFormats.join(", ")}.`);
    }

    const formData = new FormData();
    formData.append("file", file);
    formData.append("api_key", apiKey);
    formData.append("timestamp", String(timestamp));
    formData.append("signature", signature);
    formData.append("folder", folder);
    formData.append("allowed_formats", allowedFormats.join(","));
    if (uploadPreset) {
        formData.append("upload_preset", uploadPreset);
    }

    const uploadRes = await fetch(
        `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
        {
            method: "POST",
            body: formData
        }
    );

    const payload = await uploadRes.json();
    if (!uploadRes.ok || !payload.secure_url) {
        throw new Error(payload.error?.message || "Cloudinary image upload failed.");
    }

    return {
        url: payload.secure_url,
        publicId: payload.public_id
    };
}

/**
 * Uploads an admin image directly to Cloudinary using POST /api/admin/uploads/signature.
 */
export async function uploadAdminImage(file, type = "product") {
    return uploadSignedImage(file, "/admin/uploads/signature", { type });
}

/**
 * Uploads a customer review photo directly to Cloudinary using POST /api/reviews/upload-signature.
 */
export async function uploadReviewImage(file) {
    return uploadSignedImage(file, "/reviews/upload-signature");
}
