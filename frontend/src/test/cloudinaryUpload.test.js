import { describe, it, expect, vi, beforeEach } from "vitest";
import API from "../api/api";
import { uploadReviewImage } from "../utils/cloudinaryUpload";

vi.mock("../api/api", () => ({
    default: {
        post: vi.fn()
    }
}));

describe("cloudinaryUpload", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        globalThis.fetch = vi.fn();
    });

    it("rejects oversized files (>5MB) and unsupported formats before uploading", async () => {
        API.post.mockResolvedValue({
            data: {
                data: {
                    timestamp: 1700000000,
                    signature: "sig123",
                    apiKey: "key123",
                    cloudName: "demo",
                    folder: "fragrance-store/reviews",
                    allowedFormats: ["jpg", "jpeg", "png", "webp"],
                    maxFileSize: 5 * 1024 * 1024
                }
            }
        });

        const bigFile = new File([new Uint8Array(6 * 1024 * 1024)], "big.jpg", { type: "image/jpeg" });
        await expect(uploadReviewImage(bigFile)).rejects.toThrow(/exceeds the 5MB size limit/i);

        const exeFile = new File(["test"], "malware.exe", { type: "application/octet-stream" });
        await expect(uploadReviewImage(exeFile)).rejects.toThrow(/Unsupported format/i);
        expect(globalThis.fetch).not.toHaveBeenCalled();
    });

    it("appends upload_preset to FormData when returned by signature endpoint", async () => {
        API.post.mockResolvedValue({
            data: {
                data: {
                    timestamp: 1700000000,
                    signature: "sig123",
                    apiKey: "key123",
                    cloudName: "demo",
                    folder: "fragrance-store/reviews",
                    allowedFormats: ["jpg", "jpeg", "png", "webp"],
                    maxFileSize: 5 * 1024 * 1024,
                    uploadPreset: "aurelia_signed_5mb"
                }
            }
        });
        globalThis.fetch.mockResolvedValue({
            ok: true,
            json: async () => ({
                secure_url: "https://res.cloudinary.com/demo/image/upload/v1/review.jpg",
                public_id: "fragrance-store/reviews/review"
            })
        });

        const validFile = new File(["img"], "photo.jpg", { type: "image/jpeg" });
        const result = await uploadReviewImage(validFile);

        expect(result.url).toBe("https://res.cloudinary.com/demo/image/upload/v1/review.jpg");
        const [, fetchOpts] = globalThis.fetch.mock.calls[0];
        expect(fetchOpts.body.get("upload_preset")).toBe("aurelia_signed_5mb");
    });
});
