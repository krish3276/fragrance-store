import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { optimizeCloudinaryUrl } from "../utils/imageUrl";
import { motion, useScroll, useTransform } from "framer-motion";
import {
    ArrowRight,
    Award,
    BadgeCheck,
    Bell,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    Droplets,
    Heart,
    Leaf,
    MapPin,
    ShieldCheck,
    ShoppingBag,
    Sparkles,
    Star,
    Timer,
    Tv
} from "lucide-react";
import API, { formatPaise } from "../api/api";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import { useWishlist } from "../context/WishlistContext";
import heroBannerImg from "../assets/hero-banner.jpg";
import atelierCraftImg from "../assets/atelier-craft.jpg";
import discoverySetImg from "../assets/discovery-set.jpg";
import PriceDisplay from "../components/PriceDisplay";
import NotifyMeModal from "../components/NotifyMeModal";

const EASE_LUXURY = [0.22, 1, 0.36, 1];

const DUMMY_IMAGES = {
    offer1: "https://m.media-amazon.com/images/I/91nCraJ+cUL.jpg",
    offer2: discoverySetImg,
    cat1: "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRuvfNMsiekyzaIdY6wQ6yQf1xTB3AS0om_Z0Z4mVK8mD-S9gmHxwPEfKk3&s=10",
    cat2: "https://encrypted-tbn1.gstatic.com/shopping?q=tbn:ANd9GcS38k-ki0IZKOaO11fwq1yHRsrjC1a_BbzFT9Ba3Tse-oBF5qvqw5bGNKbobjq67I2vdznH1TbK4KnIeSQ3dii4x05Co_ynz1xyx3jsMHV8WpiTaF3vCGkhOA",
    cat3: "https://luxaro.co.uk/cdn/shop/files/citrusy-fresh-style-designer-inspired-perfumes-luxaro-orange-lemon-elemi.jpg?v=1769199229&width=1024mily",
    cat4: "https://assets.myntassets.com/w_412,q_50,,dpr_3,fl_progressive,f_webp/assets/images/2026/OCTOBER/29/f34d55eceb2142e7a2bd59a18feda378.jpg",
    cat5: "blob:https://gemini.google.com/8dc444e8-8efc-4105-89dc-cc4941e2f65f",
    cat6: "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTypaSwN9ikxPALDJJTGNnAuBmQkvzab585n_3WjGfaCg&s=10",
    discovery: "https://encrypted-tbn1.gstatic.com/shopping?q=tbn:ANd9GcS38k-ki0IZKOaO11fwq1yHRsrjC1a_BbzFT9Ba3Tse-oBF5qvqw5bGNKbobjq67I2vdznH1TbK4KnIeSQ3dii4x05Co_ynz1xyx3jsMHV8WpiTaF3vCGkhOA",
    boutique: "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQnLhWvnXNX9ExN7gF3FOnUELD3uU_DslB3xrkQ02z-Ew&s=10",
    rev1: "https://plus.unsplash.com/premium_photo-1679106770086-f4355693be1b?w=600&auto=format&fit=crop&q=60&ixlib=rb-4.1.0&ixid=NHwxMjA3fDA%3D",
    rev2: "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcS2FLjQmKhaGdYyKsKF0qLBxq-fwk1O4LJa8a37c8zu8A&s=10",
    rev3: "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcSIaHuZpQWEBbFEcgS-9h2v-486bvX6GoeskRVWsLqtFQ&s=10",
    rev4: "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTrCikEEb8KbzhJRr9dRmpt3Ra2bwNoAUO2J7Zp3p8NUg&s=10"
};

const CATEGORY_FALLBACK_IMAGES = [
    DUMMY_IMAGES.cat2,
    DUMMY_IMAGES.cat2,
    DUMMY_IMAGES.cat2
];

const DUMMY_BESTSELLERS = [
    {
        _id: "preview-1",
        isPreview: true,
        name: "Royal Oud",
        slug: "royal-oud",
        gender: "Unisex",
        fragranceFamily: "Woody",
        rating: "4.9",
        reviewsCount: "2,410",
        badge: "Best Seller",
        tags: ["Extrait", "Unisex", "50ml"],
        images: [DUMMY_IMAGES.cat1, DUMMY_IMAGES.cat4],
        variants: [{ _id: "pv-1", size: "50ml", price: 149900, stock: 25 }],
        compareAtPrice: 199900
    },
    {
        _id: "preview-2",
        isPreview: true,
        name: "Midnight Amber",
        slug: "midnight-amber",
        gender: "Unisex",
        fragranceFamily: "Oriental",
        rating: "4.8",
        reviewsCount: "1,860",
        badge: "Best Seller",
        tags: ["Long Lasting", "Saffron", "50ml"],
        images: [DUMMY_IMAGES.offer1, DUMMY_IMAGES.cat2],
        variants: [{ _id: "pv-2", size: "50ml", price: 179900, stock: 20 }],
        compareAtPrice: 229900
    },
    {
        _id: "preview-3",
        isPreview: true,
        name: "Gulab-e-Khas",
        slug: "gulab-e-khas",
        gender: "Women",
        fragranceFamily: "Floral",
        rating: "4.8",
        reviewsCount: "1,340",
        badge: "New Arrival",
        tags: ["Damask Rose", "Mogra", "50ml"],
        images: [DUMMY_IMAGES.cat6, DUMMY_IMAGES.offer2],
        variants: [{ _id: "pv-3", size: "50ml", price: 129900, stock: 18 }],
        compareAtPrice: 169900
    },
    {
        _id: "preview-4",
        isPreview: true,
        name: "Cedar & Bergamot",
        slug: "cedar-bergamot",
        gender: "Men",
        fragranceFamily: "Fresh",
        rating: "4.7",
        reviewsCount: "980",
        badge: "Best Seller",
        tags: ["Everyday", "Crisp Citrus", "50ml"],
        images: [DUMMY_IMAGES.cat3, DUMMY_IMAGES.cat5],
        variants: [{ _id: "pv-4", size: "50ml", price: 119900, stock: 30 }],
        compareAtPrice: 159900
    }
];

const SCENT_FAMILIES = [
    { label: "Oud", query: "Woody", image: DUMMY_IMAGES.cat4 },
    { label: "Musk", query: "Musk", image: DUMMY_IMAGES.cat5 },
    { label: "Rose & Floral", query: "Floral", image: DUMMY_IMAGES.cat6 },
    { label: "Sandalwood", query: "Woody", image: DUMMY_IMAGES.cat1 },
    { label: "Amber & Spice", query: "Oriental", image: DUMMY_IMAGES.offer1 },
    { label: "Fresh & Citrus", query: "Fresh", image: DUMMY_IMAGES.cat3 }
];

export default function HomePage() {
    const navigate = useNavigate();
    const { user } = useAuth();
    const { refreshCart, openDrawer } = useCart();
    const { products: wishlistProducts, refreshWishlist } = useWishlist();

    const heroRef = useRef(null);
    const { scrollYProgress } = useScroll({
        target: heroRef,
        offset: ["start start", "end start"]
    });
    const heroImageY = useTransform(scrollYProgress, [0, 1], ["0%", "18%"]);
    const heroImageScale = useTransform(scrollYProgress, [0, 1], [1.03, 1.14]);
    const heroContentOpacity = useTransform(scrollYProgress, [0, 0.8], [1, 0.25]);

    const [liveProducts, setLiveProducts] = useState([]);
    const [productsLoading, setProductsLoading] = useState(true);
    const [liveCategories, setLiveCategories] = useState([]);
    const [categoriesLoading, setCategoriesLoading] = useState(true);
    const [liveReviews, setLiveReviews] = useState([]);
    const [reviewsLoading, setReviewsLoading] = useState(true);
    const [heroBanners, setHeroBanners] = useState([]);
    const [promotionalOffers, setPromotionalOffers] = useState([]);
    const [discoveryContent, setDiscoveryContent] = useState(null);
    const [discoveryProduct, setDiscoveryProduct] = useState(null);
    const [currentSlide, setCurrentSlide] = useState(0);
    const [contentLoading, setContentLoading] = useState(true);
    const [isBannerPaused, setIsBannerPaused] = useState(false);
    const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
    const [addingId, setAddingId] = useState(null);
    const [notifyTarget, setNotifyTarget] = useState(null);
    const [newsletterEmail, setNewsletterEmail] = useState("");
    const [newsletterState, setNewsletterState] = useState({ loading: false, success: "", error: "" });

    useEffect(() => {
        if (typeof window === "undefined" || !window.matchMedia) return;
        const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
        setPrefersReducedMotion(mq.matches);
        const onChange = (e) => setPrefersReducedMotion(e.matches);
        mq.addEventListener?.("change", onChange);
        return () => mq.removeEventListener?.("change", onChange);
    }, []);

    useEffect(() => {
        let mounted = true;
        Promise.allSettled([
            API.get("/products?isFeatured=true&limit=4"),
            API.get("/products?limit=4"),
            API.get("/categories"),
            API.get("/content"),
            API.get("/products/atelier-discovery-set"),
            API.get("/reviews/featured?limit=4")
        ]).then(([featuredRes, allProdRes, catRes, contentRes, discoveryProdRes, reviewsRes]) => {
            if (!mounted) return;
            const featured =
                featuredRes.status === "fulfilled" ? featuredRes.value.data?.data?.products || [] : [];
            const fallbackProds =
                allProdRes.status === "fulfilled" ? allProdRes.value.data?.data?.products || [] : [];
            setLiveProducts(featured.length > 0 ? featured : fallbackProds);
            setProductsLoading(false);

            if (catRes.status === "fulfilled") {
                setLiveCategories(catRes.value.data?.data?.categories || []);
            }
            setCategoriesLoading(false);
            if (contentRes.status === "fulfilled") {
                const content = contentRes.value.data?.data?.content;
                const banners = (content?.heroBanners || [])
                    .filter((b) => b && b.isActive !== false && (b.title || b.image))
                    .sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));
                setHeroBanners(banners);
                setCurrentSlide(0);
                const offers = (content?.promotionalOffers || [])
                    .filter((o) => o && o.isActive !== false && o.title && o.image)
                    .sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));
                setPromotionalOffers(offers);
                if (content?.featuredSections?.discovery) {
                    setDiscoveryContent(content.featuredSections.discovery);
                }
            }
            if (discoveryProdRes.status === "fulfilled") {
                setDiscoveryProduct(discoveryProdRes.value.data?.data?.product || null);
            }
            if (reviewsRes.status === "fulfilled") {
                setLiveReviews(reviewsRes.value.data?.data?.reviews || []);
            }
            setReviewsLoading(false);
            setContentLoading(false);
        });
        return () => {
            mounted = false;
        };
    }, []);

    useEffect(() => {
        if (heroBanners.length <= 1 || isBannerPaused || prefersReducedMotion) return;
        const timer = window.setInterval(() => {
            setCurrentSlide((prev) => (prev + 1) % heroBanners.length);
        }, 6000);
        return () => window.clearInterval(timer);
    }, [heroBanners.length, isBannerPaused, prefersReducedMotion]);

    const activeBanner = heroBanners.length > 0 ? heroBanners[currentSlide % heroBanners.length] : null;
    const goToPrevSlide = () => {
        if (heroBanners.length <= 1) return;
        setCurrentSlide((prev) => (prev - 1 + heroBanners.length) % heroBanners.length);
    };
    const goToNextSlide = () => {
        if (heroBanners.length <= 1) return;
        setCurrentSlide((prev) => (prev + 1) % heroBanners.length);
    };

    const wishlistIds = new Set(wishlistProducts.map((p) => String(p._id)));

    const handleAddToBag = async (product) => {
        if (product.isPreview) {
            navigate("/shop");
            return;
        }
        if (!user) {
            navigate("/login");
            return;
        }
        const firstVariant = product.variants?.[0];
        if (!firstVariant) return;

        setAddingId(product._id);
        try {
            await API.post("/cart/items", {
                productId: product._id,
                variantId: firstVariant._id,
                quantity: 1
            });
            await refreshCart();
            openDrawer();
        } catch {
            navigate(`/product/${product.slug}`);
        } finally {
            setAddingId(null);
        }
    };

    const handleToggleWishlist = async (product) => {
        if (product.isPreview) {
            navigate("/shop");
            return;
        }
        if (!user) {
            navigate("/login");
            return;
        }
        try {
            if (wishlistIds.has(String(product._id))) {
                await API.delete(`/wishlist/${product._id}`);
            } else {
                await API.post(`/wishlist/${product._id}`);
            }
            await refreshWishlist();
        } catch {
            // Silent
        }
    };

    const handleNewsletterSubmit = async (e) => {
        e.preventDefault();
        if (!newsletterEmail.trim()) return;
        setNewsletterState({ loading: true, success: "", error: "" });
        try {
            await API.post("/newsletter/subscribe", { email: newsletterEmail.trim() });
            setNewsletterEmail("");
            setNewsletterState({
                loading: false,
                success: "Welcome to the Inner Circle. Watch your inbox for private releases.",
                error: ""
            });
        } catch (err) {
            setNewsletterState({
                loading: false,
                success: "",
                error: err.response?.data?.message || "Could not subscribe right now."
            });
        }
    };

    // Show live products first; pad with dummy showcase cards if fewer than 4 exist in DB
    const displayProducts =
        liveProducts.length >= 4
            ? liveProducts.slice(0, 4)
            : [...liveProducts, ...DUMMY_BESTSELLERS.slice(0, 4 - liveProducts.length)];

    const displayCategories = liveCategories.map((c, idx) => ({
        name: c.name,
        slug: c.slug,
        description: c.description || "Curated small-batch fragrance category",
        image: c.image || CATEGORY_FALLBACK_IMAGES[idx % CATEGORY_FALLBACK_IMAGES.length],
        to: `/shop?category=${c.slug}`
    }));

    return (
        <div className="overflow-x-hidden">
            {/* 1. BRIGHT SUNLIT PARALLAX HERO */}
            <section
                ref={heroRef}
                aria-roledescription={heroBanners.length > 1 ? "carousel" : undefined}
                aria-label={heroBanners.length > 1 ? "Featured fragrance banners" : undefined}
                tabIndex={heroBanners.length > 1 ? 0 : undefined}
                onMouseEnter={() => setIsBannerPaused(true)}
                onMouseLeave={() => setIsBannerPaused(false)}
                onFocus={() => setIsBannerPaused(true)}
                onBlur={() => setIsBannerPaused(false)}
                onKeyDown={(e) => {
                    if (heroBanners.length <= 1) return;
                    if (e.key === "ArrowLeft") {
                        e.preventDefault();
                        goToPrevSlide();
                    } else if (e.key === "ArrowRight") {
                        e.preventDefault();
                        goToNextSlide();
                    }
                }}
                className="relative min-h-[620px] lg:min-h-[86vh] flex items-center bg-surface overflow-hidden focus:outline-none"
            >
                <motion.div
                    style={{ y: heroImageY, scale: heroImageScale }}
                    className="absolute inset-0 will-change-transform"
                >
                    {contentLoading ? (
                        <div className="w-full h-full bg-surface-container-low animate-pulse" />
                    ) : (
                        <img
                            key={activeBanner?._id || activeBanner?.image || "default-hero"}
                            src={optimizeCloudinaryUrl(activeBanner?.image, { width: 1600 }) || heroBannerImg}
                            alt={activeBanner?.title || "Aurelia sunlit crystal Eau de Parfum bottle on warm travertine"}
                            fetchPriority="high"
                            decoding="async"
                            onError={(e) => {
                                if (e.currentTarget.dataset.fallbackApplied) return;
                                e.currentTarget.dataset.fallbackApplied = "true";
                                e.currentTarget.src = heroBannerImg;
                            }}
                            className="w-full h-full object-cover object-center"
                        />
                    )}
                </motion.div>

                <motion.div
                    style={{ opacity: heroContentOpacity }}
                    className="relative z-10 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-20 lg:py-24 grid grid-cols-1 lg:grid-cols-12 items-end gap-12"
                >
                    <div className="lg:col-span-7 flex flex-col gap-5">
                        {contentLoading ? (
                            <div className="flex flex-col gap-4 max-w-xl animate-pulse">
                                <div className="h-7 w-56 rounded-full bg-charcoal/10" />
                                <div className="h-14 w-full rounded-sm bg-charcoal/10" />
                                <div className="h-14 w-4/5 rounded-sm bg-charcoal/10" />
                                <div className="h-5 w-3/4 rounded-sm bg-charcoal/10 mt-1" />
                                <div className="flex gap-4 pt-2">
                                    <div className="h-12 w-44 rounded-sm bg-charcoal/15" />
                                    <div className="h-12 w-40 rounded-sm bg-charcoal/10" />
                                </div>
                            </div>
                        ) : (
                            <>
                                <motion.div
                                    initial={{ opacity: 0, y: 16 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    transition={{ duration: 0.7, ease: EASE_LUXURY }}
                                    className="inline-flex items-center gap-2 w-fit px-3.5 py-1.5 rounded-full border border-champagne-gold/45 bg-surface-container-lowest/80 backdrop-blur-md shadow-xs"
                                >
                                    <Sparkles className="w-3.5 h-3.5 text-primary-text" />
                                    <span className="font-label text-[10px] font-semibold uppercase tracking-[0.22em] text-primary-text">
                                        Small-Batch Extrait de Parfum • India
                                    </span>
                                </motion.div>

                                <motion.h1
                                    key={`title-${activeBanner?._id || currentSlide}`}
                                    initial={{ opacity: 0, y: 24 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    transition={{ duration: 0.85, delay: 0.12, ease: EASE_LUXURY }}
                                    className="font-display text-4xl sm:text-5xl lg:text-[64px] lg:leading-[1.08] font-semibold text-on-surface tracking-[-0.02em]"
                                >
                                    {activeBanner?.title ? (
                                        activeBanner.title
                                    ) : (
                                        <>
                                            Perfume is invisible{" "}
                                            <span className="italic font-normal text-transparent bg-clip-text bg-gradient-to-r from-[#8C6B23] via-champagne-gold to-[#705318] animate-gold-shimmer px-0.5">
                                                signature
                                            </span>
                                            <br />
                                            you leave behind...
                                        </>
                                    )}
                                </motion.h1>

                                <motion.p
                                    key={`sub-${activeBanner?._id || currentSlide}`}
                                    initial={{ opacity: 0, y: 20 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    transition={{ duration: 0.85, delay: 0.24, ease: EASE_LUXURY }}
                                    className="font-body text-sm sm:text-base text-on-surface/80 max-w-lg leading-relaxed"
                                >
                                    {activeBanner?.subtitle ||
                                        "Sunlit jasmine, Kashmiri saffron, and aged Indian woods blended in small batches for enduring 8+ hour sillage."}
                                </motion.p>

                                <motion.div
                                    initial={{ opacity: 0, y: 20 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    transition={{ duration: 0.85, delay: 0.36, ease: EASE_LUXURY }}
                                    className="flex flex-wrap items-center gap-4 pt-2"
                                >
                                    {/^https?:\/\//i.test(activeBanner?.ctaLink || "") ? (
                                        <a
                                            href={activeBanner.ctaLink}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="group inline-flex items-center gap-2.5 px-7 py-3.5 rounded-sm bg-charcoal text-on-charcoal hover:bg-primary hover:text-on-primary font-label text-xs font-semibold uppercase tracking-[0.16em] shadow-[0_12px_30px_-10px_rgba(27,27,27,0.35)] transition-all duration-200"
                                        >
                                            <span>{activeBanner?.ctaText || "Explore Fragrances"}</span>
                                            <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                                        </a>
                                    ) : (
                                        <Link
                                            to={activeBanner?.ctaLink || "/shop"}
                                            className="group inline-flex items-center gap-2.5 px-7 py-3.5 rounded-sm bg-charcoal text-on-charcoal hover:bg-primary hover:text-on-primary font-label text-xs font-semibold uppercase tracking-[0.16em] shadow-[0_12px_30px_-10px_rgba(27,27,27,0.35)] transition-all duration-200"
                                        >
                                            <span>{activeBanner?.ctaText || "Explore Fragrances"}</span>
                                            <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                                        </Link>
                                    )}
                                    <Link
                                        to="/shop?collection=luxury-oud"
                                        className="inline-flex items-center gap-2 px-7 py-3.5 rounded-sm border border-charcoal/40 bg-surface-container-lowest/70 text-on-surface hover:bg-charcoal hover:text-on-charcoal font-label text-xs font-semibold uppercase tracking-[0.16em] backdrop-blur-xs transition-all duration-200"
                                    >
                                        Shop Oud Reserve
                                    </Link>
                                </motion.div>
                            </>
                        )}
                    </div>
                </motion.div>

                {heroBanners.length > 1 && (
                    <>
                        <button
                            type="button"
                            onClick={goToPrevSlide}
                            aria-label="Previous banner"
                            className="hidden md:flex absolute left-4 lg:left-6 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-surface-container-lowest/80 hover:bg-charcoal hover:text-on-charcoal text-on-surface border border-outline-variant/70 items-center justify-center backdrop-blur-sm transition-colors cursor-pointer"
                        >
                            <ChevronLeft className="w-5 h-5" />
                        </button>
                        <button
                            type="button"
                            onClick={goToNextSlide}
                            aria-label="Next banner"
                            className="hidden md:flex absolute right-4 lg:right-6 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-surface-container-lowest/80 hover:bg-charcoal hover:text-on-charcoal text-on-surface border border-outline-variant/70 items-center justify-center backdrop-blur-sm transition-colors cursor-pointer"
                        >
                            <ChevronRight className="w-5 h-5" />
                        </button>
                        <div
                            className="absolute bottom-16 md:bottom-6 right-4 sm:right-8 z-20 flex items-center gap-2.5 bg-surface-container-lowest/80 backdrop-blur-sm px-3 py-1.5 rounded-full border border-outline-variant/60"
                            role="group"
                            aria-label="Banner slide controls"
                        >
                            <button
                                type="button"
                                onClick={goToPrevSlide}
                                aria-label="Previous banner"
                                className="md:hidden text-on-surface hover:text-primary-text p-0.5 cursor-pointer"
                            >
                                <ChevronLeft className="w-4 h-4" />
                            </button>
                            <div className="flex items-center gap-1.5">
                                {heroBanners.map((b, idx) => (
                                    <button
                                        key={b._id || idx}
                                        type="button"
                                        onClick={() => setCurrentSlide(idx)}
                                        aria-label={`Go to slide ${idx + 1}`}
                                        aria-current={idx === currentSlide ? "true" : undefined}
                                        className={`h-2 rounded-full transition-all cursor-pointer ${idx === currentSlide
                                            ? "w-6 bg-charcoal"
                                            : "w-2 bg-charcoal/30 hover:bg-charcoal/55"
                                            }`}
                                    />
                                ))}
                            </div>
                            <button
                                type="button"
                                onClick={goToNextSlide}
                                aria-label="Next banner"
                                className="md:hidden text-on-surface hover:text-primary-text p-0.5 cursor-pointer"
                            >
                                <ChevronRight className="w-4 h-4" />
                            </button>
                        </div>
                    </>
                )}

                <a
                    href="#offers"
                    aria-label="Scroll to offers"
                    className="absolute bottom-6 left-1/2 -translate-x-1/2 z-10 text-on-surface-variant hover:text-on-surface flex flex-col items-center gap-1 transition-colors"
                >
                    <span className="font-label text-[9px] uppercase tracking-[0.26em]">Scroll</span>
                    <motion.div
                        animate={{ y: [0, 5, 0] }}
                        transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
                    >
                        <ChevronDown className="w-4 h-4" />
                    </motion.div>
                </a>
            </section>

            {/* 2. INFINITE LUXURY MARQUEE */}
            <div className="bg-charcoal text-gold-on-dark/90 border-y border-champagne-gold/25 py-3.5 overflow-hidden">
                <div className="animate-marquee">
                    {[0, 1].map((dup) => (
                        <div key={dup} className="flex items-center gap-10 pr-10 font-label text-[11px] uppercase tracking-[0.24em] whitespace-nowrap">
                            <span>Extrait &amp; Eau de Parfum</span>
                            <span className="text-champagne-gold">✦</span>
                            <span>8+ Hour Skin Longevity</span>
                            <span className="text-champagne-gold">✦</span>
                            <span>Free Pan-India Delivery Above ₹999</span>
                            <span className="text-champagne-gold">✦</span>
                            <span>100% Vegan &amp; Cruelty Free</span>
                            <span className="text-champagne-gold">✦</span>
                            <span>Cash on Delivery &amp; Razorpay UPI</span>
                            <span className="text-champagne-gold">✦</span>
                        </div>
                    ))}
                </div>
            </div>

            {/* 3. DYNAMIC PROMOTIONAL OFFERS STRIP */}
            {contentLoading ? (
                <section id="offers" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 animate-pulse">
                        {[0, 1].map((i) => (
                            <div
                                key={i}
                                className="h-[220px] bg-surface-container-lowest border border-outline-variant rounded-sm"
                            />
                        ))}
                    </div>
                </section>
            ) : promotionalOffers.length > 0 ? (
                <section id="offers" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
                    <div
                        className={
                            promotionalOffers.length === 1
                                ? "grid grid-cols-1 max-w-3xl mx-auto gap-6"
                                : "grid grid-cols-1 md:grid-cols-2 gap-6"
                        }
                    >
                        {promotionalOffers.map((offer, idx) => {
                            const ctaHref = offer.ctaLink || "/shop";
                            const isExternal = /^https?:\/\//i.test(ctaHref);
                            return (
                                <motion.article
                                    key={offer._id || `${offer.title}-${idx}`}
                                    initial={{ opacity: 0, y: 24 }}
                                    whileInView={{ opacity: 1, y: 0 }}
                                    viewport={{ once: true, amount: 0.2 }}
                                    transition={{ duration: 0.65, delay: idx * 0.1, ease: EASE_LUXURY }}
                                    className="group bg-surface-container-lowest border border-outline-variant hover:border-champagne-gold rounded-sm overflow-hidden grid grid-cols-12 items-center transition-colors duration-200"
                                >
                                    <div className="col-span-7 p-6 sm:p-8 flex flex-col items-start gap-2.5">
                                        {offer.eyebrow && (
                                            <span className="font-label text-[10px] font-semibold uppercase tracking-[0.2em] text-primary-text">
                                                {offer.eyebrow}
                                            </span>
                                        )}
                                        <h2 className="font-headline text-2xl sm:text-[28px] leading-snug font-semibold text-on-surface tabular-nums">
                                            {offer.title}
                                        </h2>
                                        <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
                                            {offer.description}
                                        </p>
                                        {isExternal ? (
                                            <a
                                                href={ctaHref}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="mt-2 inline-flex items-center gap-2 px-6 py-3 rounded-sm bg-primary text-on-primary hover:bg-primary-hover font-label text-xs font-semibold uppercase tracking-[0.14em] transition-colors"
                                            >
                                                <span>{offer.ctaText || "Explore"}</span>
                                                <ArrowRight className="w-3.5 h-3.5" />
                                            </a>
                                        ) : (
                                            <Link
                                                to={ctaHref}
                                                className="mt-2 inline-flex items-center gap-2 px-6 py-3 rounded-sm bg-primary text-on-primary hover:bg-primary-hover font-label text-xs font-semibold uppercase tracking-[0.14em] transition-colors"
                                            >
                                                <span>{offer.ctaText || "Explore"}</span>
                                                <ArrowRight className="w-3.5 h-3.5" />
                                            </Link>
                                        )}
                                    </div>
                                    <div className="col-span-5 h-full min-h-[220px] overflow-hidden bg-charcoal">
                                        <picture className="block w-full h-full">
                                            {offer.mobileImage && (
                                                <source
                                                    media="(max-width: 639px)"
                                                    srcSet={offer.mobileImage}
                                                />
                                            )}
                                            <img
                                                src={optimizeCloudinaryUrl(offer.image, { width: 900 })}
                                                alt={offer.title}
                                                loading="lazy"
                                                decoding="async"
                                                onError={(e) => {
                                                    if (e.currentTarget.dataset.fallbackApplied) return;
                                                    e.currentTarget.dataset.fallbackApplied = "true";
                                                    e.currentTarget.src = atelierCraftImg;
                                                }}
                                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                                            />
                                        </picture>
                                    </div>
                                </motion.article>
                            );
                        })}
                    </div>
                </section>
            ) : null}

            {/* 4. SHOP BY CATEGORY (6-CARD 4:3 IMAGE GRID — STITCH SECTION 3) */}
            <section id="categories" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 border-t border-outline-variant/60">
                <motion.div
                    initial={{ opacity: 0, y: 18 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.2 }}
                    transition={{ duration: 0.65, ease: EASE_LUXURY }}
                    className="flex items-end justify-between mb-8"
                >
                    <div>
                        <span className="font-label text-[11px] font-semibold uppercase tracking-[0.22em] text-primary-text block mb-2">
                            Collections
                        </span>
                        <h2 className="font-headline text-3xl sm:text-4xl lg:text-[44px] font-semibold text-on-surface">
                            Shop by Category
                        </h2>
                    </div>
                    <Link
                        to="/shop"
                        className="font-label text-xs font-semibold uppercase tracking-[0.16em] text-primary-text hover:text-on-surface transition-colors"
                    >
                        View All →
                    </Link>
                </motion.div>

                {categoriesLoading ? (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                        {[0, 1, 2].map((n) => (
                            <div
                                key={n}
                                className="bg-surface-container-lowest border border-outline-variant/60 rounded-sm overflow-hidden animate-pulse"
                            >
                                <div className="aspect-[4/3] bg-surface-container-high" />
                                <div className="p-5 space-y-2">
                                    <div className="h-6 w-2/3 bg-surface-container-high rounded" />
                                    <div className="h-3 w-full bg-surface-container-high rounded" />
                                </div>
                            </div>
                        ))}
                    </div>
                ) : displayCategories.length === 0 ? (
                    <div className="bg-surface-container-lowest border border-outline-variant rounded-sm p-8 text-center">
                        <p className="text-sm text-on-surface-variant">
                            Explore all fragrances in our curated shop.
                        </p>
                        <Link
                            to="/shop"
                            className="inline-block mt-3 px-6 py-2.5 rounded-sm bg-charcoal text-on-charcoal text-xs font-semibold uppercase tracking-[0.14em]"
                        >
                            Browse Shop
                        </Link>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                        {displayCategories.map((cat, idx) => (
                            <motion.div
                                key={cat.slug || cat.name}
                                initial={{ opacity: 0, y: 22 }}
                                whileInView={{ opacity: 1, y: 0 }}
                                viewport={{ once: true, amount: 0.15 }}
                                transition={{ duration: 0.55, delay: idx * 0.06, ease: EASE_LUXURY }}
                            >
                                <Link
                                    to={cat.to}
                                    className="group h-full bg-surface-container-lowest border border-outline-variant hover:border-champagne-gold rounded-sm overflow-hidden flex flex-col transition-colors"
                                >
                                    <div className="aspect-[4/3] overflow-hidden bg-charcoal">
                                        <img
                                            src={optimizeCloudinaryUrl(cat.image, { width: 700 })}
                                            alt={cat.name}
                                            loading="lazy"
                                            decoding="async"
                                            onError={(e) => {
                                                e.currentTarget.src = heroBannerImg;
                                            }}
                                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                                        />
                                    </div>
                                    <div className="p-5 flex flex-col gap-1">
                                        <h3 className="font-headline text-xl sm:text-2xl font-semibold text-on-surface group-hover:text-primary-text transition-colors">
                                            {cat.name}
                                        </h3>
                                        <p className="text-xs text-on-surface-variant line-clamp-2">
                                            {cat.description}
                                        </p>
                                    </div>
                                </Link>
                            </motion.div>
                        ))}
                    </div>
                )}
            </section>

            {/* 5. BEST SELLERS (4-COLUMN WITH HOVER IMAGE SWAP — STITCH SECTION 4) */}
            <section id="bestsellers" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 border-t border-outline-variant/60">
                <motion.div
                    initial={{ opacity: 0, y: 18 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.2 }}
                    transition={{ duration: 0.65, ease: EASE_LUXURY }}
                    className="flex items-end justify-between mb-8"
                >
                    <div>
                        <span className="font-label text-[11px] font-semibold uppercase tracking-[0.22em] text-primary-text block mb-2">
                            Most Loved
                        </span>
                        <h2 className="font-headline text-3xl sm:text-4xl lg:text-[44px] font-semibold text-on-surface">
                            Best Sellers
                        </h2>
                    </div>
                    <Link
                        to="/shop"
                        className="font-label text-xs font-semibold uppercase tracking-[0.16em] text-primary-text hover:text-on-surface transition-colors"
                    >
                        Shop All →
                    </Link>
                </motion.div>

                {productsLoading ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                        {[0, 1, 2, 3].map((i) => (
                            <div
                                key={i}
                                className="bg-surface-container-lowest border border-outline-variant rounded-sm overflow-hidden animate-pulse"
                            >
                                <div className="aspect-[3/4] bg-surface-container-low" />
                                <div className="p-4 space-y-2.5">
                                    <div className="h-4 w-3/4 bg-surface-container-low rounded-sm" />
                                    <div className="h-3 w-1/2 bg-surface-container-low rounded-sm" />
                                    <div className="h-9 w-full bg-surface-container-low rounded-sm mt-2" />
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 items-stretch">
                        {displayProducts.map((product, idx) => {
                            const primaryVariant = product.variants?.[0];
                            const primaryImage =
                                product.images?.[0] ||
                                (product.isPreview ? DUMMY_BESTSELLERS[idx % DUMMY_BESTSELLERS.length].images[0] : heroBannerImg);
                            const hoverImage =
                                product.images?.[1] ||
                                (product.isPreview ? DUMMY_BESTSELLERS[idx % DUMMY_BESTSELLERS.length].images[1] : null);
                            const isWishlisted = wishlistIds.has(String(product._id));
                            const tags = product.tags || [product.fragranceFamily, product.gender, primaryVariant?.size].filter(Boolean);

                            return (
                                <motion.article
                                    key={product._id}
                                    initial={{ opacity: 0, y: 24 }}
                                    whileInView={{ opacity: 1, y: 0 }}
                                    viewport={{ once: true, amount: 0.15 }}
                                    transition={{ duration: 0.6, delay: idx * 0.08, ease: EASE_LUXURY }}
                                    className="group bg-surface-container-lowest border border-outline-variant hover:border-champagne-gold rounded-sm overflow-hidden flex flex-col justify-between transition-colors"
                                >
                                    <div className="relative aspect-[3/4] bg-charcoal overflow-hidden">
                                        <Link to={product.isPreview ? "/shop" : `/product/${product.slug}`} className="block w-full h-full">
                                            <img
                                                src={optimizeCloudinaryUrl(primaryImage, { width: 600 })}
                                                alt={product.name}
                                                loading="lazy"
                                                decoding="async"
                                                onError={(e) => {
                                                    e.currentTarget.src = heroBannerImg;
                                                }}
                                                className="w-full h-full object-cover transition-opacity duration-500"
                                            />
                                            {hoverImage && (
                                                <img
                                                    src={optimizeCloudinaryUrl(hoverImage, { width: 600 })}
                                                    alt={`${product.name} detail`}
                                                    loading="lazy"
                                                    decoding="async"
                                                    className="absolute inset-0 w-full h-full object-cover opacity-0 group-hover:opacity-100 transition-opacity duration-500"
                                                />
                                            )}
                                        </Link>

                                        <span className="absolute top-3 left-3 px-2.5 py-1 rounded-sm bg-charcoal text-gold-on-dark font-label text-[10px] font-semibold uppercase tracking-[0.14em]">
                                            {product.badge || (product.isFeatured ? "Best Seller" : product.gender)}
                                        </span>

                                        <button
                                            type="button"
                                            onClick={() => handleToggleWishlist(product)}
                                            aria-label="Toggle wishlist"
                                            className="absolute top-3 right-3 w-9 h-9 rounded-full bg-charcoal/70 backdrop-blur-md text-on-charcoal hover:text-gold-on-dark flex items-center justify-center transition-colors cursor-pointer"
                                        >
                                            <Heart className={`w-4 h-4 ${isWishlisted ? "fill-champagne-gold text-champagne-gold" : ""}`} />
                                        </button>
                                    </div>

                                    <div className="p-4 flex flex-col gap-3 flex-1 justify-between">
                                        <div className="flex flex-col gap-2">
                                            <div className="flex items-center gap-1 text-xs tabular-nums">
                                                <Star className="w-3.5 h-3.5 fill-champagne-gold text-champagne-gold" />
                                                <span className="font-medium text-on-surface">{product.rating || "4.8"}</span>
                                                <span className="text-on-surface-variant">({product.reviewsCount || "120+"})</span>
                                            </div>

                                            <Link to={product.isPreview ? "/shop" : `/product/${product.slug}`}>
                                                <h3 className="font-headline text-2xl font-semibold text-on-surface group-hover:text-primary-text transition-colors">
                                                    {product.name}
                                                </h3>
                                            </Link>

                                            <div className="flex flex-wrap gap-1.5">
                                                {tags.slice(0, 3).map((tag) => (
                                                    <span
                                                        key={tag}
                                                        className="px-2 py-0.5 rounded-sm bg-surface-container-low border border-outline-variant font-label text-[10px] uppercase tracking-wider text-on-surface-variant"
                                                    >
                                                        {tag}
                                                    </span>
                                                ))}
                                            </div>
                                        </div>

                                        <div className="flex flex-col gap-3 pt-2">
                                            {primaryVariant && (
                                                <div className="flex items-center justify-between gap-2">
                                                    <PriceDisplay
                                                        price={primaryVariant.price}
                                                        compareAtPrice={product.compareAtPrice}
                                                        size="md"
                                                    />
                                                    <span className="font-label text-[10px] font-semibold uppercase text-primary-text">
                                                        {primaryVariant.size}
                                                    </span>
                                                </div>
                                            )}

                                            {primaryVariant && primaryVariant.stock < 1 ? (
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setNotifyTarget({
                                                            product,
                                                            variant: primaryVariant
                                                        })
                                                    }
                                                    className="w-full py-2.5 px-4 rounded-sm border border-champagne-gold bg-surface-container-lowest text-on-surface hover:bg-charcoal hover:text-on-charcoal hover:border-charcoal font-label text-xs font-semibold uppercase tracking-[0.14em] flex items-center justify-center gap-2 transition-colors cursor-pointer"
                                                >
                                                    <Bell className="w-3.5 h-3.5 text-primary-text" />
                                                    <span>Notify Me</span>
                                                </button>
                                            ) : (
                                                <button
                                                    type="button"
                                                    disabled={!primaryVariant || addingId === product._id}
                                                    onClick={() => handleAddToBag(product)}
                                                    className="w-full py-2.5 px-4 rounded-sm bg-charcoal text-on-charcoal hover:bg-primary hover:text-on-primary disabled:opacity-50 font-label text-xs font-semibold uppercase tracking-[0.14em] flex items-center justify-center gap-2 transition-colors cursor-pointer"
                                                >
                                                    <ShoppingBag className="w-3.5 h-3.5" />
                                                    <span>
                                                        {!primaryVariant
                                                            ? "Unavailable"
                                                            : addingId === product._id
                                                                ? "Adding..."
                                                                : "Add to Bag"}
                                                    </span>
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                </motion.article>
                            );
                        })}
                    </div>
                )}
            </section>

            {/* 6. SHOP BY SCENT FAMILY (6 SQUARE IMAGE TILES — STITCH SECTION 5) */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 border-t border-outline-variant/60">
                <motion.div
                    initial={{ opacity: 0, y: 18 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.2 }}
                    transition={{ duration: 0.65, ease: EASE_LUXURY }}
                    className="mb-8"
                >
                    <span className="font-label text-[11px] font-semibold uppercase tracking-[0.22em] text-primary-text block mb-2">
                        Olfactory Notes
                    </span>
                    <h2 className="font-headline text-3xl sm:text-4xl lg:text-[44px] font-semibold text-on-surface">
                        Shop by Scent Family
                    </h2>
                </motion.div>

                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
                    {SCENT_FAMILIES.map((family, idx) => (
                        <motion.div
                            key={family.label}
                            initial={{ opacity: 0, y: 18 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            viewport={{ once: true, amount: 0.15 }}
                            transition={{ duration: 0.5, delay: idx * 0.05, ease: EASE_LUXURY }}
                        >
                            <Link
                                to={`/shop?fragranceFamily=${encodeURIComponent(family.query)}`}
                                className="group relative block aspect-square rounded-sm overflow-hidden border border-outline-variant bg-charcoal"
                            >
                                <img
                                    src={optimizeCloudinaryUrl(family.image, { width: 600 })}
                                    alt={family.label}
                                    loading="lazy"
                                    decoding="async"
                                    onError={(e) => {
                                        e.currentTarget.src = atelierCraftImg;
                                    }}
                                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                                />
                                <div className="absolute inset-0 bg-gradient-to-t from-charcoal/85 via-charcoal/20 to-transparent" />
                                <span className="absolute bottom-3 left-3 right-3 font-headline text-xl font-semibold text-on-charcoal">
                                    {family.label}
                                </span>
                            </Link>
                        </motion.div>
                    ))}
                </div>
            </section>

            {/* 7. WHY CHOOSE US (TRUST STRIP — STITCH SECTION 6) */}
            <section className="bg-surface-container-low border-y border-outline-variant py-10">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="grid grid-cols-2 md:grid-cols-5 gap-6 text-center">
                        {[
                            { icon: Award, label: "Small-Batch Quality" },
                            { icon: Timer, label: "Long Lasting 8+ Hrs" },
                            { icon: ShieldCheck, label: "Dermatologically Tested" },
                            { icon: Leaf, label: "100% Vegan" },
                            { icon: Sparkles, label: "Cruelty Free" }
                        ].map(({ icon: Icon, label }, idx) => (
                            <div
                                key={label}
                                className={`flex flex-col items-center gap-2 ${idx === 4 ? "col-span-2 md:col-span-1" : ""}`}
                            >
                                <Icon className="w-7 h-7 text-primary-text" />
                                <span className="font-label text-xs font-semibold uppercase tracking-[0.12em] text-on-surface">
                                    {label}
                                </span>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            {/* 8. DEEP EMERALD DISCOVERY & GIFT SETS (STITCH SECTION 7) */}
            <section id="discovery" className="bg-secondary text-on-secondary py-16 lg:py-24">
                {contentLoading ? (
                    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center animate-pulse">
                        <div className="lg:col-span-6 aspect-[4/3] rounded-sm bg-charcoal/40 border border-champagne-gold/20" />
                        <div className="lg:col-span-6 flex flex-col gap-4">
                            <div className="h-3 w-44 bg-charcoal/40 rounded-sm" />
                            <div className="h-10 w-3/4 bg-charcoal/40 rounded-sm" />
                            <div className="h-4 w-full max-w-lg bg-charcoal/40 rounded-sm" />
                            <div className="h-4 w-2/3 max-w-lg bg-charcoal/40 rounded-sm" />
                            <div className="h-20 w-full bg-charcoal/40 rounded-sm mt-2" />
                            <div className="h-11 w-44 bg-charcoal/40 rounded-sm mt-1" />
                        </div>
                    </div>
                ) : (
                    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
                        <motion.div
                            initial={{ opacity: 0, scale: 0.96 }}
                            whileInView={{ opacity: 1, scale: 1 }}
                            viewport={{ once: true, amount: 0.25 }}
                            transition={{ duration: 0.8, ease: EASE_LUXURY }}
                            className="lg:col-span-6 overflow-hidden rounded-sm border border-champagne-gold/30"
                        >
                            <img
                                src={optimizeCloudinaryUrl(discoveryContent?.image, { width: 900 }) || DUMMY_IMAGES.discovery}
                                alt={discoveryContent?.title || "Aurelia Discovery Set gift box"}
                                loading="lazy"
                                decoding="async"
                                onError={(e) => {
                                    if (e.currentTarget.dataset.fallbackApplied) return;
                                    e.currentTarget.dataset.fallbackApplied = "true";
                                    e.currentTarget.src = atelierCraftImg;
                                }}
                                className="w-full h-full object-cover aspect-[4/3]"
                            />
                        </motion.div>

                        <motion.div
                            initial={{ opacity: 0, x: 24 }}
                            whileInView={{ opacity: 1, x: 0 }}
                            viewport={{ once: true, amount: 0.25 }}
                            transition={{ duration: 0.8, ease: EASE_LUXURY }}
                            className="lg:col-span-6 flex flex-col items-start gap-5"
                        >
                            <span className="font-label text-[11px] font-semibold uppercase tracking-[0.22em] text-gold-on-dark">
                                {discoveryContent?.eyebrow || "Experience Before You Commit"}
                            </span>
                            <h2 className="font-headline text-3xl sm:text-4xl lg:text-[44px] font-semibold leading-tight">
                                {discoveryContent?.title || "Try before you commit"}
                            </h2>
                            <p className="text-sm sm:text-base text-on-secondary/85 max-w-lg leading-relaxed">
                                {discoveryContent?.description ||
                                    "Explore signature Aurelia Eau de Parfum blends from the comfort of home. Each discovery box includes a ₹299 voucher toward your next full-size bottle."}
                            </p>

                            <div className="w-full bg-charcoal/40 border border-champagne-gold/40 rounded-sm p-5 flex items-center justify-between gap-4">
                                <div>
                                    <h3 className="font-headline text-xl sm:text-2xl font-semibold text-on-secondary">
                                        {discoveryContent?.cardTitle ||
                                            discoveryProduct?.name ||
                                            "Discovery Set (5 Luxury Vials)"}
                                    </h3>
                                    <p className="text-xs text-gold-on-dark tabular-nums mt-0.5">
                                        {discoveryContent?.cardSubtitle ||
                                            (discoveryProduct?.variants?.[0]
                                                ? `${discoveryProduct.variants[0].size} Eau de Parfum Sprays • ${formatPaise(discoveryProduct.variants[0].price)}`
                                                : "5 × 2ml Eau de Parfum Sprays • ₹499")}
                                    </p>
                                </div>
                                <Link
                                    to={discoveryContent?.primaryCtaLink || "/product/atelier-discovery-set"}
                                    className="px-4 py-2.5 rounded-sm bg-primary text-on-primary hover:bg-primary-hover font-label text-xs font-semibold uppercase tracking-[0.14em] shrink-0 transition-colors"
                                >
                                    {discoveryContent?.primaryCtaText || "Explore Set"}
                                </Link>
                            </div>

                            <Link
                                to={discoveryContent?.secondaryCtaLink || "/shop?category=gift-sets"}
                                className="mt-1 inline-flex items-center gap-2 px-7 py-3.5 rounded-sm bg-primary text-on-primary hover:bg-primary-hover font-label text-xs font-semibold uppercase tracking-[0.14em] transition-colors"
                            >
                                <span>{discoveryContent?.secondaryCtaText || "Shop Gift Sets"}</span>
                                <ArrowRight className="w-4 h-4" />
                            </Link>
                        </motion.div>
                    </div>
                )}
            </section>

            {/* 9. BRAND STORY (STITCH SECTION 8) */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-24">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
                    <motion.div
                        initial={{ opacity: 0, x: -24 }}
                        whileInView={{ opacity: 1, x: 0 }}
                        viewport={{ once: true, amount: 0.25 }}
                        transition={{ duration: 0.8, ease: EASE_LUXURY }}
                        className="lg:col-span-6 flex flex-col items-start gap-5"
                    >
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-sm bg-charcoal text-gold-on-dark">
                            <Tv className="w-4 h-4" />
                            <span className="font-label text-[10px] font-semibold uppercase tracking-[0.18em]">
                                Handcrafted in India
                            </span>
                        </div>
                        <h2 className="font-headline text-3xl sm:text-4xl lg:text-[44px] font-semibold text-on-surface leading-tight">
                            Rooted in Indian Heritage, Crafted for Today
                        </h2>
                        <p className="text-sm sm:text-base text-on-surface-variant leading-relaxed">
                            Aurelia began with a simple conviction: Indian botanicals deserve the refinement of fine French perfumery without synthetic harshness or inflated luxury markups.
                        </p>
                        <p className="text-sm text-on-surface-variant leading-relaxed">
                            Every batch is macerated for depth and bottled in small runs for enduring 8+ hour sillage suited to warm Indian weather.
                        </p>
                        <Link
                            to="/shop"
                            className="font-label text-xs font-semibold uppercase tracking-[0.16em] text-primary-text hover:text-on-surface border-b border-champagne-gold pb-1 transition-colors"
                        >
                            Read Our Craft Story →
                        </Link>
                    </motion.div>

                    <motion.div
                        initial={{ opacity: 0, scale: 0.96 }}
                        whileInView={{ opacity: 1, scale: 1 }}
                        viewport={{ once: true, amount: 0.25 }}
                        transition={{ duration: 0.8, ease: EASE_LUXURY }}
                        className="lg:col-span-6 overflow-hidden rounded-sm border border-outline-variant"
                    >
                        <img
                            src={atelierCraftImg}
                            alt="Aurelia perfumery atelier with saffron, oud, and amber"
                            loading="lazy"
                            decoding="async"
                            className="w-full h-full object-cover aspect-[4/3]"
                        />
                    </motion.div>
                </div>
            </section>

            {/* 10. CUSTOMER REVIEWS — LOVED ACROSS INDIA (STITCH SECTION 9) */}
            <section className="bg-surface-container-low border-y border-outline-variant py-14">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <motion.div
                        initial={{ opacity: 0, y: 16 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true, amount: 0.2 }}
                        transition={{ duration: 0.65, ease: EASE_LUXURY }}
                        className="text-center max-w-2xl mx-auto mb-10"
                    >
                        <span className="font-label text-[11px] font-semibold uppercase tracking-[0.22em] text-primary-text block mb-2">
                            Community
                        </span>
                        <h2 className="font-headline text-3xl sm:text-4xl lg:text-[44px] font-semibold text-on-surface">
                            Loved Across India
                        </h2>
                    </motion.div>

                    {reviewsLoading ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                            {[0, 1, 2, 3].map((idx) => (
                                <div
                                    key={idx}
                                    className="bg-surface-container-lowest border border-outline-variant rounded-sm overflow-hidden animate-pulse"
                                >
                                    <div className="aspect-square bg-surface-container-high" />
                                    <div className="p-4 space-y-2.5">
                                        <div className="h-3 w-20 bg-surface-container-high rounded" />
                                        <div className="h-10 w-full bg-surface-container-high rounded" />
                                        <div className="h-3 w-24 bg-surface-container-high rounded" />
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : liveReviews.length === 0 ? (
                        <div className="bg-surface-container-lowest border border-outline-variant rounded-sm p-10 text-center max-w-xl mx-auto">
                            <Star className="w-6 h-6 text-champagne-gold mx-auto mb-2" />
                            <p className="font-headline text-2xl font-semibold text-on-surface">
                                Verified Reviews Coming Soon
                            </p>
                            <p className="text-xs sm:text-sm text-on-surface-variant mt-1">
                                Once your order is delivered, share your fragrance impression and photos on any product page.
                            </p>
                            <Link
                                to="/shop"
                                className="inline-block mt-4 px-6 py-2.5 rounded-sm bg-charcoal text-on-charcoal hover:bg-primary hover:text-on-primary text-xs font-semibold uppercase tracking-[0.14em] transition-colors"
                            >
                                Explore Fragrances
                            </Link>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 items-stretch">
                            {liveReviews.map((rev, idx) => {
                                const cardImage =
                                    optimizeCloudinaryUrl(
                                        rev.images?.[0] || rev.product?.images?.[0],
                                        { width: 600 }
                                    ) || heroBannerImg;
                                const reviewerName = rev.user?.name || "Aurelia Client";
                                const productSlug = rev.product?.slug;
                                const productName = rev.product?.name || "Aurelia Fragrance";

                                return (
                                    <motion.article
                                        key={rev._id || idx}
                                        initial={{ opacity: 0, y: 20 }}
                                        whileInView={{ opacity: 1, y: 0 }}
                                        viewport={{ once: true, amount: 0.15 }}
                                        transition={{ duration: 0.55, delay: idx * 0.08, ease: EASE_LUXURY }}
                                        className="bg-surface-container-lowest border border-outline-variant rounded-sm overflow-hidden flex flex-col"
                                    >
                                        <div className="aspect-square overflow-hidden bg-charcoal">
                                            <img
                                                src={cardImage}
                                                alt={`${productName} review by ${reviewerName}`}
                                                loading="lazy"
                                                decoding="async"
                                                onError={(e) => {
                                                    e.currentTarget.src = heroBannerImg;
                                                }}
                                                className="w-full h-full object-cover"
                                            />
                                        </div>
                                        <div className="p-4 flex flex-col gap-2.5 flex-1 justify-between">
                                            <div>
                                                <div className="flex items-center gap-0.5 text-champagne-gold mb-1.5">
                                                    {[1, 2, 3, 4, 5].map((s) => (
                                                        <Star
                                                            key={s}
                                                            className={`w-3.5 h-3.5 ${
                                                                s <= (rev.rating || 5)
                                                                    ? "fill-champagne-gold text-champagne-gold"
                                                                    : "text-outline-variant"
                                                            }`}
                                                        />
                                                    ))}
                                                </div>
                                                <p className="text-xs text-on-surface-variant leading-relaxed line-clamp-4">
                                                    &ldquo;{rev.comment}&rdquo;
                                                </p>
                                            </div>
                                            <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-outline-variant/50">
                                                <div className="min-w-0">
                                                    <span className="text-xs font-semibold text-on-surface block truncate">
                                                        {reviewerName}
                                                    </span>
                                                    {productSlug ? (
                                                        <Link
                                                            to={`/product/${productSlug}`}
                                                            className="text-[10px] text-primary-text hover:underline block truncate"
                                                        >
                                                            {productName}
                                                        </Link>
                                                    ) : (
                                                        <span className="text-[10px] text-on-surface-variant block truncate">
                                                            {productName}
                                                        </span>
                                                    )}
                                                </div>
                                                {rev.isVerifiedPurchase && (
                                                    <span className="inline-flex items-center gap-1 font-label text-[10px] font-semibold uppercase text-secondary shrink-0">
                                                        <BadgeCheck className="w-3.5 h-3.5" /> Verified
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </motion.article>
                                );
                            })}
                        </div>
                    )}
                </div>
            </section>

            {/* 11. FLAGSHIP BOUTIQUES BANNER (STITCH SECTION 10) */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
                <div className="bg-surface-container-lowest border border-outline-variant rounded-sm overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-center">
                    <div className="lg:col-span-5 p-8 lg:p-12 flex flex-col items-start gap-4">
                        <span className="font-label text-[10px] font-semibold uppercase tracking-[0.22em] text-primary-text">
                            Flagship Boutiques
                        </span>
                        <h2 className="font-headline text-3xl sm:text-4xl font-semibold text-on-surface">
                            Experience Aurelia in Person
                        </h2>
                        <p className="text-sm text-on-surface-variant leading-relaxed">
                            Explore bespoke fragrance layering across Mumbai, New Delhi, Bengaluru, and Hyderabad.
                        </p>
                        <Link
                            to="/contact"
                            className="mt-2 inline-flex items-center gap-2 px-6 py-3 rounded-sm bg-charcoal text-on-charcoal hover:bg-primary hover:text-on-primary font-label text-xs font-semibold uppercase tracking-[0.14em] transition-colors"
                        >
                            <MapPin className="w-4 h-4" />
                            <span>Contact Concierge</span>
                        </Link>
                    </div>
                    <div className="lg:col-span-7 h-full min-h-[260px] bg-charcoal">
                        <img
                            src={DUMMY_IMAGES.boutique}
                            alt="Aurelia luxury boutique interior"
                            loading="lazy"
                            decoding="async"
                            onError={(e) => {
                                e.currentTarget.src = heroBannerImg;
                            }}
                            className="w-full h-full object-cover"
                        />
                    </div>
                </div>
            </section>

            {/* 12. INNER CIRCLE NEWSLETTER (STITCH SECTION 11) */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 border-t border-outline-variant/60">
                <motion.div
                    initial={{ opacity: 0, y: 18 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.3 }}
                    transition={{ duration: 0.7, ease: EASE_LUXURY }}
                    className="max-w-xl mx-auto text-center flex flex-col items-center gap-3"
                >
                    <Droplets className="w-5 h-5 text-primary-text" />
                    <span className="font-label text-[11px] font-semibold uppercase tracking-[0.22em] text-primary-text">
                        The Inner Circle
                    </span>
                    <h2 className="font-headline text-3xl sm:text-4xl font-semibold text-on-surface">
                        Join the inner circle, get 10% off your first order
                    </h2>

                    <form onSubmit={handleNewsletterSubmit} className="w-full flex flex-col sm:flex-row gap-3 mt-3">
                        <input
                            type="email"
                            required
                            value={newsletterEmail}
                            onChange={(e) => setNewsletterEmail(e.target.value)}
                            placeholder="Enter your email address"
                            aria-label="Email address"
                            className="flex-1 px-4 py-3 rounded-sm bg-surface-container-lowest border border-outline-variant text-sm text-on-surface placeholder:text-outline focus:outline-none focus:border-champagne-gold focus:ring-1 focus:ring-champagne-gold"
                        />
                        <button
                            type="submit"
                            disabled={newsletterState.loading}
                            className="px-7 py-3 rounded-sm bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-60 font-label text-xs font-semibold uppercase tracking-[0.14em] transition-colors cursor-pointer"
                        >
                            {newsletterState.loading ? "Joining..." : "Subscribe"}
                        </button>
                    </form>

                    {newsletterState.success && (
                        <p className="text-xs font-medium text-secondary mt-1">{newsletterState.success}</p>
                    )}
                    {newsletterState.error && (
                        <p className="text-xs font-medium text-[#991B1B] mt-1">{newsletterState.error}</p>
                    )}
                </motion.div>
            </section>

            <NotifyMeModal
                open={Boolean(notifyTarget)}
                product={notifyTarget?.product}
                variant={notifyTarget?.variant}
                onClose={() => setNotifyTarget(null)}
            />
        </div>
    );
}
