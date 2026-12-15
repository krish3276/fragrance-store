import { useState } from "react";
import { ImagePlus, Trash2, Upload } from "lucide-react";
import { uploadAdminImage } from "../../utils/cloudinaryUpload";

export default function DiscoverySectionEditor({ value = {}, onChange }) {
    const [uploading, setUploading] = useState(false);
    const [uploadError, setUploadError] = useState("");

    const updateField = (key, fieldVal) => {
        onChange({ ...value, [key]: fieldVal });
    };

    const handleImageUpload = async (e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (!file) return;

        setUploadError("");
        setUploading(true);
        try {
            const { url } = await uploadAdminImage(file, "banner");
            updateField("image", url);
        } catch (err) {
            setUploadError(
                err.response?.data?.message || err.message || "Discovery image upload failed."
            );
        } finally {
            setUploading(false);
        }
    };

    return (
        <section className="bg-surface-container-lowest border border-outline-variant/80 rounded-sm p-5 sm:p-6 space-y-4">
            <div className="pb-3 border-b border-outline-variant/60">
                <h2 className="font-headline text-xl font-semibold text-on-surface">
                    Discovery Section (&ldquo;Try before you commit&rdquo;)
                </h2>
                <p className="text-xs text-on-surface-variant">
                    Saved under `featuredSections.discovery`. Leave blank to use storefront defaults (`/product/atelier-discovery-set` &amp; `/shop?category=gift-sets`).
                </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                    <label className="block text-xs font-semibold text-on-surface mb-1">
                        Headline
                    </label>
                    <input
                        type="text"
                        value={value.title || ""}
                        onChange={(e) => updateField("title", e.target.value)}
                        placeholder="Try before you commit"
                        className="w-full px-3.5 py-2 rounded-sm bg-surface border border-outline-variant text-sm focus:outline-none focus:border-charcoal"
                    />
                </div>
                <div>
                    <label className="block text-xs font-semibold text-on-surface mb-1">
                        Eyebrow Label
                    </label>
                    <input
                        type="text"
                        value={value.eyebrow || ""}
                        onChange={(e) => updateField("eyebrow", e.target.value)}
                        placeholder="Experience Before You Commit"
                        className="w-full px-3.5 py-2 rounded-sm bg-surface border border-outline-variant text-sm focus:outline-none focus:border-charcoal"
                    />
                </div>
            </div>

            <div>
                <label className="block text-xs font-semibold text-on-surface mb-1">
                    Description Copy
                </label>
                <textarea
                    rows={2}
                    value={value.description || ""}
                    onChange={(e) => updateField("description", e.target.value)}
                    placeholder="Explore signature Aurelia Eau de Parfum blends from the comfort of home..."
                    className="w-full px-3.5 py-2 rounded-sm bg-surface border border-outline-variant text-sm focus:outline-none focus:border-charcoal"
                />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                    <label className="block text-xs font-semibold text-on-surface mb-1">
                        Highlight Box Title
                    </label>
                    <input
                        type="text"
                        value={value.cardTitle || ""}
                        onChange={(e) => updateField("cardTitle", e.target.value)}
                        placeholder="Discovery Set (5 Luxury Vials)"
                        className="w-full px-3.5 py-2 rounded-sm bg-surface border border-outline-variant text-sm focus:outline-none focus:border-charcoal"
                    />
                </div>
                <div>
                    <label className="block text-xs font-semibold text-on-surface mb-1">
                        Highlight Box Subtitle
                    </label>
                    <input
                        type="text"
                        value={value.cardSubtitle || ""}
                        onChange={(e) => updateField("cardSubtitle", e.target.value)}
                        placeholder="5 × 2ml Eau de Parfum Sprays • ₹499"
                        className="w-full px-3.5 py-2 rounded-sm bg-surface border border-outline-variant text-sm focus:outline-none focus:border-charcoal"
                    />
                </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                    <label className="block text-xs font-semibold text-on-surface mb-1">
                        Primary CTA Text (Highlight Box)
                    </label>
                    <input
                        type="text"
                        value={value.primaryCtaText || ""}
                        onChange={(e) => updateField("primaryCtaText", e.target.value)}
                        placeholder="Explore Set"
                        className="w-full px-3.5 py-2 rounded-sm bg-surface border border-outline-variant text-xs sm:text-sm focus:outline-none focus:border-charcoal"
                    />
                </div>
                <div>
                    <label className="block text-xs font-semibold text-on-surface mb-1">
                        Primary CTA Link
                    </label>
                    <input
                        type="text"
                        value={value.primaryCtaLink || ""}
                        onChange={(e) => updateField("primaryCtaLink", e.target.value)}
                        placeholder="/product/atelier-discovery-set"
                        className="w-full px-3.5 py-2 rounded-sm bg-surface border border-outline-variant text-xs sm:text-sm font-mono focus:outline-none focus:border-charcoal"
                    />
                </div>
                <div>
                    <label className="block text-xs font-semibold text-on-surface mb-1">
                        Secondary CTA Text (Bottom Button)
                    </label>
                    <input
                        type="text"
                        value={value.secondaryCtaText || ""}
                        onChange={(e) => updateField("secondaryCtaText", e.target.value)}
                        placeholder="Shop Gift Sets"
                        className="w-full px-3.5 py-2 rounded-sm bg-surface border border-outline-variant text-xs sm:text-sm focus:outline-none focus:border-charcoal"
                    />
                </div>
                <div>
                    <label className="block text-xs font-semibold text-on-surface mb-1">
                        Secondary CTA Link
                    </label>
                    <input
                        type="text"
                        value={value.secondaryCtaLink || ""}
                        onChange={(e) => updateField("secondaryCtaLink", e.target.value)}
                        placeholder="/shop?category=gift-sets"
                        className="w-full px-3.5 py-2 rounded-sm bg-surface border border-outline-variant text-xs sm:text-sm font-mono focus:outline-none focus:border-charcoal"
                    />
                </div>
            </div>

            {/* Image Upload */}
            <div className="space-y-2.5 pt-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-on-surface">
                        Discovery Section Image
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
                                <span>{value.image ? "Replace Image" : "Upload Image"}</span>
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

                {uploadError && <p className="text-xs text-[#991B1B]">{uploadError}</p>}

                {value.image && (
                    <div className="relative w-56 aspect-[4/3] rounded-sm border border-outline-variant overflow-hidden bg-surface-container-low">
                        <img
                            src={value.image}
                            alt="Discovery section preview"
                            className="w-full h-full object-cover"
                        />
                        <button
                            type="button"
                            onClick={() => updateField("image", "")}
                            aria-label="Remove discovery image"
                            className="absolute top-2 right-2 p-1.5 rounded-sm bg-charcoal/85 text-white hover:bg-[#991B1B] cursor-pointer"
                        >
                            <Trash2 className="w-3.5 h-3.5" />
                        </button>
                    </div>
                )}
            </div>
        </section>
    );
}
