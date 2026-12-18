import { useEffect, useState } from "react";
import {
    ArrowDown,
    ArrowRight,
    ArrowUp,
    ImagePlus,
    Plus,
    Power,
    Tag,
    Trash2,
    Upload
} from "lucide-react";
import { uploadAdminImage } from "../../utils/cloudinaryUpload";

const EMPTY_OFFER = {
    eyebrow: "",
    title: "",
    description: "",
    image: "",
    mobileImage: "",
    ctaText: "",
    ctaLink: "/shop",
    displayOrder: 0,
    isActive: true
};

const isSafeUrl = (val) => {
    const trimmed = String(val || "").trim();
    if (!trimmed) return false;
    return (trimmed.startsWith("/") && !trimmed.startsWith("//")) || /^https?:\/\//i.test(trimmed);
};

export default function PromotionalOffersManager({ offers, onChange, onDraftOpenChange }) {
    const [editingIndex, setEditingIndex] = useState(null);
    const [draft, setDraft] = useState(EMPTY_OFFER);
    const [uploadingField, setUploadingField] = useState("");
    const [uploadError, setUploadError] = useState("");
    const [formError, setFormError] = useState("");
    const [removeIndex, setRemoveIndex] = useState(null);

    useEffect(() => {
        onDraftOpenChange?.(editingIndex !== null);
    }, [editingIndex, onDraftOpenChange]);

    const openAdd = () => {
        setEditingIndex(-1);
        setDraft({
            ...EMPTY_OFFER,
            displayOrder: offers.length
        });
        setUploadError("");
        setFormError("");
    };

    const openEdit = (idx) => {
        const o = offers[idx];
        setEditingIndex(idx);
        setDraft({
            _id: o._id,
            eyebrow: o.eyebrow || "",
            title: o.title || "",
            description: o.description || "",
            image: o.image || "",
            mobileImage: o.mobileImage || "",
            ctaText: o.ctaText || "",
            ctaLink: o.ctaLink || "/shop",
            displayOrder: o.displayOrder ?? idx,
            isActive: o.isActive !== undefined ? Boolean(o.isActive) : true
        });
        setUploadError("");
        setFormError("");
    };

    const handleImageUpload = async (e, field) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (!file) return;

        setUploadError("");
        setUploadingField(field);
        try {
            const { url } = await uploadAdminImage(file, "banner");
            setDraft((prev) => ({ ...prev, [field]: url }));
        } catch (err) {
            setUploadError(
                err.response?.data?.message || err.message || "Promotional image upload failed."
            );
        } finally {
            setUploadingField("");
        }
    };

    const handleSaveDraft = () => {
        setFormError("");
        const eyebrow = draft.eyebrow.trim();
        const title = draft.title.trim();
        const description = draft.description.trim();
        const image = draft.image.trim();
        const mobileImage = draft.mobileImage.trim();
        const ctaText = draft.ctaText.trim();
        const ctaLink = draft.ctaLink.trim();
        const orderVal = Number(draft.displayOrder);

        if (!title) {
            setFormError("Main heading is required.");
            return;
        }
        if (!description) {
            setFormError("Description is required.");
            return;
        }
        if (!ctaText) {
            setFormError("CTA button text is required.");
            return;
        }
        if (!ctaLink || !isSafeUrl(ctaLink)) {
            setFormError("CTA destination must be a relative path (starting with /) or http(s):// URL.");
            return;
        }
        if (!image || !isSafeUrl(image)) {
            setFormError("Desktop promotional image is required.");
            return;
        }
        if (mobileImage && !isSafeUrl(mobileImage)) {
            setFormError("Mobile image URL must be valid.");
            return;
        }
        if (!Number.isInteger(orderVal) || orderVal < 0) {
            setFormError("Display order must be a non-negative integer (0, 1, 2...).");
            return;
        }

        const nextOffer = {
            ...(draft._id ? { _id: draft._id } : {}),
            eyebrow,
            title,
            description,
            image,
            mobileImage,
            ctaText,
            ctaLink,
            displayOrder: orderVal,
            isActive: Boolean(draft.isActive)
        };

        const updated =
            editingIndex === -1
                ? [...offers, nextOffer]
                : offers.map((o, i) => (i === editingIndex ? nextOffer : o));

        onChange([...updated].sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0)));
        setEditingIndex(null);
    };

    const handleMove = (index, direction) => {
        const target = index + direction;
        if (target < 0 || target >= offers.length) return;
        const copy = [...offers];
        const [item] = copy.splice(index, 1);
        copy.splice(target, 0, item);
        onChange(copy.map((o, i) => ({ ...o, displayOrder: i })));
    };

    const handleToggleActive = (index) => {
        onChange(
            offers.map((o, i) =>
                i === index ? { ...o, isActive: !(o.isActive !== false) } : o
            )
        );
    };

    const handleConfirmRemove = () => {
        if (removeIndex === null) return;
        onChange(
            offers
                .filter((_, i) => i !== removeIndex)
                .map((o, i) => ({ ...o, displayOrder: i }))
        );
        setRemoveIndex(null);
    };

    const isUploading = Boolean(uploadingField);

    return (
        <section className="bg-surface-container-lowest border border-outline-variant rounded-sm p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-outline-variant/60 pb-3">
                <div className="flex items-center gap-2.5">
                    <Tag className="w-4 h-4 text-primary-text" />
                    <div>
                        <h2 className="font-headline text-xl font-semibold text-on-surface">
                            Promotional Offers
                        </h2>
                        <p className="text-xs text-on-surface-variant">
                            Manage homepage promotional cards (e.g. Signature Duo Offer, Discovery Experience).
                            Marketing text only — does not alter product prices or checkout rules.
                        </p>
                    </div>
                </div>

                {editingIndex === null && (
                    <button
                        type="button"
                        onClick={openAdd}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-sm bg-charcoal text-on-charcoal hover:bg-primary hover:text-on-primary text-xs font-semibold uppercase tracking-wider cursor-pointer"
                    >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Promotional Offer</span>
                    </button>
                )}
            </div>

            {/* Add / Edit Offer Form + Live Card Preview */}
            {editingIndex !== null && (
                <div className="p-5 rounded-sm border border-champagne-gold/60 bg-surface space-y-5">
                    <div className="flex items-center justify-between">
                        <h3 className="font-headline text-lg font-semibold text-on-surface">
                            {editingIndex === -1
                                ? "New Promotional Offer"
                                : `Edit Offer #${editingIndex + 1}`}
                        </h3>
                        <button
                            type="button"
                            onClick={() => setEditingIndex(null)}
                            className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant hover:text-on-surface cursor-pointer"
                        >
                            Cancel
                        </button>
                    </div>

                    {formError && (
                        <div className="px-3.5 py-2.5 rounded-sm bg-red-50 border border-red-200 text-[#991B1B] text-xs">
                            {formError}
                        </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-xs font-semibold text-on-surface mb-1">
                                Eyebrow / Label
                            </label>
                            <input
                                type="text"
                                value={draft.eyebrow}
                                onChange={(e) => setDraft({ ...draft, eyebrow: e.target.value })}
                                placeholder="CURATED DUO OFFER"
                                className="w-full px-3.5 py-2 rounded-sm bg-surface-container-lowest border border-outline-variant text-sm focus:outline-none focus:border-charcoal"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-semibold text-on-surface mb-1">
                                Main Heading *
                            </label>
                            <input
                                type="text"
                                value={draft.title}
                                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                                placeholder="Signature Duo Set at ₹1,299"
                                className="w-full px-3.5 py-2 rounded-sm bg-surface-container-lowest border border-outline-variant text-sm focus:outline-none focus:border-charcoal"
                            />
                        </div>

                        <div className="md:col-span-2">
                            <label className="block text-xs font-semibold text-on-surface mb-1">
                                Description *
                            </label>
                            <textarea
                                rows={2}
                                value={draft.description}
                                onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                                placeholder="Pair any two 50ml Eau de Parfums in a luxury keepsake box."
                                className="w-full px-3.5 py-2 rounded-sm bg-surface-container-lowest border border-outline-variant text-sm focus:outline-none focus:border-charcoal"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-semibold text-on-surface mb-1">
                                CTA Button Text *
                            </label>
                            <input
                                type="text"
                                value={draft.ctaText}
                                onChange={(e) => setDraft({ ...draft, ctaText: e.target.value })}
                                placeholder="Explore Duo"
                                className="w-full px-3.5 py-2 rounded-sm bg-surface-container-lowest border border-outline-variant text-sm focus:outline-none focus:border-charcoal"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-semibold text-on-surface mb-1">
                                CTA Destination URL *
                            </label>
                            <input
                                type="text"
                                value={draft.ctaLink}
                                onChange={(e) => setDraft({ ...draft, ctaLink: e.target.value })}
                                placeholder="/shop"
                                className="w-full px-3.5 py-2 rounded-sm bg-surface-container-lowest border border-outline-variant text-sm font-mono focus:outline-none focus:border-charcoal"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-semibold text-on-surface mb-1">
                                Display Order *
                            </label>
                            <input
                                type="number"
                                min="0"
                                step="1"
                                value={draft.displayOrder}
                                onChange={(e) => setDraft({ ...draft, displayOrder: e.target.value })}
                                className="w-full px-3.5 py-2 rounded-sm bg-surface-container-lowest border border-outline-variant text-sm tabular-nums focus:outline-none focus:border-charcoal"
                            />
                        </div>

                        <div className="flex items-end pb-2">
                            <label className="inline-flex items-center gap-2 text-xs font-medium text-on-surface cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={draft.isActive}
                                    onChange={(e) => setDraft({ ...draft, isActive: e.target.checked })}
                                    className="w-4 h-4 accent-[#1B1B1B]"
                                />
                                <span>Active on Homepage</span>
                            </label>
                        </div>
                    </div>

                    {/* Desktop & Optional Mobile Image Upload */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                        {[
                            { field: "image", label: "Desktop Promotional Image *" },
                            { field: "mobileImage", label: "Mobile Image (Optional)" }
                        ].map(({ field, label }) => {
                            const url = draft[field];
                            const busy = uploadingField === field;
                            return (
                                <div key={field} className="space-y-2 p-3.5 rounded-sm border border-outline-variant bg-surface-container-lowest">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-xs font-semibold text-on-surface">{label}</span>
                                        <label
                                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-outline-variant hover:border-charcoal text-[11px] font-semibold uppercase tracking-wider cursor-pointer ${
                                                isUploading ? "opacity-55 pointer-events-none" : ""
                                            }`}
                                        >
                                            {busy ? (
                                                <>
                                                    <Upload className="w-3.5 h-3.5 animate-pulse" />
                                                    <span>Uploading...</span>
                                                </>
                                            ) : (
                                                <>
                                                    <ImagePlus className="w-3.5 h-3.5" />
                                                    <span>{url ? "Replace" : "Upload"}</span>
                                                </>
                                            )}
                                            <input
                                                type="file"
                                                accept=".jpg,.jpeg,.png,.webp"
                                                disabled={isUploading}
                                                onChange={(e) => handleImageUpload(e, field)}
                                                className="hidden"
                                            />
                                        </label>
                                    </div>

                                    {url && (
                                        <div className="relative w-full h-32 rounded-sm border border-outline-variant overflow-hidden bg-surface">
                                            <img src={url} alt={label} className="w-full h-full object-cover" />
                                            <button
                                                type="button"
                                                onClick={() => setDraft({ ...draft, [field]: "" })}
                                                aria-label={`Remove ${label}`}
                                                className="absolute top-2 right-2 p-1.5 rounded-sm bg-charcoal/85 text-white hover:bg-[#991B1B] cursor-pointer"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>

                    {uploadError && <p className="text-xs text-[#991B1B]">{uploadError}</p>}

                    {/* Live Storefront Card Preview */}
                    <div className="space-y-2 pt-2 border-t border-outline-variant/60">
                        <span className="font-label text-[10px] font-semibold uppercase tracking-[0.18em] text-on-surface-variant block">
                            Live Storefront Card Preview
                        </span>
                        <div className="max-w-xl bg-surface-container-lowest border border-outline-variant rounded-sm overflow-hidden grid grid-cols-12 items-center">
                            <div className="col-span-7 p-5 flex flex-col items-start gap-2">
                                <span className="font-label text-[10px] font-semibold uppercase tracking-[0.2em] text-primary-text">
                                    {draft.eyebrow || "PROMOTIONAL OFFER"}
                                </span>
                                <h4 className="font-headline text-xl leading-snug font-semibold text-on-surface tabular-nums">
                                    {draft.title || "Offer Heading"}
                                </h4>
                                <p className="text-xs text-on-surface-variant leading-relaxed">
                                    {draft.description || "Offer description will appear here."}
                                </p>
                                <span className="mt-1 inline-flex items-center gap-1.5 px-4 py-2 rounded-sm bg-primary text-on-primary font-label text-[10px] font-semibold uppercase tracking-[0.14em]">
                                    <span>{draft.ctaText || "Explore"}</span>
                                    <ArrowRight className="w-3 h-3" />
                                </span>
                            </div>
                            <div className="col-span-5 h-full min-h-[170px] bg-charcoal overflow-hidden flex items-center justify-center">
                                {draft.image ? (
                                    <img
                                        src={draft.image}
                                        alt={draft.title || "Offer preview"}
                                        className="w-full h-full object-cover"
                                    />
                                ) : (
                                    <span className="text-[11px] text-white/60 px-3 text-center">
                                        Upload desktop image to preview
                                    </span>
                                )}
                            </div>
                        </div>
                    </div>

                    <div className="flex justify-end pt-1">
                        <button
                            type="button"
                            disabled={isUploading}
                            onClick={handleSaveDraft}
                            className="px-5 py-2 rounded-sm bg-charcoal text-on-charcoal hover:bg-primary hover:text-on-primary text-xs font-semibold uppercase tracking-wider cursor-pointer disabled:opacity-50"
                        >
                            {editingIndex === -1 ? "Add to Offers List" : "Apply Offer Edit"}
                        </button>
                    </div>
                </div>
            )}

            {/* Existing Offers List */}
            {offers.length === 0 ? (
                <div className="p-8 rounded-sm border border-dashed border-outline-variant text-center text-sm text-on-surface-variant">
                    No promotional offers configured yet. Click &ldquo;Add Promotional Offer&rdquo; to
                    create homepage offer cards.
                </div>
            ) : (
                <div className="space-y-3">
                    {offers.map((offer, idx) => {
                        const active = offer.isActive !== false;
                        return (
                            <div
                                key={offer._id || `${offer.title}-${idx}`}
                                className="p-4 rounded-sm border border-outline-variant bg-surface flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                            >
                                <div className="flex items-center gap-4 min-w-0">
                                    <div className="w-20 h-14 rounded-sm overflow-hidden border border-outline-variant bg-surface-container-low shrink-0">
                                        {offer.image ? (
                                            <img
                                                src={offer.image}
                                                alt={offer.title}
                                                className="w-full h-full object-cover"
                                            />
                                        ) : (
                                            <div className="w-full h-full flex items-center justify-center text-[10px] text-outline">
                                                No Img
                                            </div>
                                        )}
                                    </div>
                                    <div className="min-w-0">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="text-[10px] font-mono text-on-surface-variant">
                                                Pos {offer.displayOrder ?? idx}
                                            </span>
                                            {offer.eyebrow && (
                                                <span className="text-[10px] font-label font-semibold uppercase tracking-wider text-primary-text">
                                                    {offer.eyebrow}
                                                </span>
                                            )}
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
                                        <p className="text-sm font-semibold text-on-surface truncate mt-0.5">
                                            {offer.title}
                                        </p>
                                        <p className="text-[11px] font-mono text-on-surface-variant truncate">
                                            {offer.ctaText} → {offer.ctaLink}
                                        </p>
                                    </div>
                                </div>

                                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                    <button
                                        type="button"
                                        disabled={idx === 0}
                                        onClick={() => handleMove(idx, -1)}
                                        aria-label="Move offer up"
                                        className="p-1.5 rounded-sm border border-outline-variant disabled:opacity-35 hover:border-charcoal cursor-pointer"
                                    >
                                        <ArrowUp className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                        type="button"
                                        disabled={idx === offers.length - 1}
                                        onClick={() => handleMove(idx, 1)}
                                        aria-label="Move offer down"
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
                                        <span>{active ? "Deactivate" : "Activate"}</span>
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
                                        Delete
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* Delete Confirmation Modal */}
            {removeIndex !== null && (
                <div className="fixed inset-0 z-50 bg-charcoal/55 flex items-center justify-center p-4">
                    <div className="bg-surface-container-lowest border border-outline-variant rounded-sm max-w-md w-full p-6 space-y-4 shadow-xl">
                        <h3 className="font-headline text-xl font-semibold text-on-surface">
                            Delete Promotional Offer?
                        </h3>
                        <p className="text-sm text-on-surface-variant">
                            Are you sure you want to remove{" "}
                            <strong>{offers[removeIndex]?.title || "this offer"}</strong>? Save Homepage
                            Content afterward to publish the change.
                        </p>
                        <div className="flex justify-end gap-3">
                            <button
                                type="button"
                                onClick={() => setRemoveIndex(null)}
                                className="px-4 py-2 rounded-sm border border-outline-variant text-xs font-semibold uppercase tracking-wider cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={handleConfirmRemove}
                                className="px-4 py-2 rounded-sm bg-[#991B1B] text-white text-xs font-semibold uppercase tracking-wider cursor-pointer"
                            >
                                Delete Offer
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </section>
    );
}
