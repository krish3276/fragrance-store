import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, ImagePlus, Plus, Power, Trash2, Upload } from "lucide-react";
import { uploadAdminImage } from "../../utils/cloudinaryUpload";

const EMPTY_BANNER = {
    title: "",
    subtitle: "",
    image: "",
    ctaText: "Explore Fragrances",
    ctaLink: "/shop",
    displayOrder: 0,
    isActive: true
};

export default function HeroBannerManager({ banners, onChange, onDraftOpenChange }) {
    const [editingIndex, setEditingIndex] = useState(null);

    useEffect(() => {
        onDraftOpenChange?.(editingIndex !== null);
    }, [editingIndex, onDraftOpenChange]);
    const [draft, setDraft] = useState(EMPTY_BANNER);
    const [uploading, setUploading] = useState(false);
    const [uploadError, setUploadError] = useState("");
    const [formError, setFormError] = useState("");
    const [removeIndex, setRemoveIndex] = useState(null);

    const openAdd = () => {
        setEditingIndex(-1);
        setDraft({
            ...EMPTY_BANNER,
            displayOrder: banners.length
        });
        setUploadError("");
        setFormError("");
    };

    const openEdit = (idx) => {
        const b = banners[idx];
        setEditingIndex(idx);
        setDraft({
            _id: b._id,
            title: b.title || "",
            subtitle: b.subtitle || "",
            image: b.image || "",
            ctaText: b.ctaText || "",
            ctaLink: b.ctaLink || "",
            displayOrder: b.displayOrder ?? idx,
            isActive: b.isActive !== undefined ? Boolean(b.isActive) : true
        });
        setUploadError("");
        setFormError("");
    };

    const handleImageUpload = async (e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (!file) return;

        setUploadError("");
        setUploading(true);
        try {
            const { url } = await uploadAdminImage(file, "banner");
            setDraft((prev) => ({ ...prev, image: url }));
        } catch (err) {
            setUploadError(
                err.response?.data?.message || err.message || "Banner image upload failed."
            );
        } finally {
            setUploading(false);
        }
    };

    const handleSaveDraft = () => {
        setFormError("");
        if (!draft.title.trim() && !draft.image.trim()) {
            setFormError("Please enter at least a banner title or upload an image.");
            return;
        }
        if (draft.ctaLink.trim()) {
            const link = draft.ctaLink.trim();
            const isValid =
                (link.startsWith("/") && !link.startsWith("//")) ||
                /^https?:\/\//i.test(link);
            if (!isValid) {
                setFormError("CTA link must start with / or http(s)://");
                return;
            }
        }

        const nextBanner = {
            ...(draft._id ? { _id: draft._id } : {}),
            title: draft.title.trim(),
            subtitle: draft.subtitle.trim(),
            image: draft.image.trim(),
            ctaText: draft.ctaText.trim(),
            ctaLink: draft.ctaLink.trim(),
            displayOrder: Number(draft.displayOrder || 0),
            isActive: Boolean(draft.isActive)
        };

        if (editingIndex === -1) {
            onChange([...banners, nextBanner].map((b, i) => ({ ...b, displayOrder: i })));
        } else {
            onChange(
                banners
                    .map((b, i) => (i === editingIndex ? nextBanner : b))
                    .map((b, i) => ({ ...b, displayOrder: i }))
            );
        }
        setEditingIndex(null);
    };

    const handleMove = (index, direction) => {
        const target = index + direction;
        if (target < 0 || target >= banners.length) return;
        const copy = [...banners];
        const [item] = copy.splice(index, 1);
        copy.splice(target, 0, item);
        onChange(copy.map((b, i) => ({ ...b, displayOrder: i })));
    };

    const handleToggleActive = (index) => {
        onChange(
            banners.map((b, i) =>
                i === index ? { ...b, isActive: !(b.isActive !== false) } : b
            )
        );
    };

    const handleConfirmRemove = () => {
        if (removeIndex === null) return;
        const next = banners
            .filter((_, i) => i !== removeIndex)
            .map((b, i) => ({ ...b, displayOrder: i }));
        onChange(next);
        if (editingIndex === removeIndex) setEditingIndex(null);
        setRemoveIndex(null);
    };

    return (
        <section className="bg-surface-container-lowest border border-outline-variant/80 rounded-sm p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-outline-variant/60">
                <div>
                    <h2 className="font-headline text-xl font-semibold text-on-surface">
                        Hero Banners &amp; Slider
                    </h2>
                    <p className="text-xs text-on-surface-variant">
                        2+ active banners automatically render as a homepage slider; 1 active banner renders static.
                    </p>
                </div>
                {editingIndex === null && (
                    <button
                        type="button"
                        onClick={openAdd}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-sm bg-charcoal text-on-charcoal hover:bg-primary hover:text-on-primary text-xs font-semibold uppercase tracking-wider cursor-pointer transition-colors"
                    >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Banner</span>
                    </button>
                )}
            </div>

            {/* Banner Add/Edit Form */}
            {editingIndex !== null && (
                <div className="p-4 sm:p-5 rounded-sm border border-champagne-gold/70 bg-surface space-y-4">
                    <div className="flex items-center justify-between">
                        <h3 className="font-headline text-lg font-semibold text-on-surface">
                            {editingIndex === -1 ? "New Hero Banner" : `Edit Banner #${editingIndex + 1}`}
                        </h3>
                        <button
                            type="button"
                            onClick={() => setEditingIndex(null)}
                            className="text-xs font-semibold text-on-surface-variant hover:text-on-surface cursor-pointer"
                        >
                            Cancel
                        </button>
                    </div>

                    {formError && (
                        <div className="px-3 py-2 rounded-sm bg-[#FEE2E2] border border-[#FCA5A5] text-[#991B1B] text-xs">
                            {formError}
                        </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-xs font-semibold text-on-surface mb-1">
                                Headline / Title
                            </label>
                            <input
                                type="text"
                                value={draft.title}
                                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                                placeholder="Perfume is invisible signature you leave behind..."
                                className="w-full px-3 py-2 rounded-sm bg-surface-container-lowest border border-outline-variant text-xs sm:text-sm focus:outline-none focus:border-charcoal"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-on-surface mb-1">
                                Subtitle
                            </label>
                            <input
                                type="text"
                                value={draft.subtitle}
                                onChange={(e) => setDraft({ ...draft, subtitle: e.target.value })}
                                placeholder="Hand-macerated Kashmiri saffron & aged Indian woods..."
                                className="w-full px-3 py-2 rounded-sm bg-surface-container-lowest border border-outline-variant text-xs sm:text-sm focus:outline-none focus:border-charcoal"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-xs font-semibold text-on-surface mb-1">
                                CTA Button Text
                            </label>
                            <input
                                type="text"
                                value={draft.ctaText}
                                onChange={(e) => setDraft({ ...draft, ctaText: e.target.value })}
                                placeholder="Explore Fragrances"
                                className="w-full px-3 py-2 rounded-sm bg-surface-container-lowest border border-outline-variant text-xs sm:text-sm focus:outline-none focus:border-charcoal"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-on-surface mb-1">
                                CTA Destination Link
                            </label>
                            <input
                                type="text"
                                value={draft.ctaLink}
                                onChange={(e) => setDraft({ ...draft, ctaLink: e.target.value })}
                                placeholder="/shop"
                                className="w-full px-3 py-2 rounded-sm bg-surface-container-lowest border border-outline-variant text-xs sm:text-sm font-mono focus:outline-none focus:border-charcoal"
                            />
                        </div>
                    </div>

                    {/* Banner Image Upload */}
                    <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-on-surface">
                                Banner Background Image
                            </span>
                            <label className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-sm bg-charcoal text-on-charcoal text-xs font-semibold uppercase tracking-wider cursor-pointer">
                                {uploading ? (
                                    <>
                                        <Upload className="w-3.5 h-3.5 animate-pulse" />
                                        <span>Uploading...</span>
                                    </>
                                ) : (
                                    <>
                                        <ImagePlus className="w-3.5 h-3.5" />
                                        <span>{draft.image ? "Replace Image" : "Upload Banner"}</span>
                                    </>
                                )}
                                <input
                                    type="file"
                                    accept=".jpg,.jpeg,.png,.webp"
                                    disabled={uploading}
                                    onChange={handleImageUpload}
                                    className="hidden"
                                />
                            </label>
                        </div>

                        {uploadError && (
                            <p className="text-xs text-[#991B1B]">{uploadError}</p>
                        )}

                        {draft.image && (
                            <div className="relative w-full max-w-sm aspect-[16/9] rounded-sm border border-outline-variant overflow-hidden bg-surface-container-low">
                                <img
                                    src={draft.image}
                                    alt="Banner preview"
                                    className="w-full h-full object-cover"
                                />
                                <button
                                    type="button"
                                    onClick={() => setDraft({ ...draft, image: "" })}
                                    aria-label="Remove banner image"
                                    className="absolute top-2 right-2 p-1.5 rounded-sm bg-charcoal/85 text-white hover:bg-[#991B1B] cursor-pointer"
                                >
                                    <Trash2 className="w-3.5 h-3.5" />
                                </button>
                            </div>
                        )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                        <label className="inline-flex items-center gap-2 text-xs font-medium text-on-surface cursor-pointer">
                            <input
                                type="checkbox"
                                checked={draft.isActive}
                                onChange={(e) => setDraft({ ...draft, isActive: e.target.checked })}
                                className="w-4 h-4 accent-[#1B1B1B]"
                            />
                            <span>Active on Homepage</span>
                        </label>

                        <button
                            type="button"
                            disabled={uploading}
                            onClick={handleSaveDraft}
                            className="px-5 py-2 rounded-sm bg-charcoal text-on-charcoal hover:bg-primary hover:text-on-primary text-xs font-semibold uppercase tracking-wider cursor-pointer disabled:opacity-50"
                        >
                            {editingIndex === -1 ? "Add to Banner List" : "Apply Banner Edit"}
                        </button>
                    </div>
                </div>
            )}

            {/* Banner List */}
            {banners.length === 0 ? (
                <div className="border border-dashed border-outline-variant rounded-sm p-8 text-center text-xs text-on-surface-variant">
                    No hero banners configured. The homepage will display the default Aurelia hero banner.
                </div>
            ) : (
                <div className="space-y-3">
                    {banners.map((banner, idx) => {
                        const active = banner.isActive !== false;
                        return (
                            <div
                                key={banner._id || `banner-${idx}`}
                                className="p-3.5 rounded-sm border border-outline-variant/80 bg-surface flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                            >
                                <div className="flex items-center gap-3.5 min-w-0">
                                    <div className="w-24 aspect-[16/9] rounded-sm bg-surface-container-low border border-outline-variant/60 overflow-hidden shrink-0">
                                        {banner.image ? (
                                            <img
                                                src={banner.image}
                                                alt={banner.title || `Banner ${idx + 1}`}
                                                className="w-full h-full object-cover"
                                            />
                                        ) : (
                                            <div className="w-full h-full flex items-center justify-center text-[10px] text-outline">
                                                Default Img
                                            </div>
                                        )}
                                    </div>
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-2">
                                            <span className="text-[10px] font-mono text-on-surface-variant">
                                                #{idx + 1}
                                            </span>
                                            <p className="text-sm font-semibold text-on-surface truncate">
                                                {banner.title || "Untitled Banner"}
                                            </p>
                                            <span
                                                className={`px-2 py-0.5 rounded-[2px] border text-[10px] font-semibold uppercase ${
                                                    active
                                                        ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                                        : "bg-stone-100 text-stone-600 border-stone-300"
                                                }`}
                                            >
                                                {active ? "Active" : "Inactive"}
                                            </span>
                                        </div>
                                        <p className="text-xs text-on-surface-variant truncate">
                                            {banner.subtitle || "No subtitle"}
                                        </p>
                                        <p className="text-[11px] font-mono text-primary-text truncate mt-0.5">
                                            {banner.ctaText || "Shop Now"} → {banner.ctaLink || "/shop"}
                                        </p>
                                    </div>
                                </div>

                                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                    <button
                                        type="button"
                                        disabled={idx === 0}
                                        onClick={() => handleMove(idx, -1)}
                                        aria-label="Move banner up"
                                        className="p-1.5 rounded-sm border border-outline-variant disabled:opacity-35 hover:border-charcoal cursor-pointer"
                                    >
                                        <ArrowUp className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                        type="button"
                                        disabled={idx === banners.length - 1}
                                        onClick={() => handleMove(idx, 1)}
                                        aria-label="Move banner down"
                                        className="p-1.5 rounded-sm border border-outline-variant disabled:opacity-35 hover:border-charcoal cursor-pointer"
                                    >
                                        <ArrowDown className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleToggleActive(idx)}
                                        className="px-2.5 py-1.5 rounded-sm border border-outline-variant hover:border-charcoal text-[11px] font-semibold cursor-pointer inline-flex items-center gap-1"
                                    >
                                        <Power className="w-3 h-3" />
                                        <span>{active ? "Hide" : "Show"}</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => openEdit(idx)}
                                        className="px-2.5 py-1.5 rounded-sm border border-outline-variant hover:border-charcoal text-[11px] font-semibold cursor-pointer"
                                    >
                                        Edit
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setRemoveIndex(idx)}
                                        className="px-2.5 py-1.5 rounded-sm border border-red-200 text-[#991B1B] hover:bg-red-50 text-[11px] font-semibold cursor-pointer"
                                    >
                                        Remove
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* Remove Confirmation */}
            {removeIndex !== null && (
                <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
                    <div
                        onClick={() => setRemoveIndex(null)}
                        className="fixed inset-0 bg-charcoal/50 backdrop-blur-xs"
                    />
                    <div className="relative z-10 max-w-md w-full bg-surface-container-lowest border border-outline-variant rounded-sm p-6 space-y-4 shadow-xl">
                        <h3 className="font-headline text-xl font-semibold text-on-surface">
                            Remove Banner #{removeIndex + 1}?
                        </h3>
                        <p className="text-xs sm:text-sm text-on-surface-variant">
                            Remember to click &ldquo;Save Homepage Content&rdquo; afterward to persist
                            this removal to the storefront.
                        </p>
                        <div className="flex justify-end gap-3">
                            <button
                                type="button"
                                onClick={() => setRemoveIndex(null)}
                                className="px-4 py-2 rounded-sm border border-outline-variant text-xs font-semibold uppercase cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={handleConfirmRemove}
                                className="px-4 py-2 rounded-sm bg-[#991B1B] text-white text-xs font-semibold uppercase cursor-pointer"
                            >
                                Remove
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </section>
    );
}
