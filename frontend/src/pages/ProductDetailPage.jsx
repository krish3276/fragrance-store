import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
    BadgeCheck,
    Bell,
    Check,
    Droplets,
    Heart,
    Minus,
    Plus,
    ShieldCheck,
    ShoppingBag,
    Sparkles,
    Star,
    Truck,
    ImagePlus,
    X
} from "lucide-react";
import API, { formatPaise } from "../api/api";
import { optimizeCloudinaryUrl } from "../utils/imageUrl";
import { uploadReviewImage } from "../utils/cloudinaryUpload";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import { useWishlist } from "../context/WishlistContext";
import heroBannerImg from "../assets/hero-banner.jpg";
import PriceDisplay from "../components/PriceDisplay";
import NotifyMeModal from "../components/NotifyMeModal";

const EASE_LUXURY = [0.22, 1, 0.36, 1];

export default function ProductDetailPage() {
    const { slug } = useParams();
    const navigate = useNavigate();
    const { user } = useAuth();
    const { refreshCart, openDrawer } = useCart();
    const { products: wishlistProducts, refreshWishlist } = useWishlist();

    const [product, setProduct] = useState(null);
    const [avgRating, setAvgRating] = useState(0);
    const [totalReviews, setTotalReviews] = useState(0);
    const [reviews, setReviews] = useState([]);
    const [relatedProducts, setRelatedProducts] = useState([]);

    const [loading, setLoading] = useState(true);
    const [notFound, setNotFound] = useState(false);

    const [activeImageIdx, setActiveImageIdx] = useState(0);
    const [selectedVariantId, setSelectedVariantId] = useState("");
    const [quantity, setQuantity] = useState(1);
    const [addingToBag, setAddingToBag] = useState(false);
    const [notifyOpen, setNotifyOpen] = useState(false);
    const [bagFeedback, setBagFeedback] = useState("");

    // Review form state
    const [reviewRating, setReviewRating] = useState(5);
    const [reviewComment, setReviewComment] = useState("");
    const [reviewImages, setReviewImages] = useState([]);
    const [uploadingReviewImage, setUploadingReviewImage] = useState(false);
    const [submittingReview, setSubmittingReview] = useState(false);
    const [reviewMessage, setReviewMessage] = useState({ type: "", text: "" });

    useEffect(() => {
        let mounted = true;
        setLoading(true);
        setNotFound(false);
        setActiveImageIdx(0);
        setQuantity(1);
        setBagFeedback("");
        setReviewRating(5);
        setReviewComment("");
        setReviewImages([]);
        setReviewMessage({ type: "", text: "" });
        window.scrollTo({ top: 0, behavior: "smooth" });

        API.get(`/products/${encodeURIComponent(slug)}`)
            .then(async (res) => {
                if (!mounted) return;
                const data = res.data?.data;
                const prod = data?.product;
                if (!prod) {
                    setNotFound(true);
                    return;
                }
                setProduct(prod);
                setAvgRating(data.avgRating || 0);
                setTotalReviews(data.totalReviews || 0);
                setSelectedVariantId(prod.variants?.[0]?._id || "");

                const [revRes, relRes] = await Promise.allSettled([
                    API.get(`/products/${prod._id}/reviews?page=1&limit=10`),
                    API.get(`/products?fragranceFamily=${encodeURIComponent(prod.fragranceFamily)}&limit=5`)
                ]);

                if (!mounted) return;
                if (revRes.status === "fulfilled") {
                    setReviews(revRes.value.data?.data?.reviews || []);
                    setAvgRating(revRes.value.data?.data?.avgRating ?? data.avgRating ?? 0);
                    setTotalReviews(revRes.value.data?.data?.totalReviews ?? data.totalReviews ?? 0);
                }
                if (relRes.status === "fulfilled") {
                    const list = relRes.value.data?.data?.products || [];
                    setRelatedProducts(list.filter((p) => String(p._id) !== String(prod._id)).slice(0, 4));
                }
            })
            .catch(() => {
                if (mounted) setNotFound(true);
            })
            .finally(() => {
                if (mounted) setLoading(false);
            });

        return () => {
            mounted = false;
        };
    }, [slug]);

    const activeVariant = useMemo(() => {
        if (!product?.variants?.length) return null;
        return (
            product.variants.find((v) => String(v._id) === String(selectedVariantId)) ||
            product.variants[0]
        );
    }, [product, selectedVariantId]);

    useEffect(() => {
        if (activeVariant && quantity > activeVariant.stock && activeVariant.stock > 0) {
            setQuantity(activeVariant.stock);
        } else if (activeVariant && activeVariant.stock > 0 && quantity < 1) {
            setQuantity(1);
        }
    }, [activeVariant, quantity]);

    const wishlistIds = useMemo(
        () => new Set(wishlistProducts.map((p) => String(p._id))),
        [wishlistProducts]
    );
    const isWishlisted = product ? wishlistIds.has(String(product._id)) : false;

    const handleAddToBag = async () => {
        if (!user) {
            navigate("/login");
            return;
        }
        if (!product || !activeVariant || activeVariant.stock < 1) return;

        setAddingToBag(true);
        setBagFeedback("");
        try {
            await API.post("/cart/items", {
                productId: product._id,
                variantId: activeVariant._id,
                quantity
            });
            await refreshCart();
            setBagFeedback("Added to your bag");
            openDrawer();
        } catch (err) {
            setBagFeedback(err.response?.data?.message || "Could not add to bag");
        } finally {
            setAddingToBag(false);
        }
    };

    const handleToggleWishlist = async () => {
        if (!user) {
            navigate("/login");
            return;
        }
        if (!product) return;
        try {
            if (isWishlisted) {
                await API.delete(`/wishlist/${product._id}`);
            } else {
                await API.post(`/wishlist/${product._id}`);
            }
            await refreshWishlist();
        } catch {
            // Silent
        }
    };

    const handleReviewImageUpload = async (e) => {
        const files = Array.from(e.target.files || []);
        e.target.value = "";
        if (files.length === 0) return;

        const remaining = 3 - reviewImages.length;
        if (remaining <= 0) {
            setReviewMessage({ type: "error", text: "You can attach up to 3 photos per review." });
            return;
        }

        const toUpload = files.slice(0, remaining);
        setUploadingReviewImage(true);
        setReviewMessage({ type: "", text: "" });
        try {
            const uploadedUrls = [];
            for (const file of toUpload) {
                const { url } = await uploadReviewImage(file);
                uploadedUrls.push(url);
            }
            setReviewImages((prev) => [...prev, ...uploadedUrls]);
        } catch (err) {
            setReviewMessage({
                type: "error",
                text: err.response?.data?.message || err.message || "Failed to upload review photo."
            });
        } finally {
            setUploadingReviewImage(false);
        }
    };

    const handleReviewSubmit = async (e) => {
        e.preventDefault();
        if (!user) {
            navigate("/login");
            return;
        }
        if (!reviewComment.trim()) {
            setReviewMessage({ type: "error", text: "Please share your thoughts in the review comment." });
            return;
        }

        setSubmittingReview(true);
        setReviewMessage({ type: "", text: "" });
        try {
            await API.post("/reviews", {
                productId: product._id,
                rating: reviewRating,
                comment: reviewComment.trim(),
                images: reviewImages
            });
            setReviewComment("");
            setReviewRating(5);
            setReviewImages([]);
            setReviewMessage({ type: "success", text: "Thank you! Your verified review has been published." });

            const revRes = await API.get(`/products/${product._id}/reviews?page=1&limit=10`);
            setReviews(revRes.data?.data?.reviews || []);
            setAvgRating(revRes.data?.data?.avgRating ?? avgRating);
            setTotalReviews(revRes.data?.data?.totalReviews ?? totalReviews + 1);
        } catch (err) {
            setReviewMessage({
                type: "error",
                text: err.response?.data?.message || "Unable to submit review."
            });
        } finally {
            setSubmittingReview(false);
        }
    };

    if (loading) {
        return (
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 animate-pulse">
                    <div className="lg:col-span-6 aspect-[3/4] rounded-xl bg-surface-container-high" />
                    <div className="lg:col-span-6 flex flex-col gap-5 pt-4">
                        <div className="h-4 w-32 bg-surface-container-high rounded" />
                        <div className="h-12 w-3/4 bg-surface-container-high rounded" />
                        <div className="h-8 w-40 bg-surface-container-high rounded" />
                        <div className="h-24 w-full bg-surface-container-high rounded" />
                        <div className="h-12 w-full bg-surface-container-high rounded mt-4" />
                    </div>
                </div>
            </div>
        );
    }

    if (notFound || !product) {
        return (
            <div className="max-w-3xl mx-auto px-4 py-24 text-center flex flex-col items-center gap-4">
                <Sparkles className="w-8 h-8 text-primary-text" />
                <h1 className="font-headline text-4xl font-semibold text-on-surface">
                    Fragrance Not Found
                </h1>
                <p className="text-sm text-on-surface-variant max-w-md">
                    This edition may have been archived or is currently unavailable in our atelier.
                </p>
                <Link
                    to="/shop"
                    className="mt-2 px-6 py-3 rounded-sm bg-charcoal text-on-charcoal font-label text-xs font-semibold uppercase tracking-[0.14em] hover:bg-primary hover:text-on-primary transition-colors"
                >
                    Explore Collection
                </Link>
            </div>
        );
    }

    const galleryImages = product.images?.length > 0 ? product.images : [heroBannerImg];
    const currentImage = galleryImages[activeImageIdx] || galleryImages[0];

    return (
        <div className="bg-surface text-on-surface">
            {/* Breadcrumb Bar */}
            <div className="border-b border-outline-variant/60 bg-surface-container-low/50">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex items-center gap-2 text-xs text-on-surface-variant">
                    <Link to="/" className="hover:text-on-surface transition-colors">
                        Home
                    </Link>
                    <span>/</span>
                    <Link to="/shop" className="hover:text-on-surface transition-colors">
                        Collection
                    </Link>
                    {product.category?.slug && (
                        <>
                            <span>/</span>
                            <Link
                                to={`/shop?category=${product.category.slug}`}
                                className="hover:text-on-surface transition-colors"
                            >
                                {product.category.name}
                            </Link>
                        </>
                    )}
                    <span>/</span>
                    <span className="text-primary-text font-medium truncate">{product.name}</span>
                </div>
            </div>

            {/* Main Product Hero — 45% / 55% Balanced Split */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-12 grid grid-cols-1 lg:grid-cols-[minmax(0,45fr)_minmax(0,55fr)] gap-8 lg:gap-12 items-start">
                {/* Left (45%): Compact Interactive Gallery */}
                <div className="flex flex-col gap-3 lg:sticky lg:top-28">
                    <div className="relative flex items-center justify-center rounded-sm overflow-hidden bg-surface-container-low/70 border border-outline-variant/80">
                        <AnimatePresence mode="wait">
                            <motion.img
                                key={currentImage}
                                src={optimizeCloudinaryUrl(currentImage, { width: 1000 })}
                                alt={product.name}
                                fetchPriority="high"
                                decoding="async"
                                initial={{ opacity: 0.4 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0.4 }}
                                transition={{ duration: 0.3, ease: EASE_LUXURY }}
                                onError={(e) => {
                                    e.currentTarget.src = heroBannerImg;
                                }}
                                className="w-full max-h-[380px] sm:max-h-[460px] lg:max-h-[580px] h-auto object-contain"
                            />
                        </AnimatePresence>

                        {product.isFeatured && (
                            <span className="absolute top-3 left-3 px-2.5 py-1 rounded-sm bg-charcoal/85 text-gold-on-dark font-label text-[10px] font-semibold uppercase tracking-[0.16em]">
                                Signature Edition
                            </span>
                        )}
                    </div>

                    {galleryImages.length > 1 && (
                        <div className="flex flex-wrap gap-2.5">
                            {galleryImages.map((imgUrl, idx) => (
                                <button
                                    key={`${imgUrl}-${idx}`}
                                    type="button"
                                    onClick={() => setActiveImageIdx(idx)}
                                    aria-label={`View image ${idx + 1} of ${product.name}`}
                                    className={`w-16 h-16 sm:w-20 sm:h-20 rounded-sm overflow-hidden border transition-all cursor-pointer bg-surface-container-low ${
                                        activeImageIdx === idx
                                            ? "border-champagne-gold ring-1 ring-champagne-gold"
                                            : "border-outline-variant/70 opacity-75 hover:opacity-100"
                                    }`}
                                >
                                    <img
                                        src={optimizeCloudinaryUrl(imgUrl, { width: 240 })}
                                        alt={`${product.name} view ${idx + 1}`}
                                        loading="lazy"
                                        decoding="async"
                                        className="w-full h-full object-cover"
                                    />
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                {/* Right (55%): Editorial Details & Purchase Controls */}
                <motion.div
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.55, ease: EASE_LUXURY }}
                    className="flex flex-col gap-4"
                >
                    {/* 1–4: Family/Gender, Collections, Title, Rating */}
                    <div className="flex flex-col gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="font-label text-[11px] font-semibold uppercase tracking-[0.2em] text-primary-text">
                                {product.fragranceFamily} • {product.gender}
                            </span>
                            {product.collections?.map((col) => (
                                <Link
                                    key={col._id}
                                    to={`/shop?collection=${col.slug}`}
                                    className="px-2.5 py-0.5 rounded-sm bg-surface-container-low border border-outline-variant text-[10px] font-medium uppercase tracking-wider text-on-surface-variant hover:border-champagne-gold transition-colors"
                                >
                                    {col.name}
                                </Link>
                            ))}
                        </div>

                        <h1 className="font-display text-3xl sm:text-4xl lg:text-[42px] lg:leading-[1.12] font-semibold text-on-surface tracking-tight">
                            {product.name}
                        </h1>

                        <a
                            href="#reviews"
                            className="inline-flex items-center gap-2 text-xs text-on-surface-variant hover:text-on-surface w-fit"
                        >
                            <div className="flex items-center gap-0.5">
                                {[1, 2, 3, 4, 5].map((star) => (
                                    <Star
                                        key={star}
                                        className={`w-3.5 h-3.5 ${
                                            star <= Math.round(avgRating)
                                                ? "fill-champagne-gold text-champagne-gold"
                                                : "text-outline-variant"
                                        }`}
                                    />
                                ))}
                            </div>
                            <span className="font-semibold text-on-surface tabular-nums">
                                {avgRating > 0 ? avgRating.toFixed(1) : "New"}
                            </span>
                            <span>
                                ({totalReviews} {totalReviews === 1 ? "review" : "reviews"})
                            </span>
                        </a>
                    </div>

                    {/* 5–7: Price, SKU/Tax & Stock Availability */}
                    {activeVariant && (
                        <div className="py-3.5 border-y border-outline-variant/70 flex flex-wrap items-center justify-between gap-3">
                            <div>
                                <PriceDisplay
                                    price={activeVariant.price}
                                    compareAtPrice={product.compareAtPrice}
                                    size="lg"
                                />
                                <p className="text-[11px] text-on-surface-variant mt-1">
                                    Inclusive of all taxes • SKU: {activeVariant.sku}
                                </p>
                            </div>
                            <div>
                                {activeVariant.stock > 5 ? (
                                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-sm bg-[#E6F4EE] text-[#0F3D33] text-xs font-semibold">
                                        <Check className="w-3.5 h-3.5" /> In Stock
                                    </span>
                                ) : activeVariant.stock > 0 ? (
                                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-sm bg-[#FEF3C7] text-[#92400E] text-xs font-semibold tabular-nums">
                                        Only {activeVariant.stock} left
                                    </span>
                                ) : (
                                    <span className="inline-flex items-center px-3 py-1 rounded-sm bg-[#FEE2E2] text-[#991B1B] text-xs font-semibold">
                                        Out of Stock
                                    </span>
                                )}
                            </div>
                        </div>
                    )}

                    {/* 8: Product Description */}
                    <p className="text-sm text-on-surface-variant leading-relaxed">
                        {product.description}
                    </p>

                    {/* 9: Size / Variant Selector */}
                    {product.variants?.length > 0 && (
                        <div className="flex flex-col gap-2">
                            <span className="font-label text-[11px] font-semibold uppercase tracking-[0.16em] text-on-surface">
                                Select Bottle Size
                            </span>
                            <div className="flex flex-wrap gap-2.5">
                                {product.variants.map((variant) => {
                                    const selected = activeVariant && String(variant._id) === String(activeVariant._id);
                                    const isOut = variant.stock < 1;
                                    return (
                                        <button
                                            key={variant._id}
                                            type="button"
                                            onClick={() => setSelectedVariantId(variant._id)}
                                            className={`min-w-[92px] px-3.5 py-2 rounded-sm border text-left transition-all cursor-pointer ${
                                                selected
                                                    ? "bg-charcoal text-on-charcoal border-charcoal shadow-xs"
                                                    : isOut
                                                      ? "bg-surface-container-low/60 text-on-surface-variant border-dashed border-outline-variant hover:border-charcoal/50"
                                                      : "bg-surface-container-lowest text-on-surface border-outline-variant hover:border-champagne-gold"
                                            }`}
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="font-label text-xs font-semibold uppercase tracking-wider">
                                                    {variant.size}
                                                </span>
                                                {isOut && (
                                                    <span
                                                        className={`text-[9px] uppercase tracking-wider font-semibold ${
                                                            selected ? "text-rose-300" : "text-[#991B1B]"
                                                        }`}
                                                    >
                                                        Sold out
                                                    </span>
                                                )}
                                            </div>
                                            <span
                                                className={`block text-[11px] tabular-nums mt-0.5 ${
                                                    selected ? "text-gold-on-dark" : "text-on-surface-variant"
                                                }`}
                                            >
                                                {formatPaise(variant.price)}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {/* 10–11: Quantity + Add to Bag (or Notify Me) + Wishlist */}
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
                        {activeVariant && activeVariant.stock > 0 && (
                            <div className="h-12 inline-flex items-center justify-between border border-outline-variant rounded-sm bg-surface-container-lowest px-2 sm:w-32">
                                <button
                                    type="button"
                                    disabled={!activeVariant || quantity <= 1}
                                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                                    aria-label="Decrease quantity"
                                    className="p-2 text-on-surface-variant hover:text-on-surface disabled:opacity-40 cursor-pointer"
                                >
                                    <Minus className="w-3.5 h-3.5" />
                                </button>
                                <span className="text-sm font-semibold tabular-nums">{quantity}</span>
                                <button
                                    type="button"
                                    disabled={!activeVariant || quantity >= activeVariant.stock}
                                    onClick={() =>
                                        setQuantity((q) => Math.min(activeVariant.stock, q + 1))
                                    }
                                    aria-label="Increase quantity"
                                    className="p-2 text-on-surface-variant hover:text-on-surface disabled:opacity-40 cursor-pointer"
                                >
                                    <Plus className="w-3.5 h-3.5" />
                                </button>
                            </div>
                        )}

                        {activeVariant && activeVariant.stock < 1 ? (
                            <button
                                type="button"
                                onClick={() => setNotifyOpen(true)}
                                className="h-12 flex-1 px-6 rounded-sm border border-champagne-gold bg-surface-container-lowest text-on-surface hover:bg-charcoal hover:text-on-charcoal hover:border-charcoal font-label text-xs font-semibold uppercase tracking-[0.16em] flex items-center justify-center gap-2 transition-colors cursor-pointer"
                            >
                                <Bell className="w-4 h-4 text-primary-text" />
                                <span>Notify Me</span>
                            </button>
                        ) : (
                            <button
                                type="button"
                                disabled={!activeVariant || addingToBag}
                                onClick={handleAddToBag}
                                className="h-12 flex-1 px-6 rounded-sm bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-50 font-label text-xs font-semibold uppercase tracking-[0.16em] flex items-center justify-center gap-2 transition-colors cursor-pointer"
                            >
                                <ShoppingBag className="w-4 h-4" />
                                <span>
                                    {!activeVariant
                                        ? "Unavailable"
                                        : addingToBag
                                          ? "Adding..."
                                          : "Add to Bag"}
                                </span>
                            </button>
                        )}

                        <button
                            type="button"
                            onClick={handleToggleWishlist}
                            aria-label={isWishlisted ? "Remove from wishlist" : "Save to wishlist"}
                            className={`h-12 px-4 rounded-sm border transition-colors flex items-center justify-center gap-2 cursor-pointer ${
                                isWishlisted
                                    ? "border-champagne-gold bg-champagne-gold/15 text-primary-text"
                                    : "border-outline-variant bg-surface-container-lowest text-on-surface hover:border-champagne-gold"
                            }`}
                        >
                            <Heart className={`w-4 h-4 ${isWishlisted ? "fill-champagne-gold text-champagne-gold" : ""}`} />
                            <span className="sm:hidden font-label text-xs font-semibold uppercase tracking-wider">
                                {isWishlisted ? "Saved" : "Wishlist"}
                            </span>
                        </button>
                    </div>

                    {bagFeedback && (
                        <p className="text-xs font-medium text-secondary">{bagFeedback}</p>
                    )}

                    {/* 12: Compact India Delivery & Trust Highlights */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 px-4 py-3 rounded-sm bg-surface-container-low border border-outline-variant/70 text-xs text-on-surface-variant">
                        <div className="flex items-center gap-2">
                            <Truck className="w-4 h-4 text-primary-text shrink-0" />
                            <span>Free Shipping ₹999+</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <ShieldCheck className="w-4 h-4 text-primary-text shrink-0" />
                            <span>COD &amp; Razorpay UPI</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <Droplets className="w-4 h-4 text-primary-text shrink-0" />
                            <span>8+ Hour Sillage</span>
                        </div>
                    </div>
                </motion.div>
            </section>

            {/* Verified Buyer Reviews Section */}
            <section id="reviews" className="border-t border-outline-variant/70 bg-surface-container-low/50 py-12 lg:py-16">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    {/* Top Header + Overall Rating Summary */}
                    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 mb-8 border-b border-outline-variant/70">
                        <div>
                            <span className="font-label text-[11px] font-semibold uppercase tracking-[0.22em] text-primary-text block mb-1.5">
                                Client Impressions
                            </span>
                            <h2 className="font-headline text-3xl sm:text-4xl font-semibold text-on-surface">
                                Verified Reviews
                            </h2>
                        </div>

                        <div className="flex items-center gap-3.5 bg-surface-container-lowest border border-outline-variant/80 rounded-sm px-4 py-2.5 w-fit">
                            <span className="font-headline text-3xl font-semibold text-on-surface tabular-nums leading-none">
                                {avgRating > 0 ? avgRating.toFixed(1) : "—"}
                            </span>
                            <div>
                                <div className="flex items-center gap-0.5">
                                    {[1, 2, 3, 4, 5].map((s) => (
                                        <Star
                                            key={s}
                                            className={`w-3.5 h-3.5 ${
                                                s <= Math.round(avgRating)
                                                    ? "fill-champagne-gold text-champagne-gold"
                                                    : "text-outline-variant"
                                            }`}
                                        />
                                    ))}
                                </div>
                                <p className="text-[11px] text-on-surface-variant mt-0.5">
                                    Based on {totalReviews} verified {totalReviews === 1 ? "review" : "reviews"}
                                </p>
                            </div>
                        </div>
                    </div>

                    {/* Two-Column Body: Form (Left) + Reviews Feed (Right) */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                        {/* Left: Write Review Form */}
                        <div className="lg:col-span-5 bg-surface-container-lowest border border-outline-variant rounded-sm p-5 sm:p-6 flex flex-col gap-4 lg:sticky lg:top-28">
                            <div>
                                <h3 className="font-headline text-xl sm:text-2xl font-semibold text-on-surface">
                                    Share Your Experience
                                </h3>
                                <p className="text-xs text-on-surface-variant mt-1 leading-relaxed">
                                    Reviews are open exclusively to verified customers whose order has been delivered.
                                </p>
                            </div>

                            {reviewMessage.text && (
                                <div
                                    className={`px-3.5 py-2.5 rounded-sm text-xs font-medium ${
                                        reviewMessage.type === "success"
                                            ? "bg-[#E6F4EE] text-[#0F3D33] border border-[#0F3D33]/25"
                                            : "bg-[#FEE2E2] text-[#991B1B] border border-[#FCA5A5]"
                                    }`}
                                >
                                    {reviewMessage.text}
                                </div>
                            )}

                            <form onSubmit={handleReviewSubmit} className="flex flex-col gap-4">
                                <div className="flex flex-col gap-1.5">
                                    <span className="font-label text-xs font-medium text-on-surface">
                                        Your Rating
                                    </span>
                                    <div className="flex items-center gap-1">
                                        {[1, 2, 3, 4, 5].map((star) => (
                                            <button
                                                key={star}
                                                type="button"
                                                onClick={() => setReviewRating(star)}
                                                aria-label={`Rate ${star} stars`}
                                                className="p-1 cursor-pointer"
                                            >
                                                <Star
                                                    className={`w-5 h-5 transition-colors ${
                                                        star <= reviewRating
                                                            ? "fill-champagne-gold text-champagne-gold"
                                                            : "text-outline-variant hover:text-champagne-gold"
                                                    }`}
                                                />
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <label className="flex flex-col gap-1.5">
                                    <span className="font-label text-xs font-medium text-on-surface">
                                        Your Review
                                    </span>
                                    <textarea
                                        rows={3}
                                        value={reviewComment}
                                        onChange={(e) => setReviewComment(e.target.value)}
                                        placeholder="Describe the projection, longevity, and notes on your skin..."
                                        className="w-full px-3.5 py-2.5 rounded-sm border border-outline-variant bg-surface text-sm text-on-surface placeholder:text-outline/70 focus:outline-none focus:border-champagne-gold"
                                    />
                                </label>

                                {user && (
                                    <div className="flex flex-col gap-2">
                                        <div className="flex items-center justify-between">
                                            <span className="font-label text-xs font-medium text-on-surface">
                                                Add Photos (Optional, up to 3)
                                            </span>
                                            {reviewImages.length < 3 && (
                                                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-outline-variant bg-surface hover:border-charcoal text-[11px] font-semibold uppercase tracking-wider text-on-surface cursor-pointer transition-colors">
                                                    <ImagePlus className="w-3.5 h-3.5 text-primary-text" />
                                                    <span>{uploadingReviewImage ? "Uploading..." : "Upload Photo"}</span>
                                                    <input
                                                        type="file"
                                                        accept="image/png,image/jpeg,image/webp"
                                                        multiple
                                                        disabled={uploadingReviewImage}
                                                        onChange={handleReviewImageUpload}
                                                        className="hidden"
                                                    />
                                                </label>
                                            )}
                                        </div>

                                        {reviewImages.length > 0 && (
                                            <div className="flex flex-wrap gap-2">
                                                {reviewImages.map((imgUrl, idx) => (
                                                    <div
                                                        key={`${imgUrl}-${idx}`}
                                                        className="relative w-16 h-16 rounded-sm overflow-hidden border border-outline-variant bg-surface-container-low"
                                                    >
                                                        <img
                                                            src={optimizeCloudinaryUrl(imgUrl, { width: 200 })}
                                                            alt={`Review upload ${idx + 1}`}
                                                            className="w-full h-full object-cover"
                                                        />
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                setReviewImages((prev) => prev.filter((_, i) => i !== idx))
                                                            }
                                                            aria-label="Remove photo"
                                                            className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-charcoal/80 text-on-charcoal flex items-center justify-center hover:bg-[#991B1B] cursor-pointer"
                                                        >
                                                            <X className="w-3 h-3" />
                                                        </button>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                )}

                                {user ? (
                                    <button
                                        type="submit"
                                        disabled={submittingReview || uploadingReviewImage}
                                        className="py-3 px-5 rounded-sm bg-charcoal text-on-charcoal hover:bg-primary hover:text-on-primary disabled:opacity-50 font-label text-xs font-semibold uppercase tracking-[0.14em] transition-colors cursor-pointer"
                                    >
                                        {submittingReview
                                            ? "Publishing..."
                                            : uploadingReviewImage
                                              ? "Uploading Photo..."
                                              : "Submit Review"}
                                    </button>
                                ) : (
                                    <Link
                                        to="/login"
                                        className="py-3 px-5 rounded-sm border border-charcoal text-center font-label text-xs font-semibold uppercase tracking-[0.14em] text-on-surface hover:bg-charcoal hover:text-on-charcoal transition-colors"
                                    >
                                        Sign In to Write a Review
                                    </Link>
                                )}
                            </form>
                        </div>

                        {/* Right: Reviews Feed */}
                        <div className="lg:col-span-7 flex flex-col gap-4">
                            {reviews.length === 0 ? (
                                <div className="bg-surface-container-lowest border border-outline-variant rounded-sm p-10 text-center flex flex-col items-center gap-2">
                                    <Star className="w-6 h-6 text-champagne-gold" />
                                    <p className="font-headline text-2xl font-semibold text-on-surface">
                                        No reviews yet
                                    </p>
                                    <p className="text-xs text-on-surface-variant max-w-sm">
                                        Be the first verified buyer to share how {product.name} wears on your skin.
                                    </p>
                                </div>
                            ) : (
                                reviews.map((rev) => (
                                    <article
                                        key={rev._id}
                                        className="bg-surface-container-lowest border border-outline-variant rounded-sm p-5 sm:p-6 flex flex-col gap-3"
                                    >
                                        <div className="flex items-center justify-between gap-3">
                                            <div className="flex items-center gap-0.5">
                                                {[1, 2, 3, 4, 5].map((s) => (
                                                    <Star
                                                        key={s}
                                                        className={`w-3.5 h-3.5 ${
                                                            s <= rev.rating
                                                                ? "fill-champagne-gold text-champagne-gold"
                                                                : "text-outline-variant"
                                                        }`}
                                                    />
                                                ))}
                                            </div>
                                            <span className="text-[11px] text-on-surface-variant">
                                                {new Date(rev.createdAt).toLocaleDateString("en-IN", {
                                                    day: "numeric",
                                                    month: "short",
                                                    year: "numeric"
                                                })}
                                            </span>
                                        </div>

                                        <p className="text-sm text-on-surface leading-relaxed">
                                            {rev.comment}
                                        </p>

                                        {Array.isArray(rev.images) && rev.images.length > 0 && (
                                            <div className="flex flex-wrap gap-2 pt-1">
                                                {rev.images.map((imgUrl, idx) => (
                                                    <a
                                                        key={`${rev._id}-img-${idx}`}
                                                        href={imgUrl}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="w-16 h-16 sm:w-20 sm:h-20 rounded-sm overflow-hidden border border-outline-variant hover:border-champagne-gold transition-colors bg-surface-container-low"
                                                    >
                                                        <img
                                                            src={optimizeCloudinaryUrl(imgUrl, { width: 240 })}
                                                            alt="Customer review"
                                                            loading="lazy"
                                                            decoding="async"
                                                            className="w-full h-full object-cover"
                                                        />
                                                    </a>
                                                ))}
                                            </div>
                                        )}

                                        <div className="flex items-center justify-between pt-2.5 border-t border-outline-variant/50 text-xs">
                                            <span className="font-semibold text-on-surface">
                                                {rev.user?.name || "Aurelia Client"}
                                            </span>
                                            {rev.isVerifiedPurchase && (
                                                <span className="inline-flex items-center gap-1 font-label text-[10px] font-semibold uppercase text-secondary">
                                                    <BadgeCheck className="w-3.5 h-3.5" /> Verified Buyer
                                                </span>
                                            )}
                                        </div>
                                    </article>
                                ))
                            )}
                        </div>
                    </div>
                </div>
            </section>

            {/* Related Fragrances */}
            {relatedProducts.length > 0 && (
                <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 border-t border-outline-variant/60">
                    <div className="flex items-end justify-between mb-8">
                        <div>
                            <span className="font-label text-[11px] font-semibold uppercase tracking-[0.22em] text-primary-text block mb-1">
                                Similar Accords
                            </span>
                            <h2 className="font-headline text-3xl font-semibold text-on-surface">
                                You May Also Love
                            </h2>
                        </div>
                        <Link
                            to={`/shop?fragranceFamily=${encodeURIComponent(product.fragranceFamily)}`}
                            className="font-label text-xs font-semibold uppercase tracking-[0.14em] text-primary-text hover:text-on-surface"
                        >
                            View More →
                        </Link>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                        {relatedProducts.map((rel) => {
                            const v = rel.variants?.[0];
                            return (
                                <Link
                                    key={rel._id}
                                    to={`/product/${rel.slug}`}
                                    className="group bg-surface-container-lowest border border-outline-variant hover:border-champagne-gold rounded-xl overflow-hidden flex flex-col transition-colors"
                                >
                                    <div className="aspect-[3/4] bg-charcoal overflow-hidden">
                                        <img
                                            src={optimizeCloudinaryUrl(rel.images?.[0], { width: 600 }) || heroBannerImg}
                                            alt={rel.name}
                                            loading="lazy"
                                            decoding="async"
                                            onError={(e) => {
                                                e.currentTarget.src = heroBannerImg;
                                            }}
                                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                                        />
                                    </div>
                                    <div className="p-4">
                                        <span className="font-label text-[10px] uppercase tracking-wider text-primary-text">
                                            {rel.fragranceFamily}
                                        </span>
                                        <h3 className="font-headline text-xl font-semibold text-on-surface mt-0.5">
                                            {rel.name}
                                        </h3>
                                        {v && (
                                            <p className="text-xs text-on-surface-variant mt-1 tabular-nums">
                                                {v.size} • <strong className="text-on-surface">{formatPaise(v.price)}</strong>
                                            </p>
                                        )}
                                    </div>
                                </Link>
                            );
                        })}
                    </div>
                </section>
            )}

            <NotifyMeModal
                open={notifyOpen}
                product={product}
                variant={activeVariant}
                onClose={() => setNotifyOpen(false)}
            />
        </div>
    );
}
