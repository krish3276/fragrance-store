import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
    ChevronLeft,
    ChevronRight,
    Heart,
    RotateCcw,
    Search,
    ShoppingBag,
    SlidersHorizontal,
    Sparkles,
    X
} from "lucide-react";
import API, { formatPaise } from "../api/api";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import { useWishlist } from "../context/WishlistContext";
import heroBannerImg from "../assets/hero-banner.jpg";
import PriceDisplay from "../components/PriceDisplay";

const EASE_LUXURY = [0.22, 1, 0.36, 1];

const GENDERS = ["Men", "Women", "Unisex"];
const SCENT_FAMILIES = ["Woody", "Floral", "Oriental", "Fresh", "Musk", "Gourmand"];
const PRICE_RANGES = [
    { label: "Under ₹1,000", min: "", max: "99900" },
    { label: "₹1,000 – ₹2,000", min: "100000", max: "200000" },
    { label: "₹2,000 – ₹3,500", min: "200000", max: "350000" },
    { label: "Above ₹3,500", min: "350000", max: "" }
];
const SORT_OPTIONS = [
    { value: "newest", label: "Newest Arrivals" },
    { value: "price_asc", label: "Price: Low to High" },
    { value: "price_desc", label: "Price: High to Low" },
    { value: "name_asc", label: "Alphabetical (A–Z)" }
];

export default function ShopPage() {
    const location = useLocation();
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const { user } = useAuth();
    const { refreshCart, openDrawer } = useCart();
    const { products: wishlistProducts, refreshWishlist } = useWishlist();

    const [products, setProducts] = useState([]);
    const [meta, setMeta] = useState({ page: 1, limit: 12, total: 0, totalPages: 1 });
    const [categories, setCategories] = useState([]);
    const [collections, setCollections] = useState([]);
    const [loading, setLoading] = useState(true);
    const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
    const [addingId, setAddingId] = useState(null);
    const [selectedVariantByProduct, setSelectedVariantByProduct] = useState({});

    // Read filter state from URL query params
    const search = searchParams.get("search") || "";
    const category = searchParams.get("category") || "";
    const collection = searchParams.get("collection") || "";
    const gender = searchParams.get("gender") || "";
    const fragranceFamily = searchParams.get("fragranceFamily") || "";
    const minPrice = searchParams.get("minPrice") || "";
    const maxPrice = searchParams.get("maxPrice") || "";
    const sort = searchParams.get("sort") || "newest";
    const page = Math.max(1, Number(searchParams.get("page") || 1));

    const [searchInput, setSearchInput] = useState(search);

    useEffect(() => {
        setSearchInput(search);
    }, [search]);

    // Fetch categories & collections once for filter sidebar
    useEffect(() => {
        let mounted = true;
        Promise.allSettled([API.get("/categories"), API.get("/collections")]).then(
            ([catRes, colRes]) => {
                if (!mounted) return;
                if (catRes.status === "fulfilled") {
                    setCategories(catRes.value.data?.data?.categories || []);
                }
                if (colRes.status === "fulfilled") {
                    setCollections(colRes.value.data?.data?.collections || []);
                }
            }
        );
        return () => {
            mounted = false;
        };
    }, []);

    // Fetch products whenever URL filters/page change
    useEffect(() => {
        let mounted = true;
        setLoading(true);

        const params = new URLSearchParams();
        if (search) params.set("search", search);
        if (category) params.set("category", category);
        if (collection) params.set("collection", collection);
        if (gender) params.set("gender", gender);
        if (fragranceFamily) params.set("fragranceFamily", fragranceFamily);
        if (minPrice) params.set("minPrice", minPrice);
        if (maxPrice) params.set("maxPrice", maxPrice);
        params.set("sort", sort);
        params.set("page", String(page));
        params.set("limit", "12");

        API.get(`/products?${params.toString()}`)
            .then((res) => {
                if (!mounted) return;
                setProducts(res.data?.data?.products || []);
                setMeta(res.data?.meta || { page: 1, limit: 12, total: 0, totalPages: 1 });
            })
            .catch(() => {
                if (mounted) {
                    setProducts([]);
                    setMeta({ page: 1, limit: 12, total: 0, totalPages: 1 });
                }
            })
            .finally(() => {
                if (mounted) setLoading(false);
            });

        return () => {
            mounted = false;
        };
    }, [search, category, collection, gender, fragranceFamily, minPrice, maxPrice, sort, page]);

    const updateFilter = (updates, resetPage = true) => {
        const next = new URLSearchParams(searchParams);
        Object.entries(updates).forEach(([key, val]) => {
            if (val === "" || val == null) {
                next.delete(key);
            } else {
                next.set(key, String(val));
            }
        });
        if (resetPage) next.set("page", "1");
        setSearchParams(next);
    };

    const clearAllFilters = () => {
        setSearchInput("");
        setSearchParams(new URLSearchParams());
    };

    const handleSearchSubmit = (e) => {
        e.preventDefault();
        updateFilter({ search: searchInput.trim() });
    };

    const handlePageChange = (nextPage) => {
        updateFilter({ page: nextPage }, false);
        window.scrollTo({ top: 0, behavior: "smooth" });
    };

    const wishlistIds = useMemo(
        () => new Set(wishlistProducts.map((p) => String(p._id))),
        [wishlistProducts]
    );

    const handleToggleWishlist = async (productId) => {
        if (!user) {
            navigate("/login");
            return;
        }
        try {
            if (wishlistIds.has(String(productId))) {
                await API.delete(`/wishlist/${productId}`);
            } else {
                await API.post(`/wishlist/${productId}`);
            }
            await refreshWishlist();
        } catch {
            // Silent
        }
    };

    const handleAddToBag = async (product, variant) => {
        if (!user) {
            navigate("/login");
            return;
        }
        if (!variant || variant.stock < 1) return;

        setAddingId(product._id);
        try {
            await API.post("/cart/items", {
                productId: product._id,
                variantId: variant._id,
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

    const activeChips = useMemo(() => {
        const chips = [];
        if (search) chips.push({ key: "search", label: `Search: "${search}"`, clear: { search: "" } });
        if (gender) chips.push({ key: "gender", label: gender, clear: { gender: "" } });
        if (category) {
            const match = categories.find((c) => c.slug === category || c._id === category);
            chips.push({ key: "category", label: match?.name || category, clear: { category: "" } });
        }
        if (collection) {
            const match = collections.find((c) => c.slug === collection || c._id === collection);
            chips.push({ key: "collection", label: match?.name || collection, clear: { collection: "" } });
        }
        if (fragranceFamily) {
            chips.push({ key: "fragranceFamily", label: fragranceFamily, clear: { fragranceFamily: "" } });
        }
        if (minPrice || maxPrice) {
            const minLabel = minPrice ? formatPaise(Number(minPrice)) : "₹0";
            const maxLabel = maxPrice ? formatPaise(Number(maxPrice)) : "Any";
            chips.push({
                key: "price",
                label: `${minLabel} – ${maxLabel}`,
                clear: { minPrice: "", maxPrice: "" }
            });
        }
        return chips;
    }, [search, gender, category, collection, fragranceFamily, minPrice, maxPrice, categories, collections]);

    const pageTitle = useMemo(() => {
        if (collection) {
            const match = collections.find((c) => c.slug === collection);
            return match ? match.name : "Curated Collection";
        }
        if (gender) return `${gender}'s Fragrances`;
        if (fragranceFamily) return `${fragranceFamily} Editions`;
        if (location.pathname === "/collections") return "Aurelia Collections";
        return "The Fragrance Collection";
    }, [collection, gender, fragranceFamily, collections, location.pathname]);

    const renderFilterGroups = () => (
        <div className="flex flex-col gap-6">
            {/* Search inside sidebar */}
            <form onSubmit={handleSearchSubmit} className="relative">
                <Search className="w-4 h-4 text-outline absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                    type="text"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Search notes, names..."
                    className="w-full pl-9 pr-3 py-2.5 rounded-sm border border-outline-variant bg-surface text-xs text-on-surface placeholder:text-outline focus:outline-none focus:border-champagne-gold"
                />
            </form>

            {/* Gender */}
            <div className="border-t border-outline-variant/60 pt-5">
                <h3 className="font-label text-[11px] font-semibold uppercase tracking-[0.18em] text-on-surface mb-3">
                    Audience
                </h3>
                <div className="flex flex-wrap gap-2">
                    {GENDERS.map((g) => {
                        const active = gender === g;
                        return (
                            <button
                                key={g}
                                type="button"
                                onClick={() => updateFilter({ gender: active ? "" : g })}
                                className={`px-3 py-1.5 rounded-sm font-label text-[11px] font-medium uppercase tracking-wider border transition-colors cursor-pointer ${
                                    active
                                        ? "bg-charcoal text-gold-on-dark border-charcoal"
                                        : "bg-surface-container-lowest text-on-surface-variant border-outline-variant hover:border-champagne-gold"
                                }`}
                            >
                                {g}
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* Categories (Live from DB) */}
            {categories.length > 0 && (
                <div className="border-t border-outline-variant/60 pt-5">
                    <h3 className="font-label text-[11px] font-semibold uppercase tracking-[0.18em] text-on-surface mb-3">
                        Categories
                    </h3>
                    <div className="flex flex-col gap-2">
                        {categories.map((cat) => {
                            const active = category === cat.slug || category === cat._id;
                            return (
                                <button
                                    key={cat._id}
                                    type="button"
                                    onClick={() => updateFilter({ category: active ? "" : cat.slug })}
                                    className={`text-left text-xs py-1 flex items-center justify-between transition-colors cursor-pointer ${
                                        active
                                            ? "font-semibold text-primary-text"
                                            : "text-on-surface-variant hover:text-on-surface"
                                    }`}
                                >
                                    <span>{cat.name}</span>
                                    {active && <span className="w-1.5 h-1.5 rounded-full bg-champagne-gold" />}
                                </button>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* Collections (Live from DB) */}
            {collections.length > 0 && (
                <div className="border-t border-outline-variant/60 pt-5">
                    <h3 className="font-label text-[11px] font-semibold uppercase tracking-[0.18em] text-on-surface mb-3">
                        Collections
                    </h3>
                    <div className="flex flex-col gap-2">
                        {collections.map((col) => {
                            const active = collection === col.slug || collection === col._id;
                            return (
                                <button
                                    key={col._id}
                                    type="button"
                                    onClick={() => updateFilter({ collection: active ? "" : col.slug })}
                                    className={`text-left text-xs py-1 flex items-center justify-between transition-colors cursor-pointer ${
                                        active
                                            ? "font-semibold text-primary-text"
                                            : "text-on-surface-variant hover:text-on-surface"
                                    }`}
                                >
                                    <span>{col.name}</span>
                                    {active && <span className="w-1.5 h-1.5 rounded-full bg-champagne-gold" />}
                                </button>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* Scent Family */}
            <div className="border-t border-outline-variant/60 pt-5">
                <h3 className="font-label text-[11px] font-semibold uppercase tracking-[0.18em] text-on-surface mb-3">
                    Scent Family
                </h3>
                <div className="flex flex-wrap gap-2">
                    {SCENT_FAMILIES.map((family) => {
                        const active = fragranceFamily.toLowerCase() === family.toLowerCase();
                        return (
                            <button
                                key={family}
                                type="button"
                                onClick={() => updateFilter({ fragranceFamily: active ? "" : family })}
                                className={`px-3 py-1.5 rounded-sm text-[11px] font-medium border transition-colors cursor-pointer ${
                                    active
                                        ? "bg-primary text-on-primary border-primary"
                                        : "bg-surface-container-lowest text-on-surface-variant border-outline-variant hover:border-champagne-gold"
                                }`}
                            >
                                {family}
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* Price Range (INR) */}
            <div className="border-t border-outline-variant/60 pt-5">
                <h3 className="font-label text-[11px] font-semibold uppercase tracking-[0.18em] text-on-surface mb-3">
                    Price (INR)
                </h3>
                <div className="flex flex-col gap-2">
                    {PRICE_RANGES.map((range) => {
                        const active = minPrice === range.min && maxPrice === range.max;
                        return (
                            <button
                                key={range.label}
                                type="button"
                                onClick={() =>
                                    updateFilter(
                                        active
                                            ? { minPrice: "", maxPrice: "" }
                                            : { minPrice: range.min, maxPrice: range.max }
                                    )
                                }
                                className={`text-left text-xs py-1 flex items-center justify-between transition-colors cursor-pointer ${
                                    active
                                        ? "font-semibold text-primary-text"
                                        : "text-on-surface-variant hover:text-on-surface"
                                }`}
                            >
                                <span>{range.label}</span>
                                {active && <span className="w-1.5 h-1.5 rounded-full bg-champagne-gold" />}
                            </button>
                        );
                    })}
                </div>
            </div>

            {activeChips.length > 0 && (
                <button
                    type="button"
                    onClick={clearAllFilters}
                    className="w-full py-2.5 rounded-sm border border-outline-variant text-xs font-semibold uppercase tracking-wider text-on-surface hover:border-charcoal flex items-center justify-center gap-1.5 cursor-pointer"
                >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset All Filters</span>
                </button>
            )}
        </div>
    );

    const pageNumbers = useMemo(() => {
        const totalPages = meta.totalPages || 1;
        const pages = [];
        for (let i = 1; i <= totalPages; i += 1) {
            if (i === 1 || i === totalPages || (i >= page - 1 && i <= page + 1)) {
                pages.push(i);
            }
        }
        return pages;
    }, [meta.totalPages, page]);

    return (
        <div className="bg-surface text-on-surface min-h-screen">
            {/* Editorial Collection Header */}
            <section className="relative bg-surface-container-low border-b border-outline-variant/70 overflow-hidden">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16 flex flex-col md:flex-row md:items-end justify-between gap-6">
                    <motion.div
                        initial={{ opacity: 0, y: 16 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.65, ease: EASE_LUXURY }}
                        className="flex flex-col gap-2"
                    >
                        <div className="flex items-center gap-2 text-xs text-on-surface-variant">
                            <Link to="/" className="hover:text-on-surface transition-colors">
                                Home
                            </Link>
                            <span>/</span>
                            <span className="text-primary-text font-medium">Collection</span>
                        </div>

                        <div className="inline-flex items-center gap-2 text-primary-text mt-1">
                            <Sparkles className="w-3.5 h-3.5" />
                            <span className="font-label text-[10px] font-semibold uppercase tracking-[0.22em]">
                                Aurelia Atelier
                            </span>
                        </div>

                        <h1 className="font-display text-4xl sm:text-5xl font-semibold text-on-surface tracking-tight">
                            {pageTitle}
                        </h1>
                        <p className="text-xs sm:text-sm text-on-surface-variant max-w-xl">
                            Small-batch Indian Eau de Parfums and botanical extraits crafted for lasting sillage.
                        </p>
                    </motion.div>

                    <div className="text-xs text-on-surface-variant tabular-nums">
                        Showing <strong className="text-on-surface">{products.length}</strong> of{" "}
                        <strong className="text-on-surface">{meta.total}</strong> fragrances
                    </div>
                </div>
            </section>

            {/* Main Content */}
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
                {/* Top Toolbar: Mobile Filter Button, Active Chips & Sort */}
                <div className="flex flex-wrap items-center justify-between gap-4 pb-6 mb-8 border-b border-outline-variant/60">
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={() => setMobileFiltersOpen(true)}
                            className="lg:hidden inline-flex items-center gap-2 px-4 py-2 rounded-sm border border-outline-variant bg-surface-container-lowest text-xs font-semibold uppercase tracking-wider cursor-pointer"
                        >
                            <SlidersHorizontal className="w-3.5 h-3.5" />
                            <span>Filters</span>
                        </button>

                        {activeChips.map((chip) => (
                            <button
                                key={chip.key}
                                type="button"
                                onClick={() => updateFilter(chip.clear)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-container-lowest border border-champagne-gold/60 text-xs text-on-surface hover:bg-surface-container-low transition-colors cursor-pointer"
                            >
                                <span>{chip.label}</span>
                                <X className="w-3 h-3 text-on-surface-variant" />
                            </button>
                        ))}
                    </div>

                    <div className="flex items-center gap-2.5 ml-auto">
                        <label htmlFor="sort-select" className="text-xs text-on-surface-variant">
                            Sort by
                        </label>
                        <select
                            id="sort-select"
                            value={sort}
                            onChange={(e) => updateFilter({ sort: e.target.value })}
                            className="px-3.5 py-2 rounded-sm border border-outline-variant bg-surface-container-lowest text-xs font-medium text-on-surface focus:outline-none focus:border-champagne-gold cursor-pointer"
                        >
                            {SORT_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                </option>
                            ))}
                        </select>
                    </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                    {/* Desktop Sticky Sidebar */}
                    <aside className="hidden lg:block lg:col-span-3 sticky top-28 bg-surface-container-lowest border border-outline-variant/80 rounded-xl p-6">
                        {renderFilterGroups()}
                    </aside>

                    {/* Product Grid & Pagination */}
                    <div className="lg:col-span-9">
                        {loading ? (
                            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
                                {[0, 1, 2, 3, 4, 5].map((n) => (
                                    <div
                                        key={n}
                                        className="bg-surface-container-lowest border border-outline-variant/60 rounded-xl overflow-hidden animate-pulse"
                                    >
                                        <div className="aspect-[3/4] bg-surface-container-high" />
                                        <div className="p-5 flex flex-col gap-3">
                                            <div className="h-3 w-16 bg-surface-container-high rounded" />
                                            <div className="h-6 w-3/4 bg-surface-container-high rounded" />
                                            <div className="h-9 w-full bg-surface-container-high rounded mt-2" />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : products.length === 0 ? (
                            <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-12 text-center flex flex-col items-center gap-3">
                                <Sparkles className="w-7 h-7 text-primary-text" />
                                <h2 className="font-headline text-3xl font-semibold text-on-surface">
                                    No fragrances match these filters
                                </h2>
                                <p className="text-xs sm:text-sm text-on-surface-variant max-w-md">
                                    Try clearing one of your selected notes, price bounds, or categories to explore more scents.
                                </p>
                                <button
                                    type="button"
                                    onClick={clearAllFilters}
                                    className="mt-2 px-6 py-2.5 rounded-sm bg-charcoal text-on-charcoal hover:bg-primary hover:text-on-primary font-label text-xs font-semibold uppercase tracking-[0.14em] transition-colors cursor-pointer"
                                >
                                    Reset All Filters
                                </button>
                            </div>
                        ) : (
                            <>
                                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
                                    {products.map((product, idx) => {
                                        const variants = product.variants || [];
                                        const selectedVariantId = selectedVariantByProduct[product._id];
                                        const activeVariant =
                                            variants.find((v) => String(v._id) === String(selectedVariantId)) ||
                                            variants[0];
                                        const primaryImg = product.images?.[0] || heroBannerImg;
                                        const hoverImg = product.images?.[1];
                                        const isWishlisted = wishlistIds.has(String(product._id));

                                        return (
                                            <motion.article
                                                key={product._id}
                                                initial={{ opacity: 0, y: 18 }}
                                                animate={{ opacity: 1, y: 0 }}
                                                transition={{ duration: 0.45, delay: idx * 0.04, ease: EASE_LUXURY }}
                                                className="group bg-surface-container-lowest border border-outline-variant/85 hover:border-champagne-gold rounded-xl overflow-hidden flex flex-col justify-between transition-all duration-300 shadow-[0_8px_28px_-20px_rgba(27,27,27,0.18)]"
                                            >
                                                <div className="relative aspect-[3/4] bg-charcoal overflow-hidden">
                                                    <Link to={`/product/${product.slug}`} className="block w-full h-full">
                                                        <img
                                                            src={primaryImg}
                                                            alt={product.name}
                                                            onError={(e) => {
                                                                e.currentTarget.src = heroBannerImg;
                                                            }}
                                                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                                                        />
                                                        {hoverImg && (
                                                            <img
                                                                src={hoverImg}
                                                                alt={`${product.name} alternate`}
                                                                className="absolute inset-0 w-full h-full object-cover opacity-0 group-hover:opacity-100 transition-opacity duration-500"
                                                            />
                                                        )}
                                                    </Link>

                                                    <span className="absolute top-3 left-3 px-2.5 py-1 rounded-sm bg-charcoal/85 text-gold-on-dark font-label text-[10px] font-semibold uppercase tracking-[0.14em]">
                                                        {product.isFeatured ? "Signature" : product.gender}
                                                    </span>

                                                    <button
                                                        type="button"
                                                        onClick={() => handleToggleWishlist(product._id)}
                                                        aria-label="Toggle wishlist"
                                                        className="absolute top-3 right-3 w-9 h-9 rounded-full bg-charcoal/70 backdrop-blur-md text-on-charcoal hover:text-gold-on-dark flex items-center justify-center transition-colors cursor-pointer"
                                                    >
                                                        <Heart
                                                            className={`w-4 h-4 ${
                                                                isWishlisted ? "fill-champagne-gold text-champagne-gold" : ""
                                                            }`}
                                                        />
                                                    </button>
                                                </div>

                                                <div className="p-5 flex flex-col gap-3 flex-1 justify-between">
                                                    <div>
                                                        <div className="flex items-center justify-between gap-2">
                                                            <span className="font-label text-[10px] font-semibold uppercase tracking-[0.16em] text-primary-text">
                                                                {product.fragranceFamily}
                                                            </span>
                                                            <span className="text-[11px] text-on-surface-variant">
                                                                {product.gender}
                                                            </span>
                                                        </div>

                                                        <Link to={`/product/${product.slug}`}>
                                                            <h2 className="font-headline text-2xl font-semibold text-on-surface mt-0.5 group-hover:text-primary-text transition-colors">
                                                                {product.name}
                                                            </h2>
                                                        </Link>

                                                        {/* Quick Variant Size Selector */}
                                                        {variants.length > 0 && (
                                                            <div className="flex flex-wrap gap-1.5 mt-2.5">
                                                                {variants.map((v) => {
                                                                    const isSelected = activeVariant && String(v._id) === String(activeVariant._id);
                                                                    return (
                                                                        <button
                                                                            key={v._id}
                                                                            type="button"
                                                                            onClick={() =>
                                                                                setSelectedVariantByProduct((prev) => ({
                                                                                    ...prev,
                                                                                    [product._id]: v._id
                                                                                }))
                                                                            }
                                                                            className={`px-2.5 py-1 rounded-sm font-label text-[10px] font-semibold uppercase tracking-wider border transition-colors cursor-pointer ${
                                                                                isSelected
                                                                                    ? "bg-charcoal text-gold-on-dark border-charcoal"
                                                                                    : "bg-surface-container-low text-on-surface-variant border-outline-variant hover:border-champagne-gold"
                                                                            }`}
                                                                        >
                                                                            {v.size}
                                                                        </button>
                                                                    );
                                                                })}
                                                            </div>
                                                        )}
                                                    </div>

                                                    <div className="flex flex-col gap-3 pt-2 border-t border-outline-variant/50">
                                                        {activeVariant && (
                                                            <div className="flex items-center justify-between gap-2">
                                                                <PriceDisplay
                                                                    price={activeVariant.price}
                                                                    compareAtPrice={product.compareAtPrice}
                                                                    size="md"
                                                                />
                                                                <span className="text-[11px] text-on-surface-variant shrink-0">
                                                                    {activeVariant.stock > 0
                                                                        ? `${activeVariant.stock} in stock`
                                                                        : "Sold out"}
                                                                </span>
                                                            </div>
                                                        )}

                                                        <button
                                                            type="button"
                                                            disabled={
                                                                !activeVariant ||
                                                                activeVariant.stock < 1 ||
                                                                addingId === product._id
                                                            }
                                                            onClick={() => handleAddToBag(product, activeVariant)}
                                                            className="w-full py-2.5 px-4 rounded-sm bg-charcoal text-on-charcoal hover:bg-primary hover:text-on-primary disabled:opacity-45 font-label text-xs font-semibold uppercase tracking-[0.14em] flex items-center justify-center gap-2 transition-colors cursor-pointer"
                                                        >
                                                            <ShoppingBag className="w-3.5 h-3.5" />
                                                            <span>
                                                                {!activeVariant || activeVariant.stock < 1
                                                                    ? "Out of Stock"
                                                                    : addingId === product._id
                                                                      ? "Adding..."
                                                                      : "Add to Bag"}
                                                            </span>
                                                        </button>
                                                    </div>
                                                </div>
                                            </motion.article>
                                        );
                                    })}
                                </div>

                                {/* Classic Pagination */}
                                {meta.totalPages > 1 && (
                                    <nav
                                        aria-label="Collection pagination"
                                        className="mt-12 pt-8 border-t border-outline-variant/60 flex items-center justify-center gap-2"
                                    >
                                        <button
                                            type="button"
                                            disabled={page <= 1}
                                            onClick={() => handlePageChange(page - 1)}
                                            aria-label="Previous page"
                                            className="w-10 h-10 rounded-sm border border-outline-variant bg-surface-container-lowest flex items-center justify-center text-on-surface hover:border-champagne-gold disabled:opacity-40 cursor-pointer"
                                        >
                                            <ChevronLeft className="w-4 h-4" />
                                        </button>

                                        {pageNumbers.map((num, idx) => {
                                            const prev = pageNumbers[idx - 1];
                                            const showEllipsis = prev && num - prev > 1;
                                            return (
                                                <div key={num} className="flex items-center gap-2">
                                                    {showEllipsis && (
                                                        <span className="px-1 text-xs text-on-surface-variant">…</span>
                                                    )}
                                                    <button
                                                        type="button"
                                                        onClick={() => handlePageChange(num)}
                                                        className={`w-10 h-10 rounded-sm font-label text-xs font-semibold tabular-nums border transition-colors cursor-pointer ${
                                                            num === page
                                                                ? "bg-charcoal text-gold-on-dark border-charcoal"
                                                                : "bg-surface-container-lowest text-on-surface border-outline-variant hover:border-champagne-gold"
                                                        }`}
                                                    >
                                                        {num}
                                                    </button>
                                                </div>
                                            );
                                        })}

                                        <button
                                            type="button"
                                            disabled={page >= meta.totalPages}
                                            onClick={() => handlePageChange(page + 1)}
                                            aria-label="Next page"
                                            className="w-10 h-10 rounded-sm border border-outline-variant bg-surface-container-lowest flex items-center justify-center text-on-surface hover:border-champagne-gold disabled:opacity-40 cursor-pointer"
                                        >
                                            <ChevronRight className="w-4 h-4" />
                                        </button>
                                    </nav>
                                )}
                            </>
                        )}
                    </div>
                </div>
            </div>

            {/* Mobile Filter Drawer */}
            <AnimatePresence>
                {mobileFiltersOpen && (
                    <div className="fixed inset-0 z-50 lg:hidden flex">
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            onClick={() => setMobileFiltersOpen(false)}
                            className="fixed inset-0 bg-charcoal/55 backdrop-blur-xs"
                        />
                        <motion.aside
                            initial={{ x: "-100%" }}
                            animate={{ x: 0 }}
                            exit={{ x: "-100%" }}
                            transition={{ type: "spring", stiffness: 320, damping: 32 }}
                            className="relative z-10 w-80 max-w-[85vw] bg-surface h-full overflow-y-auto p-6 border-r border-outline-variant shadow-2xl"
                        >
                            <div className="flex items-center justify-between pb-4 mb-5 border-b border-outline-variant">
                                <span className="font-headline text-2xl font-semibold">Filters</span>
                                <button
                                    type="button"
                                    onClick={() => setMobileFiltersOpen(false)}
                                    aria-label="Close filters"
                                    className="p-1.5 text-on-surface-variant hover:text-on-surface cursor-pointer"
                                >
                                    <X className="w-5 h-5" />
                                </button>
                            </div>
                            {renderFilterGroups()}
                        </motion.aside>
                    </div>
                )}
            </AnimatePresence>
        </div>
    );
}
