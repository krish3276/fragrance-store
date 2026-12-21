/**
 * Appends Cloudinary delivery transforms (f_auto, q_auto, optional width)
 * to Cloudinary /image/upload/ URLs while leaving local or non-Cloudinary URLs untouched.
 */
export function optimizeCloudinaryUrl(url, { width } = {}) {
    if (!url || typeof url !== "string") return url;
    if (!url.includes("res.cloudinary.com") || !url.includes("/image/upload/")) {
        return url;
    }

    const [prefix, rest] = url.split("/image/upload/");
    if (!rest) return url;

    const firstSegment = rest.split("/")[0] || "";
    if (firstSegment.includes("f_auto") || firstSegment.includes("q_auto")) {
        return url;
    }

    const transforms = ["f_auto", "q_auto"];
    if (Number.isFinite(width) && width > 0) {
        transforms.push(`w_${Math.round(width)}`, "c_limit");
    }

    return `${prefix}/image/upload/${transforms.join(",")}/${rest}`;
}
