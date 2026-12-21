import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
    AlertTriangle,
    CheckCircle2,
    Download,
    RefreshCw,
    RotateCcw,
    Search,
    Warehouse,
    X
} from "lucide-react";
import API, { formatPaise } from "../../api/api";
import { useAuth } from "../../context/AuthContext";
import { optimizeCloudinaryUrl } from "../../utils/imageUrl";

const LOW_STOCK_THRESHOLD = 5;

export default function AdminInventoryPage() {
    const navigate = useNavigate();
    const { logout } = useAuth();

    const [products, setProducts] = useState([]);
    const [stockDrafts, setStockDrafts] = useState({});
    const [savingKey, setSavingKey] = useState("");
    const [search, setSearch] = useState("");
    const [stockFilter, setStockFilter] = useState("");

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [feedback, setFeedback] = useState({ type: "", text: "" });

    const fetchInventory = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const firstRes = await API.get("/admin/products?page=1&limit=50");
            const firstProducts = firstRes.data?.data?.products || [];
            const totalPages = firstRes.data?.meta?.totalPages || 1;

            let allProducts = [...firstProducts];
            if (totalPages > 1) {
                const restCalls = [];
                for (let p = 2; p <= totalPages; p += 1) {
                    restCalls.push(API.get(`/admin/products?page=${p}&limit=50`));
                }
                const restResults = await Promise.all(restCalls);
                for (const r of restResults) {
                    allProducts = allProducts.concat(r.data?.data?.products || []);
                }
            }

            setProducts(allProducts);
            const drafts = {};
            for (const prod of allProducts) {
                for (const v of prod.variants || []) {
                    drafts[`${prod._id}:${v._id}`] = String(v.stock ?? 0);
                }
            }
            setStockDrafts(drafts);
        } catch (err) {
            if (err.response?.status === 401) {
                logout();
                navigate("/admin/login", { replace: true });
                return;
            }
            setError(err.response?.data?.message || "Failed to load inventory.");
        } finally {
            setLoading(false);
        }
    }, [logout, navigate]);

    useEffect(() => {
        fetchInventory();
    }, [fetchInventory]);

    const allVariants = useMemo(() => {
        const rows = [];
        for (const prod of products) {
            for (const v of prod.variants || []) {
                rows.push({
                    key: `${prod._id}:${v._id}`,
                    productId: prod._id,
                    productName: prod.name,
                    productSlug: prod.slug,
                    productImage: prod.images?.[0] || "",
                    isProductActive: prod.isActive,
                    variantId: v._id,
                    size: v.size,
                    sku: v.sku,
                    price: Number(v.price || 0),
                    stock: Number(v.stock || 0)
                });
            }
        }
        return rows.sort((a, b) => a.stock - b.stock || a.productName.localeCompare(b.productName));
    }, [products]);

    const summary = useMemo(() => {
        let lowCount = 0;
        let outCount = 0;
        let totalValue = 0;
        for (const row of allVariants) {
            if (row.stock === 0) outCount += 1;
            else if (row.stock <= LOW_STOCK_THRESHOLD) lowCount += 1;
            totalValue += row.stock * row.price;
        }
        return {
            totalSkus: allVariants.length,
            totalProducts: products.length,
            lowCount,
            outCount,
            totalValue
        };
    }, [allVariants, products.length]);

    const filteredRows = useMemo(() => {
        const q = search.trim().toLowerCase();
        return allVariants.filter((row) => {
            if (q) {
                const matchName = row.productName.toLowerCase().includes(q);
                const matchSku = String(row.sku || "").toLowerCase().includes(q);
                const matchSize = String(row.size || "").toLowerCase().includes(q);
                if (!matchName && !matchSku && !matchSize) return false;
            }
            if (stockFilter === "attention") return row.stock <= LOW_STOCK_THRESHOLD;
            if (stockFilter === "out") return row.stock === 0;
            if (stockFilter === "low") return row.stock > 0 && row.stock <= LOW_STOCK_THRESHOLD;
            if (stockFilter === "in") return row.stock > LOW_STOCK_THRESHOLD;
            return true;
        });
    }, [allVariants, search, stockFilter]);

    const handleSaveStock = async (row) => {
        const raw = stockDrafts[row.key];
        const parsed = Number(raw);
        if (!Number.isInteger(parsed) || parsed < 0) {
            setFeedback({
                type: "error",
                text: `Stock for ${row.productName} (${row.size}) must be a non-negative whole number.`
            });
            return;
        }

        setSavingKey(row.key);
        setFeedback({ type: "", text: "" });
        try {
            await API.patch(`/admin/products/${row.productId}/variants/${row.variantId}/stock`, {
                stock: parsed
            });
            setProducts((prev) =>
                prev.map((prod) =>
                    prod._id === row.productId
                        ? {
                              ...prod,
                              variants: (prod.variants || []).map((v) =>
                                  v._id === row.variantId ? { ...v, stock: parsed } : v
                              )
                          }
                        : prod
                )
            );
            setFeedback({
                type: "success",
                text: `Updated ${row.productName} (${row.size}) stock to ${parsed}.`
            });
        } catch (err) {
            setFeedback({
                type: "error",
                text: err.response?.data?.message || "Failed to update stock."
            });
        } finally {
            setSavingKey("");
        }
    };

    const handleExportCsv = () => {
        if (!filteredRows.length) return;
        const headers = [
            "Product",
            "Size",
            "SKU",
            "Unit Price (INR)",
            "Stock on Hand",
            "Stock Value (INR)",
            "Status"
        ];
        const escapeCell = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
        const rows = filteredRows.map((r) => [
            r.productName,
            r.size,
            r.sku,
            (r.price / 100).toFixed(2),
            r.stock,
            ((r.stock * r.price) / 100).toFixed(2),
            r.stock === 0 ? "Out of Stock" : r.stock <= LOW_STOCK_THRESHOLD ? "Low Stock" : "In Stock"
        ]);
        const csv = [headers, ...rows].map((r) => r.map(escapeCell).join(",")).join("\n");
        const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "aurelia-inventory.csv";
        a.click();
        URL.revokeObjectURL(url);
    };

    if (loading) {
        return (
            <div className="space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {[0, 1, 2, 3].map((n) => (
                        <div
                            key={n}
                            className="h-24 bg-surface-container-lowest border border-outline-variant/70 rounded-sm animate-pulse"
                        />
                    ))}
                </div>
                <div className="h-80 bg-surface-container-lowest border border-outline-variant/70 rounded-sm animate-pulse" />
            </div>
        );
    }

    if (error) {
        return (
            <div className="max-w-lg bg-surface-container-lowest border border-outline-variant rounded-sm p-8 text-center mx-auto my-8">
                <AlertTriangle className="w-8 h-8 text-[#991B1B] mx-auto mb-2" />
                <p className="text-xs sm:text-sm text-on-surface-variant mb-4">{error}</p>
                <button
                    type="button"
                    onClick={fetchInventory}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-sm bg-charcoal text-on-charcoal text-xs font-semibold uppercase tracking-wider cursor-pointer"
                >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Retry</span>
                </button>
            </div>
        );
    }

    return (
        <div className="space-y-5">
            {/* Top Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-on-surface-variant tabular-nums">
                    Showing <strong className="text-on-surface">{filteredRows.length}</strong> of{" "}
                    <strong className="text-on-surface">{allVariants.length}</strong> SKUs
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                    <button
                        type="button"
                        onClick={handleExportCsv}
                        disabled={filteredRows.length === 0}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-sm border border-charcoal text-charcoal hover:bg-charcoal hover:text-on-charcoal disabled:opacity-40 text-xs font-semibold uppercase tracking-wider cursor-pointer transition-colors"
                    >
                        <Download className="w-3.5 h-3.5" />
                        <span>Export CSV</span>
                    </button>
                    <button
                        type="button"
                        onClick={fetchInventory}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-sm border border-outline-variant bg-surface-container-lowest text-xs font-semibold uppercase tracking-wider text-on-surface hover:border-charcoal cursor-pointer"
                    >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Refresh</span>
                    </button>
                </div>
            </div>

            {feedback.text && (
                <div
                    role="alert"
                    className={`px-4 py-3 rounded-sm text-xs font-medium flex items-center gap-2 ${
                        feedback.type === "success"
                            ? "bg-emerald-50 border border-emerald-200 text-emerald-800"
                            : "bg-[#FEE2E2] border border-[#FCA5A5] text-[#991B1B]"
                    }`}
                >
                    {feedback.type === "success" ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                    )}
                    <span>{feedback.text}</span>
                </div>
            )}

            {/* Summary KPI Cards */}
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-surface-container-lowest border border-outline-variant/80 rounded-sm p-5">
                    <p className="font-label text-[11px] font-semibold uppercase tracking-[0.14em] text-on-surface-variant">
                        Total SKUs
                    </p>
                    <p className="font-headline text-3xl font-semibold text-on-surface mt-1.5 tabular-nums">
                        {summary.totalSkus}
                    </p>
                    <p className="text-[11px] text-on-surface-variant mt-1">
                        Across {summary.totalProducts} products
                    </p>
                </div>

                <div className="bg-surface-container-lowest border border-outline-variant/80 rounded-sm p-5">
                    <p className="font-label text-[11px] font-semibold uppercase tracking-[0.14em] text-on-surface-variant">
                        Low Stock (≤ {LOW_STOCK_THRESHOLD})
                    </p>
                    <p className="font-headline text-3xl font-semibold text-amber-800 mt-1.5 tabular-nums">
                        {summary.lowCount}
                    </p>
                    <p className="text-[11px] text-amber-800 mt-1">Below reorder threshold</p>
                </div>

                <div className="bg-surface-container-lowest border border-outline-variant/80 rounded-sm p-5">
                    <p className="font-label text-[11px] font-semibold uppercase tracking-[0.14em] text-on-surface-variant">
                        Out of Stock
                    </p>
                    <p className="font-headline text-3xl font-semibold text-[#991B1B] mt-1.5 tabular-nums">
                        {summary.outCount}
                    </p>
                    <p className="text-[11px] text-on-surface-variant mt-1">
                        Unavailable on storefront
                    </p>
                </div>

                <div className="bg-surface-container-lowest border border-outline-variant/80 rounded-sm p-5">
                    <p className="font-label text-[11px] font-semibold uppercase tracking-[0.14em] text-on-surface-variant">
                        Total Stock Value
                    </p>
                    <p className="font-headline text-3xl font-semibold text-on-surface mt-1.5 tabular-nums">
                        {formatPaise(summary.totalValue)}
                    </p>
                    <p className="text-[11px] text-emerald-800 mt-1">Retail inventory valuation</p>
                </div>
            </section>

            {/* Filter Bar */}
            <div className="bg-surface-container-lowest border border-outline-variant/80 rounded-sm p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="relative flex-1">
                    <Search className="w-4 h-4 text-outline absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search by product name, SKU, or size..."
                        className="w-full pl-9 pr-9 py-2 rounded-sm bg-surface border border-outline-variant text-xs sm:text-sm focus:outline-none focus:border-charcoal"
                    />
                    {search && (
                        <button
                            type="button"
                            onClick={() => setSearch("")}
                            aria-label="Clear search"
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface cursor-pointer"
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>
                    )}
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                    <select
                        value={stockFilter}
                        onChange={(e) => setStockFilter(e.target.value)}
                        aria-label="Filter by stock status"
                        className="px-3 py-2 rounded-sm bg-surface border border-outline-variant text-xs focus:outline-none focus:border-charcoal"
                    >
                        <option value="">All Stock Levels</option>
                        <option value="attention">Needs Restock (≤ {LOW_STOCK_THRESHOLD})</option>
                        <option value="out">Out of Stock (0)</option>
                        <option value="low">Low Stock (1–{LOW_STOCK_THRESHOLD})</option>
                        <option value="in">In Stock (&gt; {LOW_STOCK_THRESHOLD})</option>
                    </select>

                    {(search || stockFilter) && (
                        <button
                            type="button"
                            onClick={() => {
                                setSearch("");
                                setStockFilter("");
                            }}
                            className="inline-flex items-center gap-1 px-3 py-2 rounded-sm border border-outline-variant text-xs font-medium text-on-surface hover:border-charcoal cursor-pointer"
                        >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Clear</span>
                        </button>
                    )}
                </div>
            </div>

            {/* Variants Table */}
            {filteredRows.length === 0 ? (
                <div className="bg-surface-container-lowest border border-outline-variant rounded-sm p-10 text-center space-y-2">
                    <Warehouse className="w-7 h-7 text-outline mx-auto" />
                    <p className="font-headline text-2xl font-semibold text-on-surface">
                        No matching SKUs
                    </p>
                    <p className="text-xs text-on-surface-variant">
                        Try clearing your search or stock level filter.
                    </p>
                </div>
            ) : (
                <div className="bg-surface-container-lowest border border-outline-variant/80 rounded-sm overflow-x-auto">
                    <table className="w-full text-left border-collapse min-w-[700px]">
                        <thead>
                            <tr className="border-b border-outline-variant/70 text-[10px] font-label font-semibold uppercase tracking-[0.14em] text-on-surface-variant bg-surface-container-low/60">
                                <th className="py-3 px-4">Product</th>
                                <th className="py-3 px-4">Size</th>
                                <th className="py-3 px-4">SKU</th>
                                <th className="py-3 px-4">Unit Price</th>
                                <th className="py-3 px-4">Stock on Hand</th>
                                <th className="py-3 px-4">Status</th>
                                <th className="py-3 px-4 text-right">Action</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-outline-variant/50 text-xs">
                            {filteredRows.map((row) => {
                                const isOut = row.stock === 0;
                                const isLow = row.stock > 0 && row.stock <= LOW_STOCK_THRESHOLD;
                                const draftVal = stockDrafts[row.key] ?? String(row.stock);
                                const isDirty = Number(draftVal) !== row.stock;
                                const isSaving = savingKey === row.key;

                                return (
                                    <tr
                                        key={row.key}
                                        className={
                                            isOut || isLow
                                                ? "bg-red-50/40 hover:bg-red-50/60"
                                                : "hover:bg-surface/60"
                                        }
                                    >
                                        <td className="py-3 px-4">
                                            <div className="flex items-center gap-3">
                                                <div className="w-10 h-12 rounded-sm bg-surface-container-low border border-outline-variant/60 overflow-hidden shrink-0">
                                                    {row.productImage && (
                                                        <img
                                                            src={optimizeCloudinaryUrl(row.productImage, {
                                                                width: 140
                                                            })}
                                                            alt={row.productName}
                                                            loading="lazy"
                                                            decoding="async"
                                                            className="w-full h-full object-cover"
                                                        />
                                                    )}
                                                </div>
                                                <div className="min-w-0">
                                                    <Link
                                                        to={`/admin/products/${row.productId}/edit`}
                                                        className="font-semibold text-on-surface hover:text-primary-text truncate block max-w-[200px]"
                                                    >
                                                        {row.productName}
                                                    </Link>
                                                    {!row.isProductActive && (
                                                        <span className="text-[10px] text-on-surface-variant uppercase">
                                                            Inactive product
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </td>
                                        <td className="py-3 px-4 tabular-nums">{row.size}</td>
                                        <td className="py-3 px-4 font-mono text-on-surface-variant tabular-nums">
                                            {row.sku}
                                        </td>
                                        <td className="py-3 px-4 font-semibold tabular-nums">
                                            {formatPaise(row.price)}
                                        </td>
                                        <td className="py-3 px-4">
                                            <input
                                                type="number"
                                                min="0"
                                                step="1"
                                                value={draftVal}
                                                onChange={(e) =>
                                                    setStockDrafts((prev) => ({
                                                        ...prev,
                                                        [row.key]: e.target.value
                                                    }))
                                                }
                                                aria-label={`Stock on hand for ${row.sku}`}
                                                className="w-20 px-2.5 py-1 rounded-sm border border-outline-variant bg-surface-container-lowest tabular-nums focus:outline-none focus:border-charcoal"
                                            />
                                        </td>
                                        <td className="py-3 px-4 whitespace-nowrap">
                                            <span
                                                className={`inline-block px-2.5 py-0.5 rounded-full border text-[10px] font-semibold uppercase tracking-wider ${
                                                    isOut
                                                        ? "bg-red-50 text-[#991B1B] border-red-200"
                                                        : isLow
                                                          ? "bg-amber-50 text-amber-800 border-amber-200"
                                                          : "bg-emerald-50 text-emerald-800 border-emerald-200"
                                                }`}
                                            >
                                                {isOut ? "Out of Stock" : isLow ? "Low Stock" : "In Stock"}
                                            </span>
                                        </td>
                                        <td className="py-3 px-4 text-right whitespace-nowrap">
                                            <button
                                                type="button"
                                                disabled={isSaving || !isDirty}
                                                onClick={() => handleSaveStock(row)}
                                                className="px-3 py-1.5 rounded-sm bg-charcoal text-on-charcoal hover:bg-primary hover:text-on-primary disabled:opacity-35 text-[11px] font-semibold uppercase tracking-wider cursor-pointer transition-colors"
                                            >
                                                {isSaving ? "Saving..." : "Save"}
                                            </button>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}
