import { useEffect, useState } from "react";
import { ImagePlus, Trash2, Upload } from "lucide-react";
import { uploadAdminImage } from "../../utils/cloudinaryUpload";

const slugify = (val) =>
    String(val || "")
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9\s-]/g, "")
        .replace(/\s+/g, "-")
        .replace(/-+/g, "-");

export default function TaxonomyForm({
    entityLabel = "Category",
    uploadType = "category",
    mode = "create",
    initialData = null,
    onSubmit,
    onCancel,
    submitting = false,
    serverError = ""
}) {
    const isEdit = mode === "edit";

    const [name, setName] = useState(initialData?.name || "");
    const [slug, setSlug] = useState(initialData?.slug || "");
    const [slugTouched, setSlugTouched] = useState(Boolean(initialData?.slug));
    const [description, setDescription] = useState(initialData?.description || "");
    const [image, setImage] = useState(initialData?.image || "");
    const [isActive, setIsActive] = useState(
        initialData?.isActive !== undefined ? Boolean(initialData.isActive) : true
    );

    const [uploadingImage, setUploadingImage] = useState(false);
    const [uploadError, setUploadError] = useState("");
    const [fieldErrors, setFieldErrors] = useState({});
    const [isDirty, setIsDirty] = useState(false);

    useEffect(() => {
        if (!isDirty) return;
        const handleBeforeUnload = (e) => {
            e.preventDefault();
            e.returnValue = "";
        };
        window.addEventListener("beforeunload", handleBeforeUnload);
        return () => window.removeEventListener("beforeunload", handleBeforeUnload);
    }, [isDirty]);

    const handleNameChange = (val) => {
        setIsDirty(true);
        setName(val);
        if (!isEdit && !slugTouched) {
            setSlug(slugify(val));
        }
    };

    const handleImageFile = async (e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (!file) return;

        setUploadError("");
        setUploadingImage(true);
        try {
            const { url } = await uploadAdminImage(file, uploadType);
            setIsDirty(true);
            setImage(url);
        } catch (err) {
            setUploadError(
                err.response?.data?.message || err.message || "Failed to upload image."
            );
        } finally {
            setUploadingImage(false);
        }
    };

    const validate = () => {
        const errors = {};
        if (!name.trim()) errors.name = `${entityLabel} name is required.`;
        if (!slug.trim()) errors.slug = "Slug is required.";
        setFieldErrors(errors);
        return Object.keys(errors).length === 0;
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!validate()) return;

        setIsDirty(false);
        await onSubmit({
            name: name.trim(),
            slug: slug.trim().toLowerCase(),
            description: description.trim(),
            image: image.trim(),
            isActive
        });
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-6 max-w-3xl" noValidate>
            {serverError && (
                <div
                    role="alert"
                    className="px-4 py-3 rounded-sm bg-[#FEE2E2] border border-[#FCA5A5] text-[#991B1B] text-xs font-medium"
                >
                    {serverError}
                </div>
            )}

            <section className="bg-surface-container-lowest border border-outline-variant/80 rounded-sm p-5 sm:p-6 space-y-4">
                <div className="pb-3 border-b border-outline-variant/60">
                    <h2 className="font-headline text-xl font-semibold text-on-surface">
                        {isEdit ? `Edit ${entityLabel}` : `New ${entityLabel}`}
                    </h2>
                    <p className="text-xs text-on-surface-variant">
                        {isEdit
                            ? `Updating metadata preserves the ${entityLabel.toLowerCase()} ObjectId and existing product references.`
                            : `Create a new ${entityLabel.toLowerCase()} for organizing perfumes.`}
                    </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                        <label className="block text-xs font-semibold text-on-surface mb-1">
                            {entityLabel} Name *
                        </label>
                        <input
                            type="text"
                            value={name}
                            onChange={(e) => handleNameChange(e.target.value)}
                            placeholder={
                                entityLabel === "Category" ? "Eau de Parfum" : "Royal Collection"
                            }
                            className="w-full px-3.5 py-2.5 rounded-sm bg-surface border border-outline-variant text-sm focus:outline-none focus:border-charcoal"
                        />
                        {fieldErrors.name && (
                            <p className="text-[11px] text-[#991B1B] mt-1">{fieldErrors.name}</p>
                        )}
                    </div>

                    <div>
                        <label className="block text-xs font-semibold text-on-surface mb-1">
                            Slug *
                        </label>
                        <input
                            type="text"
                            value={slug}
                            onChange={(e) => {
                                setIsDirty(true);
                                setSlugTouched(true);
                                setSlug(slugify(e.target.value));
                            }}
                            placeholder={
                                entityLabel === "Category" ? "eau-de-parfum" : "royal-collection"
                            }
                            className="w-full px-3.5 py-2.5 rounded-sm bg-surface border border-outline-variant text-sm font-mono focus:outline-none focus:border-charcoal"
                        />
                        {fieldErrors.slug && (
                            <p className="text-[11px] text-[#991B1B] mt-1">{fieldErrors.slug}</p>
                        )}
                    </div>
                </div>

                <div>
                    <label className="block text-xs font-semibold text-on-surface mb-1">
                        Description
                    </label>
                    <textarea
                        rows={3}
                        value={description}
                        onChange={(e) => {
                            setIsDirty(true);
                            setDescription(e.target.value);
                        }}
                        placeholder={`Describe this ${entityLabel.toLowerCase()}...`}
                        className="w-full px-3.5 py-2.5 rounded-sm bg-surface border border-outline-variant text-sm focus:outline-none focus:border-charcoal"
                    />
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-medium text-on-surface cursor-pointer pt-1">
                    <input
                        type="checkbox"
                        checked={isActive}
                        onChange={(e) => {
                            setIsDirty(true);
                            setIsActive(e.target.checked);
                        }}
                        className="w-4 h-4 accent-[#1B1B1B]"
                    />
                    <span>Active (Visible on Storefront &amp; Shop Filters)</span>
                </label>
            </section>

            {/* Image Upload Section */}
            <section className="bg-surface-container-lowest border border-outline-variant/80 rounded-sm p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-outline-variant/60">
                    <div>
                        <h3 className="font-headline text-xl font-semibold text-on-surface">
                            {entityLabel} Image
                        </h3>
                        <p className="text-xs text-on-surface-variant">
                            Signed Cloudinary upload (JPG, PNG, WEBP • max 5MB)
                        </p>
                    </div>

                    <label className="inline-flex items-center gap-2 px-4 py-2 rounded-sm bg-charcoal text-on-charcoal hover:bg-primary hover:text-on-primary text-xs font-semibold uppercase tracking-wider cursor-pointer transition-colors">
                        {uploadingImage ? (
                            <>
                                <Upload className="w-3.5 h-3.5 animate-pulse" />
                                <span>Uploading...</span>
                            </>
                        ) : (
                            <>
                                <ImagePlus className="w-3.5 h-3.5" />
                                <span>{image ? "Replace Image" : "Upload Image"}</span>
                            </>
                        )}
                        <input
                            type="file"
                            accept=".jpg,.jpeg,.png,.webp"
                            disabled={uploadingImage}
                            onChange={handleImageFile}
                            className="hidden"
                        />
                    </label>
                </div>

                {uploadError && (
                    <div className="px-3.5 py-2.5 rounded-sm bg-[#FEE2E2] border border-[#FCA5A5] text-[#991B1B] text-xs">
                        {uploadError}
                    </div>
                )}

                {image ? (
                    <div className="relative w-48 aspect-[4/3] rounded-sm border border-outline-variant overflow-hidden bg-surface-container-low">
                        <img
                            src={image}
                            alt={`${entityLabel} preview`}
                            className="w-full h-full object-cover"
                        />
                        <button
                            type="button"
                            onClick={() => {
                                setIsDirty(true);
                                setImage("");
                            }}
                            aria-label="Remove image"
                            className="absolute top-2 right-2 p-1.5 rounded-sm bg-charcoal/85 text-white hover:bg-[#991B1B] transition-colors cursor-pointer"
                        >
                            <Trash2 className="w-3.5 h-3.5" />
                        </button>
                    </div>
                ) : (
                    <div className="border border-dashed border-outline-variant rounded-sm p-6 text-center text-xs text-on-surface-variant">
                        No image uploaded yet.
                    </div>
                )}
            </section>

            {/* Actions */}
            <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                <span className="text-xs text-on-surface-variant">
                    {isDirty ? "You have unsaved changes." : "Ready to save."}
                </span>
                <div className="flex items-center gap-3">
                    <button
                        type="button"
                        onClick={onCancel}
                        className="px-5 py-2.5 rounded-sm border border-outline-variant bg-surface-container-lowest text-xs font-semibold uppercase tracking-wider text-on-surface hover:border-charcoal cursor-pointer"
                    >
                        Cancel
                    </button>
                    <button
                        type="submit"
                        disabled={submitting || uploadingImage}
                        className="px-6 py-2.5 rounded-sm bg-charcoal text-on-charcoal hover:bg-primary hover:text-on-primary disabled:opacity-55 text-xs font-semibold uppercase tracking-[0.14em] transition-colors cursor-pointer"
                    >
                        {submitting
                            ? isEdit
                                ? "Saving..."
                                : "Creating..."
                            : isEdit
                              ? `Save ${entityLabel}`
                              : `Create ${entityLabel}`}
                    </button>
                </div>
            </div>
        </form>
    );
}
