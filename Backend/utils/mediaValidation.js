const AppError = require("./AppError");

const isValidMediaUrl = (value) => {
    if (value === undefined || value === null || String(value).trim() === "") {
        return true;
    }
    const trimmed = String(value).trim();
    const lower = trimmed.toLowerCase();

    if (lower.startsWith("blob:") || lower.startsWith("data:")) {
        return false;
    }

    if (trimmed.startsWith("/")) {
        return !trimmed.startsWith("//");
    }

    try {
        const parsed = new URL(trimmed);
        return parsed.protocol === "https:" || parsed.protocol === "http:";
    } catch {
        return false;
    }
};

const validateMediaUrl = (value, fieldName = "image") => {
    if (!isValidMediaUrl(value)) {
        const trimmed = String(value || "").trim().toLowerCase();
        if (trimmed.startsWith("blob:") || trimmed.startsWith("data:")) {
            throw new AppError(
                `${fieldName} cannot be a temporary blob: or inline data: URL. Please upload the image first.`,
                400,
                "VALIDATION_ERROR"
            );
        }
        throw new AppError(
            `${fieldName} must be a valid http/https URL or relative asset path (starting with /)`,
            400,
            "VALIDATION_ERROR"
        );
    }
    return value === undefined || value === null ? "" : String(value).trim();
};

const sanitizeMediaUrlArray = (values, fieldName = "images") => {
    if (values === undefined) return undefined;
    if (!Array.isArray(values)) {
        throw new AppError(`${fieldName} must be an array of image URLs`, 400, "VALIDATION_ERROR");
    }
    return values
        .map((item, idx) => validateMediaUrl(item, `${fieldName}[${idx}]`))
        .filter((url) => url.length > 0);
};

module.exports = {
    isValidMediaUrl,
    validateMediaUrl,
    sanitizeMediaUrlArray
};
