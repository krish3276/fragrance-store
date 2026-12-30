import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import {
    Bell,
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
import ShopFilterSidebar from "../components/ShopFilterSidebar";
import PriceDisplay from "../components/PriceDisplay";
import ProductRating from "../components/ProductRating";
import NotifyMeModal from "../components/NotifyMeModal";
import heroBannerImg from "../assets/hero-banner.jpg";
import { optimizeCloudinaryUrl } from "../utils/imageUrl";

const SORT_OPTIONS = [
    { value: "newest", label: "Newest Arrivals" },
    { value: "price_asc", label: "Price: Low to High" },
    { value: "price_desc", label: "Price: High to Low" },
    { value: "name_asc", label: "Alphabetical (A–Z)" }
];

const CATEGORY_DISPLAY_ORDER = ["eau-de-parfum", "extrait-de-parfum", "gift-sets"];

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
    const [fetchError, setFetchError] = useState("");
    const [retryTick, setRetryTick] = useState(0);
    const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
    const [addingId, setAddingId] = useState(null);
    const [notifyTarget, setNotifyTarget] = useState(null);
    const [selectedVariantByProduct, setSelectedVariantByProduct] = useState({});

    // URL-driven filter state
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
    const [mobileDraftFilters, setMobileDraftFilters] = useState({
        gender,
        category,
        collection,
        fragranceFamily,
        minPrice,
        maxPrice
    });

    useEffect(() => {
        setSearchInput(search);
    }, [search]);

    useEffect(() => {
        if (mobileFiltersOpen) {
            setMobileDraftFilters({
                gender,
                category,
                collection,
                fragranceFamily,
                minPrice,
                maxPrice
            });
        }
    }, [mobileFiltersOpen, gender, category, collection, fragranceFamily, minPrice, maxPrice]);

    // Fetch live categories & collections from MongoDB
    useEffect(() => {
        let mounted = true;
        Promise.allSettled([API.get("/categories"), API.get("/collections")]).then(
            ([catRes, colRes]) => {
                if (!mounted) return;
                if (catRes.status === "fulfilled") {
                    const rawCats = catRes.value.data?.data?.categories || [];
                    const sortedCats = [...rawCats].sort((a, b) => {
                        const idxA = CATEGORY_DISPLAY_ORDER.indexOf(a.slug);
                        const idxB = CATEGORY_DISPLAY_ORDER.indexOf(b.slug);
                        const rankA = idxA === -1 ? 99 : idxA;
                        const rankB = idxB === -1 ? 99 : idxB;
                        return rankA - rankB || a.name.localeCompare(b.name);
                    });
                    setCategories(sortedCats);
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
        setFetchError("");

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
            .catch((err) => {
                if (!mounted) return;
                setProducts([]);
                setMeta({ page: 1, limit: 12, total: 0, totalPages: 1 });
                setFetchError(
                    err.response?.data?.message || "Unable to load fragrances right now."
                );
            })
            .finally(() => {
                if (mounted) setLoading(false);
            });

        return () => {
            mounted = false;
        };
    }, [search, category, collection, gender, fragranceFamily, minPrice, maxPrice, sort, page, retryTick]);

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
        const next = new URLSearchParams();
        if (sort && sort !== "newest") next.set("sort", sort);
        setSearchParams(next);
    };

    const handleSearchSubmit = (e) => {
        e.preventDefault();
        updateFilter({ search: searchInput.trim() });
    };

    const handleClearSearch = () => {
        setSearchInput("");
        if (search) {
            updateFilter({ search: "" });
        }
    };

    const handleApplyMobileFilters = () => {
        updateFilter(mobileDraftFilters);
        setMobileFiltersOpen(false);
    };

    const handleClearMobileFilters = () => {
        setMobileDraftFilters({
            gender: "",
            category: "",
            collection: "",
            fragranceFamily: "",
            minPrice: "",
            maxPrice: ""
        });
        clearAllFilters();
        setMobileFiltersOpen(false);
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
        if (search) chips.push({ key: "search", label: `"${search}"`, clear: { search: "" } });
        if (gender) chips.push({ key: "gender", label: gender, clear: { gender: "" } });
        if (category) {
            const match = categories.find((c) => c.slug === category || c._id === category);
            chips.push({ key: "category", label: match?.name || category, clear: { category: "" } });
        }
        if (collection) {
            const match = collections.find((c) => c.slug === collection || c._id === collection);
            chips.push({
                key: "collection",
                label: match?.name || collection,
                clear: { collection: "" }
            });
        }
        if (fragranceFamily) {
            chips.push({
                key: "fragranceFamily",
                label: fragranceFamily,
                clear: { fragranceFamily: "" }
            });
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

    const sidebarFilterCount = useMemo(
        () =>
            [gender, category, collection, fragranceFamily, minPrice || maxPrice].filter(Boolean)
                .length,
        [gender, category, collection, fragranceFamily, minPrice, maxPrice]
    );

    const pageTitle = useMemo(() => {
        if (collection && !category && !gender && !fragranceFamily) {
            const match = collections.find((c) => c.slug === collection || c._id === collection);
            return match ? match.name : "Curated Collection";
        }
        if (category && !collection && !gender && !fragranceFamily) {
            const match = categories.find((c) => c.slug === category || c._id === category);
            return match ? match.name : "Shop All Fragrances";
        }
        if (gender && !category && !collection && !fragranceFamily) {
            return `${gender}'s Fragrances`;
        }
        if (fragranceFamily && !category && !collection && !gender) {
            return `${fragranceFamily} Fragrances`;
        }
        if (location.pathname === "/collections") return "Aurelia Collections";
        return "Shop All Fragrances";
    }, [collection, category, gender, fragranceFamily, collections, categories, location.pathname]);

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

    const currentFilters = {
        gender,
        category,
        collection,
        fragranceFamily,
        minPrice,
        maxPrice
    };

    return (
        <div className="bg-surface text-on-surface min-h-screen">
            {/* Editorial Shop Header */}
            <section className="bg-surface-container-low border-b border-outline-variant/70">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-9 lg:py-12">
                    <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
                        <div className="flex flex-col gap-2">
                            <div className="flex items-center gap-2 text-xs text-on-surface-variant">
                                <Link to="/" className="hover:text-on-surface transition-colors">
                                    Home
                                </Link>
                                <span>/</span>
                                <span className="text-primary-text font-medium">Shop</span>
                            </div>

                            <h1 className="font-display text-3xl sm:text-4xl lg:text-[44px] font-semibold text-on-surface tracking-tight leading-tight">
                                {pageTitle}
                            </h1>
                            <p className="text-xs sm:text-sm text-on-surface-variant max-w-xl">
                                Small-batch Indian Eau de Parfums, Extraits, and curated discovery sets composed for lasting presence.
                            </p>
                        </div>

                        {/* Header Controls: Search + Result Count + Sort */}
                        <div className="flex flex-col sm:flex-row sm:items-center gap-3 w-full lg:w-auto">
                            <form
                                onSubmit={handleSearchSubmit}
                                className="relative flex-1 sm:w-64 lg:w-72"
                            >
                                <Search className="w-4 h-4 text-outline absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                <input
                                    type="text"
                                    value={searchInput}
                                    onChange={(e) => setSearchInput(e.target.value)}
                                    placeholder="Search perfumes, notes..."
                                    aria-label="Search fragrances"
                                    className="w-full pl-9 pr-9 py-2.5 rounded-sm border border-outline-variant bg-surface-container-lowest text-xs sm:text-sm text-on-surface placeholder:text-outline focus:outline-none focus:border-charcoal transition-colors"
                                />
                                {searchInput && (
                                    <button
                                        type="button"
                                        onClick={handleClearSearch}
                                        aria-label="Clear search"
                                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-on-surface-variant hover:text-on-surface cursor-pointer"
                                    >
                                        <X className="w-3.5 h-3.5" />
                                    </button>
                                )}
                            </form>

                            <div className="flex items-center justify-between sm:justify-end gap-3">
                                <span className="text-xs text-on-surface-variant tabular-nums whitespace-nowrap">
                                    <strong className="text-on-surface font-semibold">
                                        {meta.total}
                                    </strong>{" "}
                                    {meta.total === 1 ? "fragrance" : "fragrances"}
                                </span>

                                <select
                                    id="sort-select"
                                    aria-label="Sort fragrances"
                                    value={sort}
                                    onChange={(e) => updateFilter({ sort: e.target.value })}
                                    className="px-3 py-2.5 rounded-sm border border-outline-variant bg-surface-container-lowest text-xs font-medium text-on-surface focus:outline-none focus:border-charcoal cursor-pointer"
                                >
                                    {SORT_OPTIONS.map((opt) => (
                                        <option key={opt.value} value={opt.value}>
                                            {opt.label}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* Main Shop Layout */}
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-10">
                <div className="flex flex-col lg:flex-row gap-8 items-start">
                    {/* Desktop Sticky Filter Sidebar */}
                    <aside className="hidden lg:block w-[260px] shrink-0 sticky top-28 bg-surface-container-lowest border border-outline-variant/80 rounded-sm p-5">
                        <div className="flex items-center justify-between pb-3.5 mb-4 border-b border-outline-variant/60">
                            <span className="font-label text-[11px] font-semibold uppercase tracking-[0.18em] text-on-surface">
                                Filters
                            </span>
                            {activeChips.length > 0 && (
                                <button
                                    type="button"
                                    onClick={clearAllFilters}
                                    className="text-[11px] font-semibold text-primary-text hover:text-on-surface underline underline-offset-2 cursor-pointer"
                                >
                                    Clear All
                                </button>
                            )}
                        </div>

                        <ShopFilterSidebar
                            filters={currentFilters}
                            categories={categories}
                            collections={collections}
                            onUpdateFilter={updateFilter}
                        />
                    </aside>

                    {/* Right Column: Mobile Bar + Active Chips + Product Grid */}
                    <div className="flex-1 w-full min-w-0">
                        {/* Mobile Filter Trigger & Active Chips */}
                        <div className="flex flex-wrap items-center gap-2 mb-6">
                            <button
                                type="button"
                                onClick={() => setMobileFiltersOpen(true)}
                                className="lg:hidden inline-flex items-center gap-2 px-3.5 py-2 rounded-sm border border-outline-variant bg-surface-container-lowest text-xs font-semibold uppercase tracking-wider text-on-surface cursor-pointer"
                            >
                                <SlidersHorizontal className="w-3.5 h-3.5" />
                                <span>Filters</span>
                                {sidebarFilterCount > 0 && (
                                    <span className="px-1.5 py-0.5 rounded-full bg-charcoal text-gold-on-dark text-[10px] leading-none">
                                        {sidebarFilterCount}
                                    </span>
                                )}
                            </button>

                            {activeChips.map((chip) => (
                                <button
                                    key={chip.key}
                                    type="button"
                                    onClick={() => {
                                        if (chip.key === "search") setSearchInput("");
                                        updateFilter(chip.clear);
                                    }}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-surface-container-lowest border border-outline-variant hover:border-charcoal text-xs text-on-surface transition-colors cursor-pointer"
                                >
                                    <span>{chip.label}</span>
                                    <X className="w-3 h-3 text-on-surface-variant" />
                                </button>
                            ))}

                            {activeChips.length > 0 && (
                                <button
                                    type="button"
                                    onClick={clearAllFilters}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-primary-text hover:text-on-surface underline underline-offset-2 cursor-pointer"
                                >
                                    <RotateCcw className="w-3 h-3" />
                                    <span>Clear All</span>
                                </button>
                            )}
                        </div>

                        {/* Loading / Error / Empty / Grid */}
                        {loading ? (
                            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
                                {[0, 1, 2, 3, 4, 5, 6, 7].map((n) => (
                                    <div
                                        key={n}
                                        className="bg-surface-container-lowest border border-outline-variant/60 rounded-sm overflow-hidden animate-pulse"
                                    >
                                        <div className="aspect-[4/5] bg-surface-container-high" />
                                        <div className="p-4 flex flex-col gap-2.5">
                                            <div className="h-3 w-16 bg-surface-container-high rounded" />
                                            <div className="h-5 w-3/4 bg-surface-container-high rounded" />
                                            <div className="h-8 w-full bg-surface-container-high rounded mt-2" />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : fetchError ? (
                            <div className="bg-surface-container-lowest border border-outline-variant rounded-sm p-10 text-center flex flex-col items-center gap-3">
                                <p className="text-sm font-medium text-[#991B1B]">{fetchError}</p>
                                <button
                                    type="button"
                                    onClick={() => setRetryTick((t) => t + 1)}
                                    className="px-5 py-2 rounded-sm bg-charcoal text-on-charcoal text-xs font-semibold uppercase tracking-wider cursor-pointer"
                                >
                                    Retry
                                </button>
                            </div>
                        ) : products.length === 0 ? (
                            <div className="bg-surface-container-lowest border border-outline-variant rounded-sm p-12 text-center flex flex-col items-center gap-3">
                                <Sparkles className="w-6 h-6 text-primary-text" />
                                <h2 className="font-headline text-2xl sm:text-3xl font-semibold text-on-surface">
                                    No fragrances match these filters
                                </h2>
                                <p className="text-xs sm:text-sm text-on-surface-variant max-w-md">
                                    Try removing one of your selected formats, collections, notes, or price filters.
                                </p>
                                <button
                                    type="button"
                                    onClick={clearAllFilters}
                                    className="mt-2 px-6 py-2.5 rounded-sm bg-charcoal text-on-charcoal hover:bg-primary hover:text-on-primary font-label text-xs font-semibold uppercase tracking-[0.14em] transition-colors cursor-pointer"
                                >
                                    Clear All Filters
                                </button>
                            </div>
                        ) : (
                            <>
                                <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
                                    {products.map((product) => {
                                        const variants = product.variants || [];
                                        const selectedVariantId = selectedVariantByProduct[product._id];
                                        const lowestVariant = variants.reduce(
                                            (min, v) => (!min || v.price < min.price ? v : min),
                                            null
                                        );
                                        const minBound = minPrice ? Number(minPrice) : 0;
                                        const maxBound = maxPrice ? Number(maxPrice) : Infinity;
                                        const matchingPriceVariant =
                                            minPrice || maxPrice
                                                ? variants.find(
                                                      (v) => v.price >= minBound && v.price <= maxBound
                                                  )
                                                : null;
                                        const activeVariant =
                                            variants.find(
                                                (v) => String(v._id) === String(selectedVariantId)
                                            ) ||
                                            matchingPriceVariant ||
                                            lowestVariant ||
                                            variants[0];
                                        const primaryImg = product.images?.[0] || heroBannerImg;
                                        const hoverImg = product.images?.[1];
                                        const isWishlisted = wishlistIds.has(String(product._id));

                                        return (
                                            <article
                                                key={product._id}
                                                className="group bg-surface-container-lowest border border-outline-variant/85 hover:border-charcoal/45 rounded-sm overflow-hidden flex flex-col justify-between transition-colors duration-200"
                                            >
                                                <div className="relative aspect-[4/5] bg-surface-container-low overflow-hidden">
                                                    <Link
                                                        to={`/product/${product.slug}`}
                                                        className="block w-full h-full"
                                                    >
                                                        <img
                                                            src={optimizeCloudinaryUrl(primaryImg, { width: 600 })}
                                                            alt={product.name}
                                                            loading="lazy"
                                                            decoding="async"
                                                            onError={(e) => {
                                                                e.currentTarget.src = heroBannerImg;
                                                            }}
                                                            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
                                                        />
                                                        {hoverImg && (
                                                            <img
                                                                src={optimizeCloudinaryUrl(hoverImg, { width: 600 })}
                                                                alt={`${product.name} alternate`}
                                                                loading="lazy"
                                                                decoding="async"
                                                                className="absolute inset-0 w-full h-full object-cover opacity-0 group-hover:opacity-100 transition-opacity duration-300"
                                                            />
                                                        )}
                                                    </Link>

                                                    <ProductRating
                                                        avgRating={product.avgRating}
                                                        totalReviews={product.totalReviews}
                                                        className="absolute bottom-2.5 left-2.5"
                                                    />

                                                    <button
                                                        type="button"
                                                        onClick={() => handleToggleWishlist(product._id)}
                                                        aria-label="Toggle wishlist"
                                                        className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-surface-container-lowest/90 border border-outline-variant/60 text-on-surface hover:text-primary-text flex items-center justify-center transition-colors cursor-pointer"
                                                    >
                                                        <Heart
                                                            className={`w-3.5 h-3.5 ${
                                                                isWishlisted
                                                                    ? "fill-champagne-gold text-champagne-gold"
                                                                    : ""
                                                            }`}
                                                        />
                                                    </button>
                                                </div>

                                                <div className="p-3.5 sm:p-4 flex flex-col gap-2.5 flex-1 justify-between">
                                                    <div>
                                                        <div className="flex items-center justify-between gap-1.5 text-[10px] font-label font-semibold uppercase tracking-[0.14em] text-primary-text">
                                                            <span className="truncate">
                                                                {product.fragranceFamily}
                                                            </span>
                                                            <span className="text-on-surface-variant shrink-0">
                                                                {product.gender}
                                                            </span>
                                                        </div>

                                                        <Link to={`/product/${product.slug}`}>
                                                            <h2 className="font-headline text-lg sm:text-xl font-semibold text-on-surface mt-0.5 leading-snug group-hover:text-primary-text transition-colors line-clamp-1">
                                                                {product.name}
                                                            </h2>
                                                        </Link>

                                                        {variants.length > 0 && (
                                                            <div className="flex flex-wrap gap-1 mt-2">
                                                                {variants.map((v) => {
                                                                    const isSelected =
                                                                        activeVariant &&
                                                                        String(v._id) ===
                                                                            String(activeVariant._id);
                                                                    return (
                                                                        <button
                                                                            key={v._id}
                                                                            type="button"
                                                                            onClick={() =>
                                                                                setSelectedVariantByProduct(
                                                                                    (prev) => ({
                                                                                        ...prev,
                                                                                        [product._id]:
                                                                                            v._id
                                                                                    })
                                                                                )
                                                                            }
                                                                            className={`px-2 py-0.5 rounded-[2px] font-label text-[10px] font-semibold uppercase tracking-wider border transition-colors cursor-pointer ${
                                                                                isSelected
                                                                                    ? "bg-charcoal text-gold-on-dark border-charcoal"
                                                                                    : "bg-surface text-on-surface-variant border-outline-variant hover:border-charcoal/50"
                                                                            }`}
                                                                        >
                                                                            {v.size}
                                                                        </button>
                                                                    );
                                                                })}
                                                            </div>
                                                        )}
                                                    </div>

                                                    <div className="flex flex-col gap-2.5 pt-2.5 border-t border-outline-variant/50">
                                                        {activeVariant && (
                                                            <div className="flex items-center justify-between gap-2">
                                                                <PriceDisplay
                                                                    price={activeVariant.price}
                                                                    compareAtPrice={
                                                                        product.compareAtPrice
                                                                    }
                                                                    size="sm"
                                                                />
                                                                <span className="text-[10px] text-on-surface-variant shrink-0">
                                                                    {activeVariant.stock > 0
                                                                        ? "In stock"
                                                                        : "Sold out"}
                                                                </span>
                                                            </div>
                                                        )}

                                                        {activeVariant && activeVariant.stock < 1 ? (
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    setNotifyTarget({
                                                                        product,
                                                                        variant: activeVariant
                                                                    })
                                                                }
                                                                className="w-full py-2 px-3 rounded-sm border border-champagne-gold bg-surface-container-lowest text-on-surface hover:bg-charcoal hover:text-on-charcoal hover:border-charcoal font-label text-[11px] font-semibold uppercase tracking-[0.12em] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                                            >
                                                                <Bell className="w-3.5 h-3.5 text-primary-text" />
                                                                <span>Notify Me</span>
                                                            </button>
                                                        ) : (
                                                            <button
                                                                type="button"
                                                                disabled={
                                                                    !activeVariant ||
                                                                    addingId === product._id
                                                                }
                                                                onClick={() =>
                                                                    handleAddToBag(product, activeVariant)
                                                                }
                                                                className="w-full py-2 px-3 rounded-sm bg-charcoal text-on-charcoal hover:bg-primary hover:text-on-primary disabled:opacity-45 font-label text-[11px] font-semibold uppercase tracking-[0.12em] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                                            >
                                                                <ShoppingBag className="w-3.5 h-3.5" />
                                                                <span>
                                                                    {!activeVariant
                                                                        ? "Unavailable"
                                                                        : addingId === product._id
                                                                          ? "Adding..."
                                                                          : "Add to Bag"}
                                                                </span>
                                                            </button>
                                                        )}
                                                    </div>
                                                </div>
                                            </article>
                                        );
                                    })}
                                </div>

                                {/* Pagination */}
                                {meta.totalPages > 1 && (
                                    <nav
                                        aria-label="Shop pagination"
                                        className="flex items-center justify-center gap-2 mt-10 pt-6 border-t border-outline-variant/60"
                                    >
                                        <button
                                            type="button"
                                            disabled={page <= 1}
                                            onClick={() => handlePageChange(page - 1)}
                                            className="p-2 rounded-sm border border-outline-variant bg-surface-container-lowest text-on-surface disabled:opacity-40 hover:border-charcoal cursor-pointer"
                                            aria-label="Previous page"
                                        >
                                            <ChevronLeft className="w-4 h-4" />
                                        </button>

                                        {pageNumbers.map((num, index) => {
                                            const prev = pageNumbers[index - 1];
                                            const showEllipsis = prev && num - prev > 1;
                                            return (
                                                <div key={num} className="flex items-center gap-2">
                                                    {showEllipsis && (
                                                        <span className="text-xs text-on-surface-variant px-1">
                                                            …
                                                        </span>
                                                    )}
                                                    <button
                                                        type="button"
                                                        onClick={() => handlePageChange(num)}
                                                        className={`w-9 h-9 rounded-sm font-label text-xs font-semibold border transition-colors cursor-pointer ${
                                                            num === page
                                                                ? "bg-charcoal text-gold-on-dark border-charcoal"
                                                                : "bg-surface-container-lowest text-on-surface border-outline-variant hover:border-charcoal"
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
                                            className="p-2 rounded-sm border border-outline-variant bg-surface-container-lowest text-on-surface disabled:opacity-40 hover:border-charcoal cursor-pointer"
                                            aria-label="Next page"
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

            {/* Mobile Filter Bottom Sheet / Drawer */}
            {mobileFiltersOpen && (
                <div className="fixed inset-0 z-50 lg:hidden flex items-end sm:items-stretch sm:justify-start">
                    <div
                        onClick={() => setMobileFiltersOpen(false)}
                        className="fixed inset-0 bg-charcoal/50 backdrop-blur-xs"
                    />
                    <aside className="relative z-10 w-full sm:w-80 bg-surface max-h-[88vh] sm:max-h-full sm:h-full rounded-t-xl sm:rounded-none flex flex-col border-t sm:border-t-0 sm:border-r border-outline-variant shadow-2xl">
                        <div className="flex items-center justify-between px-5 py-4 border-b border-outline-variant">
                            <span className="font-headline text-xl font-semibold text-on-surface">
                                Filter Fragrances
                            </span>
                            <button
                                type="button"
                                onClick={() => setMobileFiltersOpen(false)}
                                aria-label="Close filters"
                                className="p-1.5 text-on-surface-variant hover:text-on-surface cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <div className="flex-1 overflow-y-auto px-5 py-4">
                            <ShopFilterSidebar
                                filters={mobileDraftFilters}
                                categories={categories}
                                collections={collections}
                                onUpdateFilter={(updates) =>
                                    setMobileDraftFilters((prev) => ({ ...prev, ...updates }))
                                }
                            />
                        </div>

                        <div className="px-5 py-4 border-t border-outline-variant bg-surface-container-lowest flex items-center gap-3">
                            <button
                                type="button"
                                onClick={handleClearMobileFilters}
                                className="flex-1 py-2.5 rounded-sm border border-outline-variant text-xs font-semibold uppercase tracking-wider text-on-surface hover:border-charcoal cursor-pointer"
                            >
                                Clear All
                            </button>
                            <button
                                type="button"
                                onClick={handleApplyMobileFilters}
                                className="flex-1 py-2.5 rounded-sm bg-charcoal text-on-charcoal text-xs font-semibold uppercase tracking-wider hover:bg-primary hover:text-on-primary cursor-pointer"
                            >
                                Apply Filters
                            </button>
                        </div>
                    </aside>
                </div>
            )}

            <NotifyMeModal
                open={Boolean(notifyTarget)}
                product={notifyTarget?.product}
                variant={notifyTarget?.variant}
                onClose={() => setNotifyTarget(null)}
            />
        </div>
    );
}
