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
    Truck
} from "lucide-react";
import API, { formatPaise } from "../api/api";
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
    const [submittingReview, setSubmittingReview] = useState(false);
    const [reviewMessage, setReviewMessage] = useState({ type: "", text: "" });

    useEffect(() => {
        let mounted = true;
        setLoading(true);
        setNotFound(false);
        setActiveImageIdx(0);
        setQuantity(1);
        setBagFeedback("");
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
                comment: reviewComment.trim()
            });
            setReviewComment("");
            setReviewRating(5);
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

            {/* Main Product Hero */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
                {/* Left: Interactive Gallery */}
                <div className="lg:col-span-6 flex flex-col gap-4 lg:sticky lg:top-28">
                    <div className="relative aspect-[3/4] rounded-xl overflow-hidden bg-charcoal border border-outline-variant/80 shadow-[0_20px_50px_-24px_rgba(27,27,27,0.3)]">
                        <AnimatePresence mode="wait">
                            <motion.img
                                key={currentImage}
                                src={currentImage}
                                alt={product.name}
                                initial={{ opacity: 0.4, scale: 1.02 }}
                                animate={{ opacity: 1, scale: 1 }}
                                exit={{ opacity: 0.4 }}
                                transition={{ duration: 0.35, ease: EASE_LUXURY }}
                                onError={(e) => {
                                    e.currentTarget.src = heroBannerImg;
                                }}
                                className="w-full h-full object-cover"
                            />
                        </AnimatePresence>

                        {product.isFeatured && (
                            <span className="absolute top-4 left-4 px-3 py-1 rounded-sm bg-charcoal/85 text-gold-on-dark font-label text-[10px] font-semibold uppercase tracking-[0.16em]">
                                Signature Edition
                            </span>
                        )}
                    </div>

                    {galleryImages.length > 1 && (
                        <div className="grid grid-cols-4 sm:grid-cols-5 gap-3">
                            {galleryImages.map((imgUrl, idx) => (
                                <button
                                    key={`${imgUrl}-${idx}`}
                                    type="button"
                                    onClick={() => setActiveImageIdx(idx)}
                                    className={`aspect-square rounded-lg overflow-hidden border-2 transition-all cursor-pointer ${
                                        activeImageIdx === idx
                                            ? "border-champagne-gold shadow-sm"
                                            : "border-outline-variant/60 opacity-75 hover:opacity-100"
                                    }`}
                                >
                                    <img
                                        src={imgUrl}
                                        alt={`${product.name} view ${idx + 1}`}
                                        className="w-full h-full object-cover"
                                    />
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                {/* Right: Editorial Details & Purchase Controls */}
                <motion.div
                    initial={{ opacity: 0, y: 18 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.65, ease: EASE_LUXURY }}
                    className="lg:col-span-6 flex flex-col gap-6"
                >
                    <div className="flex flex-col gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="font-label text-[11px] font-semibold uppercase tracking-[0.2em] text-primary-text">
                                {product.fragranceFamily} • {product.gender}
                            </span>
                            {product.collections?.map((col) => (
                                <Link
                                    key={col._id}
                                    to={`/shop?collection=${col.slug}`}
                                    className="px-2.5 py-0.5 rounded-full bg-surface-container-low border border-outline-variant text-[10px] font-medium uppercase tracking-wider text-on-surface-variant hover:border-champagne-gold"
                                >
                                    {col.name}
                                </Link>
                            ))}
                        </div>

                        <h1 className="font-display text-4xl sm:text-5xl font-semibold text-on-surface tracking-tight">
                            {product.name}
                        </h1>

                        {/* Rating Summary Link */}
                        <a
                            href="#reviews"
                            className="inline-flex items-center gap-2 text-xs text-on-surface-variant hover:text-on-surface w-fit mt-1"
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

                    {/* Active Variant Price & Stock */}
                    {activeVariant && (
                        <div className="py-4 border-y border-outline-variant/70 flex items-center justify-between gap-4">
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
                                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E6F4EE] text-[#0F3D33] text-xs font-semibold">
                                        <Check className="w-3.5 h-3.5" /> In Stock
                                    </span>
                                ) : activeVariant.stock > 0 ? (
                                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FEF3C7] text-[#92400E] text-xs font-semibold tabular-nums">
                                        Only {activeVariant.stock} left
                                    </span>
                                ) : (
                                    <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#FEE2E2] text-[#991B1B] text-xs font-semibold">
                                        Out of Stock
                                    </span>
                                )}
                            </div>
                        </div>
                    )}

                    {/* Description */}
                    <p className="text-sm sm:text-[15px] text-on-surface-variant leading-relaxed">
                        {product.description}
                    </p>

                    {/* Size / Variant Selector */}
                    {product.variants?.length > 0 && (
                        <div className="flex flex-col gap-2.5">
                            <span className="font-label text-xs font-semibold uppercase tracking-[0.14em] text-on-surface">
                                Select Bottle Size
                            </span>
                            <div className="flex flex-wrap gap-3">
                                {product.variants.map((variant) => {
                                    const selected = activeVariant && String(variant._id) === String(activeVariant._id);
                                    return (
                                        <button
                                            key={variant._id}
                                            type="button"
                                            onClick={() => setSelectedVariantId(variant._id)}
                                            className={`px-4 py-2.5 rounded-sm border text-left transition-all cursor-pointer ${
                                                selected
                                                    ? "bg-charcoal text-on-charcoal border-charcoal shadow-sm"
                                                    : "bg-surface-container-lowest text-on-surface border-outline-variant hover:border-champagne-gold"
                                            }`}
                                        >
                                            <span className="block font-label text-xs font-semibold uppercase tracking-wider">
                                                {variant.size}
                                            </span>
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

                    {/* Quantity + Add to Bag (or Notify Me when out of stock) + Wishlist */}
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
                        {activeVariant && activeVariant.stock > 0 && (
                            <div className="inline-flex items-center justify-between border border-outline-variant rounded-sm bg-surface-container-lowest px-2 py-1.5 sm:w-32">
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
                                className="flex-1 py-3.5 px-6 rounded-sm border border-champagne-gold bg-surface-container-lowest text-on-surface hover:bg-charcoal hover:text-on-charcoal hover:border-charcoal font-label text-xs font-semibold uppercase tracking-[0.16em] flex items-center justify-center gap-2 transition-colors cursor-pointer"
                            >
                                <Bell className="w-4 h-4 text-primary-text" />
                                <span>Notify Me</span>
                            </button>
                        ) : (
                            <button
                                type="button"
                                disabled={!activeVariant || addingToBag}
                                onClick={handleAddToBag}
                                className="flex-1 py-3.5 px-6 rounded-sm bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-50 font-label text-xs font-semibold uppercase tracking-[0.16em] flex items-center justify-center gap-2 transition-colors cursor-pointer"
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
                            className={`px-4 py-3.5 rounded-sm border transition-colors flex items-center justify-center cursor-pointer ${
                                isWishlisted
                                    ? "border-champagne-gold bg-champagne-gold/15 text-primary-text"
                                    : "border-outline-variant bg-surface-container-lowest text-on-surface hover:border-champagne-gold"
                            }`}
                        >
                            <Heart className={`w-4 h-4 ${isWishlisted ? "fill-champagne-gold text-champagne-gold" : ""}`} />
                        </button>
                    </div>

                    {bagFeedback && (
                        <p className="text-xs font-medium text-secondary">{bagFeedback}</p>
                    )}

                    {/* India Delivery & Payment Highlights */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-xl bg-surface-container-low border border-outline-variant/70 text-xs text-on-surface-variant">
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

                    {/* Fragrance Notes Pyramid */}
                    {(product.topNotes?.length > 0 ||
                        product.middleNotes?.length > 0 ||
                        product.baseNotes?.length > 0) && (
                        <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-6 flex flex-col gap-4">
                            <div className="flex items-center justify-between">
                                <span className="font-label text-[11px] font-semibold uppercase tracking-[0.2em] text-primary-text">
                                    Olfactory Architecture
                                </span>
                                <Sparkles className="w-4 h-4 text-champagne-gold" />
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-outline-variant/60">
                                {[
                                    { label: "Top Notes", subtitle: "First impression", notes: product.topNotes },
                                    { label: "Heart Notes", subtitle: "Core character", notes: product.middleNotes },
                                    { label: "Base Notes", subtitle: "Lasting dry-down", notes: product.baseNotes }
                                ].map((tier) => (
                                    <div key={tier.label} className="flex flex-col gap-2">
                                        <div>
                                            <p className="font-headline text-lg font-semibold text-on-surface">
                                                {tier.label}
                                            </p>
                                            <p className="text-[10px] text-on-surface-variant uppercase tracking-wider">
                                                {tier.subtitle}
                                            </p>
                                        </div>
                                        <div className="flex flex-wrap gap-1.5">
                                            {(tier.notes?.length ? tier.notes : ["Signature Blend"]).map((note) => (
                                                <span
                                                    key={note}
                                                    className="px-2.5 py-1 rounded-sm bg-surface-container-low border border-outline-variant/70 text-[11px] font-medium text-on-surface"
                                                >
                                                    {note}
                                                </span>
                                            ))}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </motion.div>
            </section>

            {/* Verified Buyer Reviews Section */}
            <section id="reviews" className="border-t border-outline-variant/70 bg-surface-container-low/50 py-14 lg:py-20">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10">
                    {/* Left: Summary & Write Review Form */}
                    <div className="lg:col-span-5 flex flex-col gap-6">
                        <div>
                            <span className="font-label text-[11px] font-semibold uppercase tracking-[0.22em] text-primary-text block mb-2">
                                Client Impressions
                            </span>
                            <h2 className="font-headline text-3xl sm:text-4xl font-semibold text-on-surface">
                                Verified Reviews
                            </h2>
                            <div className="flex items-center gap-3 mt-3">
                                <span className="font-headline text-4xl font-semibold text-on-surface tabular-nums">
                                    {avgRating > 0 ? avgRating.toFixed(1) : "—"}
                                </span>
                                <div>
                                    <div className="flex items-center gap-0.5">
                                        {[1, 2, 3, 4, 5].map((s) => (
                                            <Star
                                                key={s}
                                                className={`w-4 h-4 ${
                                                    s <= Math.round(avgRating)
                                                        ? "fill-champagne-gold text-champagne-gold"
                                                        : "text-outline-variant"
                                                }`}
                                            />
                                        ))}
                                    </div>
                                    <p className="text-xs text-on-surface-variant mt-0.5">
                                        Based on {totalReviews} verified {totalReviews === 1 ? "review" : "reviews"}
                                    </p>
                                </div>
                            </div>
                        </div>

                        <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-6 flex flex-col gap-4">
                            <h3 className="font-headline text-2xl font-semibold text-on-surface">
                                Share Your Experience
                            </h3>
                            <p className="text-xs text-on-surface-variant">
                                Reviews are open exclusively to verified customers whose order has been delivered.
                            </p>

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
                                    <div className="flex items-center gap-1.5">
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

                                {user ? (
                                    <button
                                        type="submit"
                                        disabled={submittingReview}
                                        className="py-3 px-5 rounded-sm bg-charcoal text-on-charcoal hover:bg-primary hover:text-on-primary disabled:opacity-50 font-label text-xs font-semibold uppercase tracking-[0.14em] transition-colors cursor-pointer"
                                    >
                                        {submittingReview ? "Publishing..." : "Submit Review"}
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
                    </div>

                    {/* Right: Reviews Feed */}
                    <div className="lg:col-span-7 flex flex-col gap-4">
                        {reviews.length === 0 ? (
                            <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-10 text-center flex flex-col items-center gap-2">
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
                                    className="bg-surface-container-lowest border border-outline-variant rounded-xl p-6 flex flex-col gap-3"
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
                                        &ldquo;{rev.comment}&rdquo;
                                    </p>

                                    <div className="flex items-center justify-between pt-2 border-t border-outline-variant/50 text-xs">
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
                                            src={rel.images?.[0] || heroBannerImg}
                                            alt={rel.name}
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
