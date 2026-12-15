import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, ImagePlus, Plus, Trash2, Upload } from "lucide-react";
import API from "../../api/api";
import { uploadAdminImage } from "../../utils/cloudinaryUpload";

const GENDERS = ["Men", "Women", "Unisex"];
const FRAGRANCE_FAMILIES = ["Woody", "Floral", "Oriental", "Fresh", "Musk", "Gourmand"];

const slugify = (val) =>
    String(val || "")
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9\s-]/g, "")
        .replace(/\s+/g, "-")
        .replace(/-+/g, "-");

const createEmptyVariant = () => ({
    size: "",
    sku: "",
    priceRupees: "",
    stock: "0"
});

export default function ProductForm({
    mode = "create",
    initialProduct = null,
    onSubmitProduct,
    onUpdateVariantStock,
    onCancel,
    submitting = false,
    serverError = ""
}) {
    const isEdit = mode === "edit";

    const [categories, setCategories] = useState([]);
    const [collections, setCollections] = useState([]);
    const [taxonomyLoading, setTaxonomyLoading] = useState(true);

    const [name, setName] = useState(initialProduct?.name || "");
    const [slug, setSlug] = useState(initialProduct?.slug || "");
    const [slugTouched, setSlugTouched] = useState(Boolean(initialProduct?.slug));
    const [description, setDescription] = useState(initialProduct?.description || "");
    const [category, setCategory] = useState(
        initialProduct?.category?._id || initialProduct?.category || ""
    );
    const [selectedCollections, setSelectedCollections] = useState(
        (initialProduct?.collections || []).map((c) => String(c._id || c))
    );
    const [gender, setGender] = useState(initialProduct?.gender || "Unisex");
    const [fragranceFamily, setFragranceFamily] = useState(
        initialProduct?.fragranceFamily || "Woody"
    );
    const [topNotesText, setTopNotesText] = useState((initialProduct?.topNotes || []).join(", "));
    const [middleNotesText, setMiddleNotesText] = useState(
        (initialProduct?.middleNotes || []).join(", ")
    );
    const [baseNotesText, setBaseNotesText] = useState((initialProduct?.baseNotes || []).join(", "));
    const [images, setImages] = useState(initialProduct?.images || []);
    const [isFeatured, setIsFeatured] = useState(Boolean(initialProduct?.isFeatured));
    const [isActive, setIsActive] = useState(
        initialProduct?.isActive !== undefined ? Boolean(initialProduct.isActive) : true
    );

    const [variants, setVariants] = useState(() => {
        if (initialProduct?.variants?.length) {
            return initialProduct.variants.map((v) => ({
                _id: v._id,
                size: v.size || "",
                sku: v.sku || "",
                priceRupees: String((Number(v.price || 0) / 100).toFixed(2).replace(/\.00$/, "")),
                stock: String(v.stock ?? 0),
                isExisting: true
            }));
        }
        return [createEmptyVariant()];
    });

    // Dedicated stock adjustment state for existing variants in edit mode
    const [stockInputs, setStockInputs] = useState(() => {
        const map = {};
        for (const v of initialProduct?.variants || []) {
            map[v._id] = String(v.stock ?? 0);
        }
        return map;
    });
    const [stockSavingId, setStockSavingId] = useState("");
    const [stockFeedback, setStockFeedback] = useState({ type: "", text: "" });

    const [uploadingImage, setUploadingImage] = useState(false);
    const [uploadError, setUploadError] = useState("");
    const [fieldErrors, setFieldErrors] = useState({});
    const [isDirty, setIsDirty] = useState(false);

    useEffect(() => {
        let mounted = true;
        Promise.allSettled([API.get("/admin/categories"), API.get("/admin/collections")])
            .then(([catRes, colRes]) => {
                if (!mounted) return;
                if (catRes.status === "fulfilled") {
                    setCategories(catRes.value.data?.data?.categories || []);
                }
                if (colRes.status === "fulfilled") {
                    setCollections(colRes.value.data?.data?.collections || []);
                }
            })
            .finally(() => {
                if (mounted) setTaxonomyLoading(false);
            });
        return () => {
            mounted = false;
        };
    }, []);

    useEffect(() => {
        if (!isDirty) return;
        const handleBeforeUnload = (e) => {
            e.preventDefault();
            e.returnValue = "";
        };
        window.addEventListener("beforeunload", handleBeforeUnload);
        return () => window.removeEventListener("beforeunload", handleBeforeUnload);
    }, [isDirty]);

    const markDirty = () => {
        if (!isDirty) setIsDirty(true);
    };

    const handleNameChange = (val) => {
        markDirty();
        setName(val);
        if (!isEdit && !slugTouched) {
            setSlug(slugify(val));
        }
    };

    const toggleCollection = (colId) => {
        markDirty();
        const strId = String(colId);
        setSelectedCollections((prev) =>
            prev.includes(strId) ? prev.filter((id) => id !== strId) : [...prev, strId]
        );
    };

    const handleImageFiles = async (e) => {
        const files = Array.from(e.target.files || []);
        e.target.value = "";
        if (files.length === 0) return;

        setUploadError("");
        setUploadingImage(true);
        try {
            const uploadedUrls = [];
            for (const file of files) {
                const { url } = await uploadAdminImage(file, "product");
                uploadedUrls.push(url);
            }
            markDirty();
            setImages((prev) => [...prev, ...uploadedUrls]);
        } catch (err) {
            setUploadError(
                err.response?.data?.message || err.message || "Failed to upload image."
            );
        } finally {
            setUploadingImage(false);
        }
    };

    const handleRemoveImage = (index) => {
        markDirty();
        setImages((prev) => prev.filter((_, idx) => idx !== index));
    };

    const handleVariantChange = (index, key, value) => {
        markDirty();
        setVariants((prev) =>
            prev.map((v, idx) => (idx === index ? { ...v, [key]: value } : v))
        );
    };

    const handleAddVariant = () => {
        markDirty();
        setVariants((prev) => [...prev, createEmptyVariant()]);
    };

    const handleRemoveVariant = (index) => {
        if (variants.length <= 1) return;
        markDirty();
        setVariants((prev) => prev.filter((_, idx) => idx !== index));
    };

    const handleSaveVariantStock = async (variantId) => {
        if (!onUpdateVariantStock) return;
        setStockFeedback({ type: "", text: "" });
        const parsedStock = Number(stockInputs[variantId]);
        if (!Number.isSafeInteger(parsedStock) || parsedStock < 0) {
            setStockFeedback({
                type: "error",
                text: "Stock must be a non-negative whole number."
            });
            return;
        }

        setStockSavingId(variantId);
        try {
            await onUpdateVariantStock(variantId, parsedStock);
            setVariants((prev) =>
                prev.map((v) =>
                    String(v._id) === String(variantId)
                        ? { ...v, stock: String(parsedStock) }
                        : v
                )
            );
            setStockFeedback({
                type: "success",
                text: "Variant stock updated successfully."
            });
        } catch (err) {
            setStockFeedback({
                type: "error",
                text: err.response?.data?.message || "Failed to update variant stock."
            });
        } finally {
            setStockSavingId("");
        }
    };

    const parseNotes = (text) =>
        text
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean);

    const validateForm = () => {
        const errors = {};
        if (!name.trim()) errors.name = "Product name is required.";
        if (!slug.trim()) errors.slug = "Slug is required.";
        if (!description.trim()) errors.description = "Description is required.";
        if (!category) errors.category = "Category is required.";
        if (!gender) errors.gender = "Gender is required.";
        if (!fragranceFamily) errors.fragranceFamily = "Fragrance family is required.";
        if (variants.length === 0) errors.variants = "At least one variant is required.";

        const skuSet = new Set();
        variants.forEach((v, idx) => {
            if (!v.size.trim()) errors[`variant_size_${idx}`] = "Size is required.";
            const upperSku = v.sku.trim().toUpperCase();
            if (!upperSku) {
                errors[`variant_sku_${idx}`] = "SKU is required.";
            } else if (skuSet.has(upperSku)) {
                errors[`variant_sku_${idx}`] = "Duplicate SKU in product.";
            } else {
                skuSet.add(upperSku);
            }

            const rupees = Number(v.priceRupees);
            if (v.priceRupees === "" || Number.isNaN(rupees) || rupees < 0) {
                errors[`variant_price_${idx}`] = "Valid price in ₹ is required.";
            }

            if (!v.isExisting) {
                const stockNum = Number(v.stock);
                if (v.stock === "" || !Number.isSafeInteger(stockNum) || stockNum < 0) {
                    errors[`variant_stock_${idx}`] = "Stock must be a non-negative integer.";
                }
            }
        });

        setFieldErrors(errors);
        return Object.keys(errors).length === 0;
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!validateForm()) return;

        const payloadVariants = variants.map((v) => {
            const pricePaise = Math.round(Number(v.priceRupees) * 100);
            if (isEdit && v.isExisting && v._id) {
                // CRITICAL: Omit stock on existing variants so PUT never overwrites stock
                return {
                    _id: v._id,
                    size: v.size.trim(),
                    sku: v.sku.trim().toUpperCase(),
                    price: pricePaise
                };
            }
            return {
                size: v.size.trim(),
                sku: v.sku.trim().toUpperCase(),
                price: pricePaise,
                stock: Number(v.stock || 0)
            };
        });

        const payload = {
            name: name.trim(),
            slug: slug.trim().toLowerCase(),
            description: description.trim(),
            category,
            collections: selectedCollections,
            gender,
            fragranceFamily,
            topNotes: parseNotes(topNotesText),
            middleNotes: parseNotes(middleNotesText),
            baseNotes: parseNotes(baseNotesText),
            images,
            variants: payloadVariants,
            isFeatured,
            isActive
        };

        setIsDirty(false);
        await onSubmitProduct(payload);
    };

    const existingVariants = variants.filter((v) => v.isExisting && v._id);

    return (
        <form onSubmit={handleSubmit} className="space-y-6 max-w-5xl" noValidate>
            {serverError && (
                <div
                    role="alert"
                    className="px-4 py-3 rounded-sm bg-[#FEE2E2] border border-[#FCA5A5] text-[#991B1B] text-xs font-medium"
                >
                    {serverError}
                </div>
            )}

            {/* Section 1: Basic Information */}
            <section className="bg-surface-container-lowest border border-outline-variant/80 rounded-sm p-5 sm:p-6 space-y-4">
                <div className="pb-3 border-b border-outline-variant/60">
                    <h2 className="font-headline text-xl font-semibold text-on-surface">
                        Basic Information
                    </h2>
                    <p className="text-xs text-on-surface-variant">
                        Core product identity, taxonomy assignment, and description
                    </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                        <label className="block text-xs font-semibold text-on-surface mb-1">
                            Product Name *
                        </label>
                        <input
                            type="text"
                            value={name}
                            onChange={(e) => handleNameChange(e.target.value)}
                            placeholder="Royal Oud"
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
                                markDirty();
                                setSlugTouched(true);
                                setSlug(slugify(e.target.value));
                            }}
                            placeholder="royal-oud"
                            className="w-full px-3.5 py-2.5 rounded-sm bg-surface border border-outline-variant text-sm font-mono focus:outline-none focus:border-charcoal"
                        />
                        {fieldErrors.slug && (
                            <p className="text-[11px] text-[#991B1B] mt-1">{fieldErrors.slug}</p>
                        )}
                    </div>
                </div>

                <div>
                    <label className="block text-xs font-semibold text-on-surface mb-1">
                        Description *
                    </label>
                    <textarea
                        rows={3}
                        value={description}
                        onChange={(e) => {
                            markDirty();
                            setDescription(e.target.value);
                        }}
                        placeholder="Describe the fragrance character, accords, and inspiration..."
                        className="w-full px-3.5 py-2.5 rounded-sm bg-surface border border-outline-variant text-sm focus:outline-none focus:border-charcoal"
                    />
                    {fieldErrors.description && (
                        <p className="text-[11px] text-[#991B1B] mt-1">{fieldErrors.description}</p>
                    )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                        <label className="block text-xs font-semibold text-on-surface mb-1">
                            Category (Format) *
                        </label>
                        <select
                            value={category}
                            disabled={taxonomyLoading}
                            onChange={(e) => {
                                markDirty();
                                setCategory(e.target.value);
                            }}
                            className="w-full px-3.5 py-2.5 rounded-sm bg-surface border border-outline-variant text-sm focus:outline-none focus:border-charcoal"
                        >
                            <option value="">Select category</option>
                            {categories.map((cat) => (
                                <option key={cat._id} value={cat._id}>
                                    {cat.name}
                                    {!cat.isActive ? " (Inactive)" : ""}
                                </option>
                            ))}
                        </select>
                        {fieldErrors.category && (
                            <p className="text-[11px] text-[#991B1B] mt-1">{fieldErrors.category}</p>
                        )}
                    </div>

                    <div>
                        <label className="block text-xs font-semibold text-on-surface mb-1">
                            Gender *
                        </label>
                        <select
                            value={gender}
                            onChange={(e) => {
                                markDirty();
                                setGender(e.target.value);
                            }}
                            className="w-full px-3.5 py-2.5 rounded-sm bg-surface border border-outline-variant text-sm focus:outline-none focus:border-charcoal"
                        >
                            {GENDERS.map((g) => (
                                <option key={g} value={g}>
                                    {g}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label className="block text-xs font-semibold text-on-surface mb-1">
                            Fragrance Family *
                        </label>
                        <select
                            value={fragranceFamily}
                            onChange={(e) => {
                                markDirty();
                                setFragranceFamily(e.target.value);
                            }}
                            className="w-full px-3.5 py-2.5 rounded-sm bg-surface border border-outline-variant text-sm focus:outline-none focus:border-charcoal"
                        >
                            {FRAGRANCE_FAMILIES.map((fam) => (
                                <option key={fam} value={fam}>
                                    {fam}
                                </option>
                            ))}
                        </select>
                    </div>
                </div>

                <div>
                    <label className="block text-xs font-semibold text-on-surface mb-2">
                        Collections
                    </label>
                    <div className="flex flex-wrap gap-2">
                        {collections.map((col) => {
                            const checked = selectedCollections.includes(String(col._id));
                            return (
                                <button
                                    key={col._id}
                                    type="button"
                                    onClick={() => toggleCollection(col._id)}
                                    className={`px-3 py-1.5 rounded-sm border text-xs font-medium transition-colors cursor-pointer ${
                                        checked
                                            ? "bg-charcoal text-gold-on-dark border-charcoal"
                                            : "bg-surface text-on-surface-variant border-outline-variant hover:border-charcoal/50"
                                    }`}
                                >
                                    {col.name}
                                    {!col.isActive ? " (Inactive)" : ""}
                                </button>
                            );
                        })}
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                    <div>
                        <label className="block text-xs font-semibold text-on-surface mb-1">
                            Top Notes (comma-separated)
                        </label>
                        <input
                            type="text"
                            value={topNotesText}
                            onChange={(e) => {
                                markDirty();
                                setTopNotesText(e.target.value);
                            }}
                            placeholder="Kashmiri Saffron, Bergamot"
                            className="w-full px-3 py-2 rounded-sm bg-surface border border-outline-variant text-xs focus:outline-none focus:border-charcoal"
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-semibold text-on-surface mb-1">
                            Heart Notes (comma-separated)
                        </label>
                        <input
                            type="text"
                            value={middleNotesText}
                            onChange={(e) => {
                                markDirty();
                                setMiddleNotesText(e.target.value);
                            }}
                            placeholder="Damask Rose, Cedarwood"
                            className="w-full px-3 py-2 rounded-sm bg-surface border border-outline-variant text-xs focus:outline-none focus:border-charcoal"
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-semibold text-on-surface mb-1">
                            Base Notes (comma-separated)
                        </label>
                        <input
                            type="text"
                            value={baseNotesText}
                            onChange={(e) => {
                                markDirty();
                                setBaseNotesText(e.target.value);
                            }}
                            placeholder="Assam Oud, Golden Amber"
                            className="w-full px-3 py-2 rounded-sm bg-surface border border-outline-variant text-xs focus:outline-none focus:border-charcoal"
                        />
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-6 pt-2">
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-on-surface cursor-pointer">
                        <input
                            type="checkbox"
                            checked={isFeatured}
                            onChange={(e) => {
                                markDirty();
                                setIsFeatured(e.target.checked);
                            }}
                            className="w-4 h-4 accent-[#1B1B1B]"
                        />
                        <span>Featured on Storefront</span>
                    </label>

                    <label className="inline-flex items-center gap-2 text-xs font-medium text-on-surface cursor-pointer">
                        <input
                            type="checkbox"
                            checked={isActive}
                            onChange={(e) => {
                                markDirty();
                                setIsActive(e.target.checked);
                            }}
                            className="w-4 h-4 accent-[#1B1B1B]"
                        />
                        <span>Active (Visible in Store)</span>
                    </label>
                </div>
            </section>

            {/* Section 2: Product Images (Signed Cloudinary Upload) */}
            <section className="bg-surface-container-lowest border border-outline-variant/80 rounded-sm p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-outline-variant/60">
                    <div>
                        <h2 className="font-headline text-xl font-semibold text-on-surface">
                            Product Images
                        </h2>
                        <p className="text-xs text-on-surface-variant">
                            Uploaded securely via Cloudinary signed upload (JPG, PNG, WEBP • max 5MB)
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
                                <span>Upload Image</span>
                            </>
                        )}
                        <input
                            type="file"
                            accept=".jpg,.jpeg,.png,.webp"
                            multiple
                            disabled={uploadingImage}
                            onChange={handleImageFiles}
                            className="hidden"
                        />
                    </label>
                </div>

                {uploadError && (
                    <div className="px-3.5 py-2.5 rounded-sm bg-[#FEE2E2] border border-[#FCA5A5] text-[#991B1B] text-xs">
                        {uploadError}
                    </div>
                )}

                {images.length === 0 ? (
                    <div className="border border-dashed border-outline-variant rounded-sm p-8 text-center text-xs text-on-surface-variant">
                        No images added yet. Upload product photography above.
                    </div>
                ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3">
                        {images.map((imgUrl, idx) => (
                            <div
                                key={`${imgUrl}-${idx}`}
                                className="relative group aspect-[4/5] rounded-sm border border-outline-variant overflow-hidden bg-surface-container-low"
                            >
                                <img
                                    src={imgUrl}
                                    alt={`Product preview ${idx + 1}`}
                                    className="w-full h-full object-cover"
                                />
                                <button
                                    type="button"
                                    onClick={() => handleRemoveImage(idx)}
                                    aria-label={`Remove image ${idx + 1}`}
                                    className="absolute top-2 right-2 p-1.5 rounded-sm bg-charcoal/85 text-white hover:bg-[#991B1B] transition-colors cursor-pointer"
                                >
                                    <Trash2 className="w-3.5 h-3.5" />
                                </button>
                            </div>
                        ))}
                    </div>
                )}
            </section>

            {/* Section 3: Variants & Static Pricing */}
            <section className="bg-surface-container-lowest border border-outline-variant/80 rounded-sm p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-outline-variant/60">
                    <div>
                        <h2 className="font-headline text-xl font-semibold text-on-surface">
                            Variants &amp; Fixed INR Pricing
                        </h2>
                        <p className="text-xs text-on-surface-variant">
                            Enter prices in ₹ (INR); stored in integer paise on save.
                            {isEdit && " Existing variant stock is protected and managed separately below."}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={handleAddVariant}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-sm border border-outline-variant bg-surface text-xs font-semibold uppercase tracking-wider text-on-surface hover:border-charcoal cursor-pointer"
                    >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Variant</span>
                    </button>
                </div>

                <div className="space-y-3">
                    {variants.map((variant, idx) => (
                        <div
                            key={variant._id || `new-${idx}`}
                            className="p-4 rounded-sm border border-outline-variant/70 bg-surface grid grid-cols-1 sm:grid-cols-12 gap-3 items-start"
                        >
                            <div className="sm:col-span-3">
                                <label className="block text-[11px] font-semibold text-on-surface mb-1">
                                    Size *
                                </label>
                                <input
                                    type="text"
                                    value={variant.size}
                                    onChange={(e) => handleVariantChange(idx, "size", e.target.value)}
                                    placeholder="50ml"
                                    className="w-full px-3 py-2 rounded-sm bg-surface-container-lowest border border-outline-variant text-xs focus:outline-none focus:border-charcoal"
                                />
                                {fieldErrors[`variant_size_${idx}`] && (
                                    <p className="text-[10px] text-[#991B1B] mt-1">
                                        {fieldErrors[`variant_size_${idx}`]}
                                    </p>
                                )}
                            </div>

                            <div className="sm:col-span-3">
                                <label className="block text-[11px] font-semibold text-on-surface mb-1">
                                    SKU *
                                </label>
                                <input
                                    type="text"
                                    value={variant.sku}
                                    onChange={(e) =>
                                        handleVariantChange(idx, "sku", e.target.value.toUpperCase())
                                    }
                                    placeholder="RO-50ML"
                                    className="w-full px-3 py-2 rounded-sm bg-surface-container-lowest border border-outline-variant text-xs font-mono uppercase focus:outline-none focus:border-charcoal"
                                />
                                {fieldErrors[`variant_sku_${idx}`] && (
                                    <p className="text-[10px] text-[#991B1B] mt-1">
                                        {fieldErrors[`variant_sku_${idx}`]}
                                    </p>
                                )}
                            </div>

                            <div className="sm:col-span-3">
                                <label className="block text-[11px] font-semibold text-on-surface mb-1">
                                    Price (₹ INR) *
                                </label>
                                <input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    value={variant.priceRupees}
                                    onChange={(e) =>
                                        handleVariantChange(idx, "priceRupees", e.target.value)
                                    }
                                    placeholder="1499"
                                    className="w-full px-3 py-2 rounded-sm bg-surface-container-lowest border border-outline-variant text-xs tabular-nums focus:outline-none focus:border-charcoal"
                                />
                                {fieldErrors[`variant_price_${idx}`] && (
                                    <p className="text-[10px] text-[#991B1B] mt-1">
                                        {fieldErrors[`variant_price_${idx}`]}
                                    </p>
                                )}
                            </div>

                            <div className="sm:col-span-2">
                                <label className="block text-[11px] font-semibold text-on-surface mb-1">
                                    {variant.isExisting ? "Stock (Protected)" : "Initial Stock *"}
                                </label>
                                {variant.isExisting ? (
                                    <input
                                        type="text"
                                        disabled
                                        value={`${variant.stock} units`}
                                        className="w-full px-3 py-2 rounded-sm bg-surface-container-low border border-outline-variant/70 text-xs text-on-surface-variant cursor-not-allowed"
                                    />
                                ) : (
                                    <>
                                        <input
                                            type="number"
                                            min="0"
                                            step="1"
                                            value={variant.stock}
                                            onChange={(e) =>
                                                handleVariantChange(idx, "stock", e.target.value)
                                            }
                                            className="w-full px-3 py-2 rounded-sm bg-surface-container-lowest border border-outline-variant text-xs tabular-nums focus:outline-none focus:border-charcoal"
                                        />
                                        {fieldErrors[`variant_stock_${idx}`] && (
                                            <p className="text-[10px] text-[#991B1B] mt-1">
                                                {fieldErrors[`variant_stock_${idx}`]}
                                            </p>
                                        )}
                                    </>
                                )}
                            </div>

                            <div className="sm:col-span-1 flex sm:justify-end sm:pt-6">
                                <button
                                    type="button"
                                    disabled={variants.length <= 1}
                                    onClick={() => handleRemoveVariant(idx)}
                                    aria-label="Remove variant"
                                    className="p-2 rounded-sm text-on-surface-variant hover:text-[#991B1B] disabled:opacity-30 cursor-pointer"
                                >
                                    <Trash2 className="w-4 h-4" />
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            </section>

            {/* Form Actions */}
            <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                <div className="text-xs text-on-surface-variant">
                    {isDirty ? "You have unsaved changes." : "All product fields up to date."}
                </div>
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
                                ? "Saving Changes..."
                                : "Creating Product..."
                            : isEdit
                              ? "Save Product"
                              : "Create Product"}
                    </button>
                </div>
            </div>

            {/* Section 4 (Edit Mode Only): Dedicated Inventory & Stock Adjustment */}
            {isEdit && existingVariants.length > 0 && (
                <section className="bg-surface-container-lowest border border-outline-variant/80 rounded-sm p-5 sm:p-6 space-y-4">
                    <div className="pb-3 border-b border-outline-variant/60">
                        <h2 className="font-headline text-xl font-semibold text-on-surface">
                            Inventory &amp; Stock Adjustments
                        </h2>
                        <p className="text-xs text-on-surface-variant">
                            Uses dedicated atomic stock updates (`PATCH /api/admin/products/:productId/variants/:variantId/stock`) without overwriting product metadata.
                        </p>
                    </div>

                    {stockFeedback.text && (
                        <div
                            className={`px-3.5 py-2.5 rounded-sm text-xs font-medium flex items-center gap-2 ${
                                stockFeedback.type === "success"
                                    ? "bg-emerald-50 border border-emerald-200 text-emerald-800"
                                    : "bg-[#FEE2E2] border border-[#FCA5A5] text-[#991B1B]"
                            }`}
                        >
                            {stockFeedback.type === "success" ? (
                                <CheckCircle2 className="w-4 h-4 shrink-0" />
                            ) : (
                                <AlertTriangle className="w-4 h-4 shrink-0" />
                            )}
                            <span>{stockFeedback.text}</span>
                        </div>
                    )}

                    <div className="space-y-2.5">
                        {existingVariants.map((variant) => {
                            const currentStock = Number(variant.stock || 0);
                            const isOut = currentStock === 0;
                            const isLow = currentStock > 0 && currentStock <= 5;
                            return (
                                <div
                                    key={variant._id}
                                    className="p-3.5 rounded-sm border border-outline-variant/70 bg-surface flex flex-wrap items-center justify-between gap-3"
                                >
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-2">
                                            <span className="text-sm font-semibold text-on-surface">
                                                {variant.size}
                                            </span>
                                            <span className="text-[11px] font-mono text-on-surface-variant">
                                                {variant.sku}
                                            </span>
                                            {isOut && (
                                                <span className="px-2 py-0.5 rounded-[2px] bg-red-50 border border-red-200 text-[#991B1B] text-[10px] font-semibold uppercase">
                                                    Out of Stock
                                                </span>
                                            )}
                                            {isLow && (
                                                <span className="px-2 py-0.5 rounded-[2px] bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-semibold uppercase">
                                                    Low Stock
                                                </span>
                                            )}
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-2">
                                        <input
                                            type="number"
                                            min="0"
                                            step="1"
                                            value={stockInputs[variant._id] ?? "0"}
                                            onChange={(e) =>
                                                setStockInputs((prev) => ({
                                                    ...prev,
                                                    [variant._id]: e.target.value
                                                }))
                                            }
                                            aria-label={`Stock for ${variant.size}`}
                                            className="w-24 px-3 py-1.5 rounded-sm bg-surface-container-lowest border border-outline-variant text-xs tabular-nums focus:outline-none focus:border-charcoal"
                                        />
                                        <button
                                            type="button"
                                            disabled={stockSavingId === variant._id}
                                            onClick={() => handleSaveVariantStock(variant._id)}
                                            className="px-3.5 py-1.5 rounded-sm bg-charcoal text-on-charcoal hover:bg-primary hover:text-on-primary disabled:opacity-50 text-[11px] font-semibold uppercase tracking-wider cursor-pointer transition-colors"
                                        >
                                            {stockSavingId === variant._id
                                                ? "Updating..."
                                                : "Update Stock"}
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </section>
            )}
        </form>
    );
}
