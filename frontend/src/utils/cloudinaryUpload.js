import API from "../api/api";

/**
 * Uploads an image directly to Cloudinary using the backend's signed-upload parameters.
 * Validates file extension and maxFileSize returned by POST /api/admin/uploads/signature.
 */
export async function uploadAdminImage(file, type = "product") {
    if (!file) {
        throw new Error("Please select an image file.");
    }

    const sigRes = await API.post("/admin/uploads/signature", { type });
    const {
        timestamp,
        signature,
        apiKey,
        cloudName,
        folder,
        allowedFormats = ["jpg", "jpeg", "png", "webp"],
        maxFileSize = 5 * 1024 * 1024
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
