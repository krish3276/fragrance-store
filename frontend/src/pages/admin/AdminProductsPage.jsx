import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
    AlertTriangle,
    ChevronLeft,
    ChevronRight,
    Download,
    Edit3,
    ExternalLink,
    Plus,
    Power,
    RefreshCw,
    RotateCcw,
    Search,
    X
} from "lucide-react";
import API, { formatPaise } from "../../api/api";
import { useAuth } from "../../context/AuthContext";
import { optimizeCloudinaryUrl } from "../../utils/imageUrl";

export default function AdminProductsPage() {
    const navigate = useNavigate();
    const { logout } = useAuth();

    const [products, setProducts] = useState([]);
    const [categories, setCategories] = useState([]);
    const [meta, setMeta] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });

    const [searchInput, setSearchInput] = useState("");
    const [search, setSearch] = useState("");
    const [categoryFilter, setCategoryFilter] = useState("");
    const [statusFilter, setStatusFilter] = useState("");
    const [stockFilter, setStockFilter] = useState("");
    const [limit, setLimit] = useState(10);
    const [page, setPage] = useState(1);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [categoryWarning, setCategoryWarning] = useState("");
    const [retryingCategories, setRetryingCategories] = useState(false);
    const [actionMessage, setActionMessage] = useState({ type: "", text: "" });
    const [confirmTarget, setConfirmTarget] = useState(null);
    const [togglingId, setTogglingId] = useState("");

    const fetchCategories = useCallback(async () => {
        setRetryingCategories(true);
        setCategoryWarning("");
        try {
            const res = await API.get("/admin/categories");
            setCategories(res.data?.data?.categories || []);
        } catch {
            setCategoryWarning(
                "Unable to load category filter options. Product listing remains available."
            );
        } finally {
            setRetryingCategories(false);
        }
    }, []);

    useEffect(() => {
        fetchCategories();
    }, [fetchCategories]);

    const fetchProducts = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const params = new URLSearchParams();
            params.set("page", String(page));
            params.set("limit", String(limit));
            if (search) params.set("search", search);
            if (categoryFilter) params.set("category", categoryFilter);
            if (statusFilter) params.set("isActive", statusFilter);
            if (stockFilter) params.set("stockStatus", stockFilter);

            const res = await API.get(`/admin/products?${params.toString()}`);
            setProducts(res.data?.data?.products || []);
            setMeta(res.data?.meta || { page: 1, limit, total: 0, totalPages: 1 });
        } catch (err) {
            if (err.response?.status === 401) {
                logout();
                navigate("/admin/login", { replace: true });
                return;
            }
            setError(err.response?.data?.message || "Failed to load products.");
        } finally {
            setLoading(false);
        }
    }, [page, limit, search, categoryFilter, statusFilter, stockFilter, logout, navigate]);

    useEffect(() => {
        fetchProducts();
    }, [fetchProducts]);

    const handleSearchSubmit = (e) => {
        e.preventDefault();
        setPage(1);
        setSearch(searchInput.trim());
    };

    const handleClearFilters = () => {
        setSearchInput("");
        setSearch("");
        setCategoryFilter("");
        setStatusFilter("");
        setStockFilter("");
        setPage(1);
    };

    const handleDeactivateConfirm = async () => {
        if (!confirmTarget) return;
        setTogglingId(confirmTarget._id);
        setActionMessage({ type: "", text: "" });
        try {
            await API.delete(`/admin/products/${confirmTarget._id}`);
            setActionMessage({
                type: "success",
                text: `"${confirmTarget.name}" has been deactivated from the storefront.`
            });
            setConfirmTarget(null);
            await fetchProducts();
        } catch (err) {
            setActionMessage({
                type: "error",
                text: err.response?.data?.message || "Could not deactivate product."
            });
        } finally {
            setTogglingId("");
        }
    };

    const handleReactivate = async (product) => {
        setTogglingId(product._id);
        setActionMessage({ type: "", text: "" });
        try {
            await API.put(`/admin/products/${product._id}`, { isActive: true });
            setActionMessage({
                type: "success",
                text: `"${product.name}" is now active in the storefront.`
            });
            await fetchProducts();
        } catch (err) {
            setActionMessage({
                type: "error",
                text: err.response?.data?.message || "Could not reactivate product."
            });
        } finally {
            setTogglingId("");
        }
    };

    const hasActiveFilters = Boolean(search || categoryFilter || statusFilter || stockFilter);

    const getPriceSummary = (variants = []) => {
        if (!variants.length) return "—";
        const prices = variants.map((v) => Number(v.price || 0));
        const min = Math.min(...prices);
        const max = Math.max(...prices);
        return min === max ? formatPaise(min) : `${formatPaise(min)} – ${formatPaise(max)}`;
    };

    const getStockSummary = (variants = []) => {
        const total = variants.reduce((sum, v) => sum + Number(v.stock || 0), 0);
        const hasOut = variants.some((v) => Number(v.stock || 0) === 0);
        const hasLow = variants.some((v) => Number(v.stock || 0) > 0 && Number(v.stock || 0) <= 5);
        return { total, hasOut, hasLow };
    };

    const displayedProducts = products;

    const handleExportCsv = () => {
        if (!displayedProducts.length) return;
        const headers = [
            "Name",
            "Slug",
            "Category",
            "Gender",
            "Fragrance Family",
            "SKUs",
            "Price Range (INR)",
            "Total Stock",
            "Status"
        ];
        const escapeCell = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
        const rows = displayedProducts.map((p) => [
            p.name,
            p.slug,
            p.category?.name || "",
            p.gender || "",
            p.fragranceFamily || "",
            (p.variants || []).map((v) => v.sku).join("; "),
            getPriceSummary(p.variants),
            getStockSummary(p.variants).total,
            p.isActive ? "Active" : "Inactive"
        ]);
        const csv = [headers, ...rows].map((r) => r.map(escapeCell).join(",")).join("\n");
        const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `aurelia-products-page-${meta.page}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    };

    return (
        <div className="space-y-5">
            {/* Top Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-on-surface-variant tabular-nums">
                    Showing <strong className="text-on-surface">{displayedProducts.length}</strong> of{" "}
                    <strong className="text-on-surface">{meta.total}</strong> products
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                    <button
                        type="button"
                        onClick={handleExportCsv}
                        disabled={displayedProducts.length === 0}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-sm border border-charcoal text-charcoal hover:bg-charcoal hover:text-on-charcoal disabled:opacity-40 text-xs font-semibold uppercase tracking-[0.12em] cursor-pointer transition-colors"
                    >
                        <Download className="w-3.5 h-3.5" />
                        <span>Export CSV</span>
                    </button>
                    <Link
                        to="/admin/products/new"
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-sm bg-primary text-on-primary hover:bg-primary-hover text-xs font-semibold uppercase tracking-[0.12em] transition-colors"
                    >
                        <Plus className="w-4 h-4" />
                        <span>Add Product</span>
                    </Link>
                </div>
            </div>

            {categoryWarning && (
                <div
                    role="status"
                    className="px-4 py-3 rounded-sm bg-amber-50 border border-amber-200 text-amber-900 text-xs font-medium flex flex-wrap items-center justify-between gap-3"
                >
                    <span>{categoryWarning}</span>
                    <button
                        type="button"
                        disabled={retryingCategories}
                        onClick={fetchCategories}
                        className="px-3 py-1 rounded-sm border border-amber-400 bg-white hover:bg-amber-100 text-amber-950 font-semibold uppercase tracking-wider text-[11px] cursor-pointer disabled:opacity-50"
                    >
                        {retryingCategories ? "Retrying..." : "Retry Categories"}
                    </button>
                </div>
            )}

            {actionMessage.text && (
                <div
                    role="alert"
                    className={`px-4 py-3 rounded-sm text-xs font-medium ${
                        actionMessage.type === "success"
                            ? "bg-emerald-50 border border-emerald-200 text-emerald-800"
                            : "bg-[#FEE2E2] border border-[#FCA5A5] text-[#991B1B]"
                    }`}
                >
                    {actionMessage.text}
                </div>
            )}

            {/* Filters Bar */}
            <div className="bg-surface-container-lowest border border-outline-variant/80 rounded-sm p-4 flex flex-col lg:flex-row lg:items-center gap-3">
                <form onSubmit={handleSearchSubmit} className="relative flex-1">
                    <Search className="w-4 h-4 text-outline absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                        type="text"
                        value={searchInput}
                        onChange={(e) => setSearchInput(e.target.value)}
                        placeholder="Search by product name, slug, or SKU..."
                        className="w-full pl-9 pr-9 py-2 rounded-sm bg-surface border border-outline-variant text-xs sm:text-sm focus:outline-none focus:border-charcoal"
                    />
                    {searchInput && (
                        <button
                            type="button"
                            onClick={() => {
                                setSearchInput("");
                                setSearch("");
                                setPage(1);
                            }}
                            aria-label="Clear search"
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface cursor-pointer"
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>
                    )}
                </form>

                <div className="flex flex-wrap items-center gap-2.5">
                    <select
                        value={categoryFilter}
                        onChange={(e) => {
                            setCategoryFilter(e.target.value);
                            setPage(1);
                        }}
                        aria-label="Filter by category"
                        className="px-3 py-2 rounded-sm bg-surface border border-outline-variant text-xs focus:outline-none focus:border-charcoal"
                    >
                        <option value="">All Categories</option>
                        {categories.map((cat) => (
                            <option key={cat._id} value={cat._id}>
                                {cat.name}
                            </option>
                        ))}
                    </select>

                    <select
                        value={stockFilter}
                        onChange={(e) => {
                            setStockFilter(e.target.value);
                            setPage(1);
                        }}
                        aria-label="Filter by stock level"
                        className="px-3 py-2 rounded-sm bg-surface border border-outline-variant text-xs focus:outline-none focus:border-charcoal"
                    >
                        <option value="">Stock: All</option>
                        <option value="in">In Stock</option>
                        <option value="low">Low Stock (≤ 5)</option>
                        <option value="out">Out of Stock</option>
                    </select>

                    <select
                        value={statusFilter}
                        onChange={(e) => {
                            setStatusFilter(e.target.value);
                            setPage(1);
                        }}
                        aria-label="Filter by status"
                        className="px-3 py-2 rounded-sm bg-surface border border-outline-variant text-xs focus:outline-none focus:border-charcoal"
                    >
                        <option value="">All Statuses</option>
                        <option value="true">Active Only</option>
                        <option value="false">Inactive Only</option>
                    </select>

                    {hasActiveFilters && (
                        <button
                            type="button"
                            onClick={handleClearFilters}
                            className="inline-flex items-center gap-1 px-3 py-2 rounded-sm border border-outline-variant text-xs font-medium text-on-surface hover:border-charcoal cursor-pointer"
                        >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Clear</span>
                        </button>
                    )}
                </div>
            </div>

            {/* Content: Loading / Error / Empty / Table */}
            {loading ? (
                <div className="bg-surface-container-lowest border border-outline-variant/80 rounded-sm p-4 space-y-3">
                    {[0, 1, 2, 3, 4].map((n) => (
                        <div key={n} className="h-14 bg-surface-container-low rounded-sm animate-pulse" />
                    ))}
                </div>
            ) : error ? (
                <div className="bg-surface-container-lowest border border-outline-variant rounded-sm p-8 text-center">
                    <AlertTriangle className="w-7 h-7 text-[#991B1B] mx-auto mb-2" />
                    <p className="text-xs sm:text-sm text-on-surface-variant mb-4">{error}</p>
                    <button
                        type="button"
                        onClick={fetchProducts}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-sm bg-charcoal text-on-charcoal text-xs font-semibold uppercase tracking-wider cursor-pointer"
                    >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Retry</span>
                    </button>
                </div>
            ) : displayedProducts.length === 0 ? (
                <div className="bg-surface-container-lowest border border-outline-variant rounded-sm p-10 text-center space-y-3">
                    <p className="font-headline text-2xl font-semibold text-on-surface">
                        No products found
                    </p>
                    <p className="text-xs text-on-surface-variant">
                        {hasActiveFilters
                            ? "Try clearing your search or filter selections."
                            : "Create your first perfume product to get started."}
                    </p>
                    {hasActiveFilters ? (
                        <button
                            type="button"
                            onClick={handleClearFilters}
                            className="px-5 py-2 rounded-sm border border-outline-variant text-xs font-semibold uppercase tracking-wider cursor-pointer"
                        >
                            Clear Filters
                        </button>
                    ) : (
                        <Link
                            to="/admin/products/new"
                            className="inline-block px-5 py-2.5 rounded-sm bg-charcoal text-on-charcoal text-xs font-semibold uppercase tracking-wider"
                        >
                            Add Product
                        </Link>
                    )}
                </div>
            ) : (
                <>
                    {/* Desktop Table */}
                    <div className="hidden md:block bg-surface-container-lowest border border-outline-variant/80 rounded-sm overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="border-b border-outline-variant/70 text-[10px] font-label font-semibold uppercase tracking-[0.14em] text-on-surface-variant bg-surface-container-low/60">
                                    <th className="py-3 px-4">Product</th>
                                    <th className="py-3 px-4">Taxonomy</th>
                                    <th className="py-3 px-4">Price</th>
                                    <th className="py-3 px-4">Stock</th>
                                    <th className="py-3 px-4">Status</th>
                                    <th className="py-3 px-4">Created</th>
                                    <th className="py-3 px-4 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-outline-variant/50 text-xs">
                                {displayedProducts.map((product) => {
                                    const stockInfo = getStockSummary(product.variants);
                                    const skus = (product.variants || []).map((v) => v.sku).join(", ");
                                    return (
                                        <tr key={product._id} className="hover:bg-surface/60">
                                            <td className="py-3 px-4">
                                                <div className="flex items-center gap-3">
                                                    <div className="w-11 h-14 rounded-sm bg-surface-container-low border border-outline-variant/60 overflow-hidden shrink-0">
                                                        {product.images?.[0] ? (
                                                            <img
                                                                src={optimizeCloudinaryUrl(product.images[0], { width: 160 })}
                                                                alt={product.name}
                                                                loading="lazy"
                                                                decoding="async"
                                                                className="w-full h-full object-cover"
                                                            />
                                                        ) : (
                                                            <div className="w-full h-full flex items-center justify-center text-[9px] text-outline">
                                                                No Img
                                                            </div>
                                                        )}
                                                    </div>
                                                    <div className="min-w-0">
                                                        <p className="font-semibold text-on-surface truncate max-w-[200px]">
                                                            {product.name}
                                                        </p>
                                                        <p className="text-[11px] font-mono text-on-surface-variant truncate max-w-[200px]">
                                                            {skus || product.slug}
                                                        </p>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="py-3 px-4">
                                                <p className="font-medium text-on-surface">
                                                    {product.category?.name || "—"} • {product.gender}
                                                </p>
                                                <p className="text-[11px] text-on-surface-variant truncate max-w-[200px]">
                                                    {(product.collections || []).map((c) => c.name).join(", ") ||
                                                        "No collections"}
                                                </p>
                                            </td>
                                            <td className="py-3 px-4 font-semibold text-on-surface tabular-nums whitespace-nowrap">
                                                {getPriceSummary(product.variants)}
                                            </td>
                                            <td className="py-3 px-4 whitespace-nowrap tabular-nums">
                                                <div className="flex items-center gap-2">
                                                    <span className="font-semibold text-on-surface">
                                                        {stockInfo.total}
                                                    </span>
                                                    <span
                                                        className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold uppercase tracking-wider ${
                                                            stockInfo.hasOut
                                                                ? "bg-red-50 text-[#991B1B] border-red-200"
                                                                : stockInfo.hasLow
                                                                  ? "bg-amber-50 text-amber-800 border-amber-200"
                                                                  : "bg-emerald-50 text-emerald-800 border-emerald-200"
                                                        }`}
                                                    >
                                                        {stockInfo.hasOut
                                                            ? "Out"
                                                            : stockInfo.hasLow
                                                              ? "Low"
                                                              : "In stock"}
                                                    </span>
                                                </div>
                                                <span className="text-[11px] text-on-surface-variant">
                                                    {product.variants?.length || 0} variant{(product.variants?.length || 0) === 1 ? "" : "s"}
                                                </span>
                                            </td>
                                            <td className="py-3 px-4 whitespace-nowrap">
                                                <span
                                                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[10px] font-semibold uppercase tracking-wider ${
                                                        product.isActive
                                                            ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                                            : "bg-stone-100 text-stone-600 border-stone-300"
                                                    }`}
                                                >
                                                    <span
                                                        className={`w-1.5 h-1.5 rounded-full ${
                                                            product.isActive ? "bg-emerald-700" : "bg-stone-500"
                                                        }`}
                                                    />
                                                    <span>{product.isActive ? "Active" : "Inactive"}</span>
                                                </span>
                                            </td>
                                            <td className="py-3 px-4 text-on-surface-variant whitespace-nowrap">
                                                {product.createdAt
                                                    ? new Date(product.createdAt).toLocaleDateString("en-IN", {
                                                          day: "2-digit",
                                                          month: "short",
                                                          year: "numeric"
                                                      })
                                                    : "—"}
                                            </td>
                                            <td className="py-3 px-4 text-right whitespace-nowrap">
                                                <div className="inline-flex items-center gap-2">
                                                    {product.isActive && product.slug && (
                                                        <Link
                                                            to={`/product/${product.slug}`}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            title="View on storefront"
                                                            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-sm border border-outline-variant hover:border-charcoal text-[11px] font-semibold text-on-surface-variant hover:text-on-surface"
                                                        >
                                                            <ExternalLink className="w-3 h-3" />
                                                        </Link>
                                                    )}
                                                    <Link
                                                        to={`/admin/products/${product._id}/edit`}
                                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm border border-outline-variant hover:border-charcoal text-[11px] font-semibold text-on-surface"
                                                    >
                                                        <Edit3 className="w-3 h-3" />
                                                        <span>Edit</span>
                                                    </Link>
                                                    {product.isActive ? (
                                                        <button
                                                            type="button"
                                                            disabled={togglingId === product._id}
                                                            onClick={() => setConfirmTarget(product)}
                                                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm border border-red-200 text-[#991B1B] hover:bg-red-50 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                                                        >
                                                            <Power className="w-3 h-3" />
                                                            <span>Deactivate</span>
                                                        </button>
                                                    ) : (
                                                        <button
                                                            type="button"
                                                            disabled={togglingId === product._id}
                                                            onClick={() => handleReactivate(product)}
                                                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm border border-emerald-200 text-emerald-800 hover:bg-emerald-50 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                                                        >
                                                            <Power className="w-3 h-3" />
                                                            <span>Activate</span>
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>

                    {/* Mobile Card List */}
                    <div className="md:hidden space-y-3">
                        {displayedProducts.map((product) => {
                            const stockInfo = getStockSummary(product.variants);
                            return (
                                <div
                                    key={product._id}
                                    className="bg-surface-container-lowest border border-outline-variant/80 rounded-sm p-4 space-y-3"
                                >
                                    <div className="flex items-start gap-3">
                                        <div className="w-14 h-16 rounded-sm bg-surface-container-low border border-outline-variant/60 overflow-hidden shrink-0">
                                            {product.images?.[0] && (
                                                <img
                                                    src={product.images[0]}
                                                    alt={product.name}
                                                    className="w-full h-full object-cover"
                                                />
                                            )}
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <div className="flex items-center justify-between gap-2">
                                                <p className="font-semibold text-sm text-on-surface truncate">
                                                    {product.name}
                                                </p>
                                                <span
                                                    className={`shrink-0 px-2 py-0.5 rounded-[2px] border text-[10px] font-semibold uppercase ${
                                                        product.isActive
                                                            ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                                            : "bg-stone-100 text-stone-600 border-stone-300"
                                                    }`}
                                                >
                                                    {product.isActive ? "Active" : "Inactive"}
                                                </span>
                                            </div>
                                            <p className="text-xs text-on-surface-variant mt-0.5">
                                                {product.category?.name || "—"} • {product.gender}
                                            </p>
                                            <p className="text-xs font-semibold text-on-surface mt-1 tabular-nums">
                                                {getPriceSummary(product.variants)} • Stock:{" "}
                                                {stockInfo.total}
                                            </p>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-2 pt-2 border-t border-outline-variant/50">
                                        <Link
                                            to={`/admin/products/${product._id}/edit`}
                                            className="flex-1 py-2 rounded-sm border border-outline-variant text-center text-xs font-semibold text-on-surface"
                                        >
                                            Edit &amp; Stock
                                        </Link>
                                        {product.isActive ? (
                                            <button
                                                type="button"
                                                onClick={() => setConfirmTarget(product)}
                                                className="flex-1 py-2 rounded-sm border border-red-200 text-[#991B1B] text-xs font-semibold cursor-pointer"
                                            >
                                                Deactivate
                                            </button>
                                        ) : (
                                            <button
                                                type="button"
                                                onClick={() => handleReactivate(product)}
                                                className="flex-1 py-2 rounded-sm border border-emerald-200 text-emerald-800 text-xs font-semibold cursor-pointer"
                                            >
                                                Activate
                                            </button>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    {/* Pagination & Rows per page */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                        <div className="flex items-center gap-2.5 text-xs text-on-surface-variant">
                            <label htmlFor="products-rows-per-page">Rows per page:</label>
                            <select
                                id="products-rows-per-page"
                                value={limit}
                                onChange={(e) => {
                                    setLimit(Number(e.target.value));
                                    setPage(1);
                                }}
                                className="px-2 py-1 rounded-sm border border-outline-variant bg-surface-container-lowest text-xs text-on-surface tabular-nums focus:outline-none focus:border-charcoal"
                            >
                                <option value={10}>10</option>
                                <option value={25}>25</option>
                                <option value={50}>50</option>
                            </select>
                            <span className="tabular-nums">
                                Page {meta.page} of {meta.totalPages}
                            </span>
                        </div>
                        {meta.totalPages > 1 && (
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    disabled={page <= 1}
                                    onClick={() => setPage((p) => p - 1)}
                                    className="p-2 rounded-sm border border-outline-variant bg-surface-container-lowest disabled:opacity-40 cursor-pointer"
                                    aria-label="Previous page"
                                >
                                    <ChevronLeft className="w-4 h-4" />
                                </button>
                                <button
                                    type="button"
                                    disabled={page >= meta.totalPages}
                                    onClick={() => setPage((p) => p + 1)}
                                    className="p-2 rounded-sm border border-outline-variant bg-surface-container-lowest disabled:opacity-40 cursor-pointer"
                                    aria-label="Next page"
                                >
                                    <ChevronRight className="w-4 h-4" />
                                </button>
                            </div>
                        )}
                    </div>
                </>
            )}

            {/* Deactivate Confirmation Modal */}
            {confirmTarget && (
                <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
                    <div
                        onClick={() => setConfirmTarget(null)}
                        className="fixed inset-0 bg-charcoal/50 backdrop-blur-xs"
                    />
                    <div className="relative z-10 max-w-md w-full bg-surface-container-lowest border border-outline-variant rounded-sm p-6 space-y-4 shadow-xl">
                        <h3 className="font-headline text-xl font-semibold text-on-surface">
                            Deactivate &ldquo;{confirmTarget.name}&rdquo;?
                        </h3>
                        <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
                            This hides the product from the customer storefront while preserving its
                            data, SKUs, and historical order references. You can reactivate it
                            anytime.
                        </p>
                        <div className="flex items-center justify-end gap-3 pt-2">
                            <button
                                type="button"
                                onClick={() => setConfirmTarget(null)}
                                className="px-4 py-2 rounded-sm border border-outline-variant text-xs font-semibold uppercase tracking-wider cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                disabled={togglingId === confirmTarget._id}
                                onClick={handleDeactivateConfirm}
                                className="px-4 py-2 rounded-sm bg-[#991B1B] text-white text-xs font-semibold uppercase tracking-wider cursor-pointer disabled:opacity-50"
                            >
                                {togglingId === confirmTarget._id ? "Deactivating..." : "Confirm Deactivate"}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
