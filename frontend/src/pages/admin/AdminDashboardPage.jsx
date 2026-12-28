import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
    AlertTriangle,
    ArrowRight,
    BarChart3,
    FolderTree,
    IndianRupee,
    Package,
    Plus,
    Receipt,
    RefreshCw,
    ShoppingBag,
    ShoppingCart,
    TicketPercent,
    Truck,
    Users
} from "lucide-react";
import API, { formatPaise } from "../../api/api";
import { useAuth } from "../../context/AuthContext";

const ORDER_STATUS_STYLES = {
    Pending: "bg-amber-50 text-amber-800 border-amber-200",
    Confirmed: "bg-sky-50 text-sky-800 border-sky-200",
    Processing: "bg-indigo-50 text-indigo-800 border-indigo-200",
    Shipped: "bg-purple-50 text-purple-800 border-purple-200",
    Delivered: "bg-emerald-50 text-emerald-800 border-emerald-200",
    Cancelled: "bg-red-50 text-[#991B1B] border-red-200"
};

const PAYMENT_STATUS_STYLES = {
    Pending: "bg-amber-50 text-amber-800 border-amber-200",
    Paid: "bg-emerald-50 text-emerald-800 border-emerald-200",
    Failed: "bg-red-50 text-[#991B1B] border-red-200",
    Refunded: "bg-stone-100 text-stone-700 border-stone-300"
};

const ALL_ORDER_STATUSES = [
    "Pending",
    "Confirmed",
    "Processing",
    "Shipped",
    "Delivered",
    "Cancelled"
];

const PERIOD_OPTIONS = [
    { label: "7 days", value: 7 },
    { label: "30 days", value: 30 },
    { label: "90 days", value: 90 }
];

function SalesTrendChart({ data = [] }) {
    if (!data.length) {
        return (
            <div className="h-52 flex items-center justify-center text-xs text-on-surface-variant border border-dashed border-outline-variant/70 rounded-sm bg-surface/50">
                No order activity recorded in this period yet.
            </div>
        );
    }

    const width = 640;
    const height = 210;
    const padLeft = 52;
    const padRight = 18;
    const padTop = 18;
    const padBottom = 28;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;

    const maxRev = Math.max(...data.map((d) => Number(d.revenue || 0)), 100);
    const maxOrders = Math.max(...data.map((d) => Number(d.orders || 0)), 1);

    const toX = (idx) =>
        data.length === 1
            ? padLeft + plotW / 2
            : padLeft + (idx / (data.length - 1)) * plotW;

    const revPoints = data.map((d, idx) => {
        const x = toX(idx);
        const y = padTop + plotH - (Number(d.revenue || 0) / maxRev) * plotH;
        return { x, y, ...d };
    });

    const orderPoints = data.map((d, idx) => {
        const x = toX(idx);
        const y = padTop + plotH - (Number(d.orders || 0) / maxOrders) * plotH;
        return { x, y };
    });

    const revPolyline = revPoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
    const orderPolyline = orderPoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
    const revArea =
        revPoints.length > 1
            ? `M${revPoints[0].x.toFixed(1)},${(padTop + plotH).toFixed(1)} L${revPoints
                  .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
                  .join(" L")} L${revPoints[revPoints.length - 1].x.toFixed(1)},${(padTop + plotH).toFixed(1)} Z`
            : "";

    const yTicks = [1, 0.5, 0].map((ratio) => ({
        y: padTop + plotH - ratio * plotH,
        label: formatPaise(Math.round(maxRev * ratio))
    }));

    const labelStep = Math.max(1, Math.ceil(data.length / 6));

    return (
        <div className="w-full overflow-x-auto">
            <svg
                viewBox={`0 0 ${width} ${height}`}
                className="w-full min-w-[440px] h-52 overflow-visible"
                role="img"
                aria-label="Sales performance chart showing revenue and orders"
            >
                <defs>
                    <linearGradient id="dashRevFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#B8964F" stopOpacity="0.24" />
                        <stop offset="100%" stopColor="#B8964F" stopOpacity="0" />
                    </linearGradient>
                </defs>

                {yTicks.map((t, i) => (
                    <g key={i}>
                        <line
                            x1={padLeft}
                            y1={t.y}
                            x2={width - padRight}
                            y2={t.y}
                            stroke="#D1C5B4"
                            strokeWidth="1"
                            strokeDasharray={i === 2 ? undefined : "3 3"}
                        />
                        <text
                            x={padLeft - 8}
                            y={t.y + 3}
                            textAnchor="end"
                            fill="#4D4639"
                            fontSize="10"
                        >
                            {t.label}
                        </text>
                    </g>
                ))}

                {revArea && <path d={revArea} fill="url(#dashRevFill)" />}
                {revPoints.length > 1 && (
                    <>
                        <polyline
                            fill="none"
                            stroke="#B8964F"
                            strokeWidth="2.5"
                            points={revPolyline}
                        />
                        <polyline
                            fill="none"
                            stroke="#0F3D33"
                            strokeWidth="1.8"
                            strokeDasharray="5 3"
                            points={orderPolyline}
                        />
                    </>
                )}

                {revPoints.map((p, idx) => (
                    <g key={p.date}>
                        <circle
                            cx={p.x}
                            cy={p.y}
                            r={idx === revPoints.length - 1 ? 4 : 3}
                            fill="#B8964F"
                            stroke="#FEFCF8"
                            strokeWidth="1.2"
                        >
                            <title>{`${p.date}: ${formatPaise(p.revenue)} (${p.orders} orders)`}</title>
                        </circle>
                        {(idx % labelStep === 0 || idx === revPoints.length - 1) && (
                            <text
                                x={p.x}
                                y={height - 6}
                                textAnchor="middle"
                                fill="#4D4639"
                                fontSize="10"
                            >
                                {new Date(p.date).toLocaleDateString("en-IN", {
                                    day: "2-digit",
                                    month: "short"
                                })}
                            </text>
                        )}
                    </g>
                ))}
            </svg>
        </div>
    );
}

const isOrderAwaitingDispatch = (order) =>
    order?.orderStatus === "Confirmed" ||
    order?.orderStatus === "Processing" ||
    (order?.orderStatus === "Pending" &&
        (order?.paymentMethod === "COD" || order?.paymentStatus === "Paid"));

export default function AdminDashboardPage() {
    const navigate = useNavigate();
    const { logout } = useAuth();

    const [days, setDays] = useState(30);
    const [stats, setStats] = useState(null);
    const [analytics, setAnalytics] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const fetchDashboard = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const [statsRes, analyticsRes] = await Promise.all([
                API.get("/admin/dashboard/stats"),
                API.get(`/admin/dashboard/analytics?days=${days}`)
            ]);
            setStats(statsRes.data?.data || null);
            setAnalytics(analyticsRes.data?.data || null);
        } catch (err) {
            if (err.response?.status === 401) {
                logout();
                navigate("/admin/login", { replace: true });
                return;
            }
            setError(
                err.response?.data?.message || "Unable to load dashboard statistics right now."
            );
        } finally {
            setLoading(false);
        }
    }, [days, logout, navigate]);

    useEffect(() => {
        fetchDashboard();
    }, [fetchDashboard]);

    const derived = useMemo(() => {
        const ordersByStatus = stats?.ordersByStatus || {};
        const totalOrders = Object.values(ordersByStatus).reduce(
            (sum, count) => sum + Number(count || 0),
            0
        );
        const lowStockVariants = stats?.lowStockVariants || [];
        const outOfStockCount = lowStockVariants.filter((v) => v.stock === 0).length;
        const ordersToShip =
            stats?.ordersAwaitingDispatch ??
            ((ordersByStatus.Confirmed || 0) + (ordersByStatus.Processing || 0));
        const periodSummary = analytics?.summary || {};
        const periodAov = periodSummary.avgOrderValue || 0;

        return {
            ordersByStatus,
            totalOrders,
            pendingOrders: ordersByStatus.Pending || 0,
            ordersToShip,
            lowStockVariants,
            outOfStockCount,
            lowStockOnlyCount: lowStockVariants.length - outOfStockCount,
            periodAov,
            periodOrders: periodSummary.totalOrders || 0
        };
    }, [stats, analytics]);

    if (loading) {
        return (
            <div className="space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                    {[0, 1, 2, 3, 4, 5].map((n) => (
                        <div
                            key={n}
                            className="bg-surface-container-lowest border border-outline-variant/70 rounded-sm p-5 animate-pulse space-y-3"
                        >
                            <div className="h-3 w-24 bg-surface-container-high rounded" />
                            <div className="h-7 w-32 bg-surface-container-high rounded" />
                            <div className="h-3 w-40 bg-surface-container-high rounded" />
                        </div>
                    ))}
                </div>
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                    <div className="xl:col-span-8 h-72 bg-surface-container-lowest border border-outline-variant/70 rounded-sm animate-pulse" />
                    <div className="xl:col-span-4 h-72 bg-surface-container-lowest border border-outline-variant/70 rounded-sm animate-pulse" />
                </div>
            </div>
        );
    }

    if (error) {
        return (
            <div className="max-w-lg bg-surface-container-lowest border border-outline-variant rounded-sm p-8 text-center mx-auto my-8">
                <AlertTriangle className="w-8 h-8 text-[#991B1B] mx-auto mb-3" />
                <h2 className="font-headline text-2xl font-semibold text-on-surface mb-1.5">
                    Could Not Load Dashboard
                </h2>
                <p className="text-xs sm:text-sm text-on-surface-variant mb-5">{error}</p>
                <button
                    type="button"
                    onClick={fetchDashboard}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-sm bg-charcoal text-on-charcoal text-xs font-semibold uppercase tracking-[0.12em] hover:bg-primary hover:text-on-primary transition-colors cursor-pointer"
                >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Retry</span>
                </button>
            </div>
        );
    }

    const summaryCards = [
        {
            label: "Net Revenue (INR)",
            value: formatPaise(stats?.netRevenue || 0),
            support: `Gross ${formatPaise(stats?.grossCapturedRevenue || 0)} • Refunded ${formatPaise(
                stats?.totalRefunded || 0
            )}`,
            icon: IndianRupee
        },
        {
            label: "Total Orders",
            value: derived.totalOrders,
            support: `${derived.ordersToShip} awaiting dispatch`,
            icon: ShoppingBag
        },
        {
            label: `Avg Order Value (${days}d)`,
            value: formatPaise(derived.periodAov),
            support: `${derived.periodOrders} active orders (COD + Paid) in last ${days}d`,
            icon: Receipt
        },
        {
            label: "Active Products",
            value: stats?.totalProducts ?? 0,
            support: "Published fragrances in catalog",
            icon: Package
        },
        {
            label: "Total Customers",
            value: stats?.totalCustomers ?? 0,
            support: "Registered customer accounts",
            icon: Users
        },
        {
            label: "Low-Stock Variants",
            value: derived.lowStockVariants.length,
            support: `${derived.outOfStockCount} out of stock • ${derived.lowStockOnlyCount} low (≤ 5)`,
            icon: AlertTriangle
        }
    ];

    const recentOrders = stats?.recentOrders || [];
    const nonInrAnomalies = stats?.nonInrAnomalies || [];
    const revenueTrend = analytics?.revenueTrend || [];
    const hotProducts = (analytics?.hotProducts || []).slice(0, 5);

    return (
        <div className="space-y-6">
            {/* Top Bar: Date Range + Refresh + Primary Add Product CTA */}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-on-surface-variant">
                    Live metrics aggregated from MongoDB orders, inventory, and customer records.
                </p>
                <div className="flex flex-wrap items-center gap-2.5">
                    <div
                        role="group"
                        aria-label="Analytics period"
                        className="inline-flex rounded-sm border border-outline-variant bg-surface-container-lowest p-0.5"
                    >
                        {PERIOD_OPTIONS.map((opt) => (
                            <button
                                key={opt.value}
                                type="button"
                                onClick={() => setDays(opt.value)}
                                className={`px-3 py-1.5 rounded-sm text-[11px] font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                                    days === opt.value
                                        ? "bg-charcoal text-gold-on-dark"
                                        : "text-on-surface-variant hover:text-on-surface"
                                }`}
                            >
                                {opt.label}
                            </button>
                        ))}
                    </div>

                    <button
                        type="button"
                        onClick={fetchDashboard}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-sm border border-outline-variant bg-surface-container-lowest text-xs font-semibold uppercase tracking-wider text-on-surface hover:border-charcoal transition-colors cursor-pointer"
                    >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Refresh</span>
                    </button>

                    <Link
                        to="/admin/products/new"
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-sm bg-primary text-on-primary hover:bg-primary-hover text-xs font-semibold uppercase tracking-wider transition-colors"
                    >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Product</span>
                    </Link>
                </div>
            </div>

            {/* A. Summary Cards */}
            <section
                aria-label="Key store metrics"
                className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4"
            >
                {summaryCards.map((card) => {
                    const Icon = card.icon;
                    return (
                        <div
                            key={card.label}
                            className="bg-surface-container-lowest border border-outline-variant/80 rounded-sm p-5 flex items-start justify-between gap-4"
                        >
                            <div className="min-w-0">
                                <p className="font-label text-[11px] font-semibold uppercase tracking-[0.14em] text-on-surface-variant">
                                    {card.label}
                                </p>
                                <p className="font-headline text-3xl font-semibold text-on-surface mt-1.5 tabular-nums">
                                    {card.value}
                                </p>
                                <p className="text-[11px] text-on-surface-variant mt-1.5 truncate">
                                    {card.support}
                                </p>
                            </div>
                            <div className="w-9 h-9 rounded-sm bg-surface-container-low border border-outline-variant/60 flex items-center justify-center shrink-0">
                                <Icon className="w-4 h-4 text-primary-text" />
                            </div>
                        </div>
                    );
                })}
            </section>

            {/* Non-INR Payment Anomaly Notice */}
            {nonInrAnomalies.length > 0 && (
                <div className="bg-amber-50 border border-amber-200 rounded-sm p-4 text-xs text-amber-900">
                    <p className="font-semibold uppercase tracking-wider mb-1">
                        Non-INR Payment Anomalies Detected (Excluded from INR Revenue)
                    </p>
                    <div className="flex flex-wrap gap-4">
                        {nonInrAnomalies.map((row) => (
                            <span key={row.currency}>
                                {row.currency}: {row.count} event(s) — Captured {row.totalCaptured} /
                                Refunded {row.totalRefunded}
                            </span>
                        ))}
                    </div>
                </div>
            )}

            {/* B. Sales Performance Trend + Top Selling Products */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                <section className="xl:col-span-8 bg-surface-container-lowest border border-outline-variant/80 rounded-sm p-5 sm:p-6 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-4 border-b border-outline-variant/60">
                        <div>
                            <h2 className="font-headline text-xl font-semibold text-on-surface">
                                Sales Performance (Revenue vs Orders)
                            </h2>
                            <p className="text-xs text-on-surface-variant">
                                Daily trend over the last {days} days
                            </p>
                        </div>
                        <div className="flex items-center gap-4 text-[11px] font-semibold">
                            <span className="inline-flex items-center gap-1.5 text-on-surface">
                                <span className="w-3 h-0.5 bg-[#B8964F] inline-block" />
                                Revenue (₹)
                            </span>
                            <span className="inline-flex items-center gap-1.5 text-on-surface">
                                <span className="w-3 h-0.5 bg-[#0F3D33] inline-block" />
                                Orders
                            </span>
                            <Link
                                to="/admin/analytics"
                                className="inline-flex items-center gap-1 text-primary-text hover:text-on-surface uppercase tracking-wider"
                            >
                                <span>Full Analytics</span>
                                <ArrowRight className="w-3.5 h-3.5" />
                            </Link>
                        </div>
                    </div>

                    <SalesTrendChart data={revenueTrend} />
                </section>

                <section className="xl:col-span-4 bg-surface-container-lowest border border-outline-variant/80 rounded-sm p-5 sm:p-6 min-w-0">
                    <div className="flex items-center justify-between gap-2 pb-4 mb-4 border-b border-outline-variant/60">
                        <div>
                            <h2 className="font-headline text-xl font-semibold text-on-surface">
                                Top Selling Products
                            </h2>
                            <p className="text-xs text-on-surface-variant">Last {days} days</p>
                        </div>
                        <Link
                            to="/admin/analytics"
                            className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-primary-text hover:text-on-surface"
                        >
                            <span>View All</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                    </div>

                    {hotProducts.length === 0 ? (
                        <p className="text-xs text-on-surface-variant py-8 text-center">
                            No product sales recorded in this period.
                        </p>
                    ) : (
                        <div className="divide-y divide-outline-variant/60">
                            {hotProducts.map((item, idx) => (
                                <div
                                    key={`${item.productId || item.productName}-${item.size || idx}`}
                                    className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                                >
                                    <div className="min-w-0">
                                        {item.productId ? (
                                            <Link
                                                to={`/admin/products/${item.productId}/edit`}
                                                className="text-xs font-semibold text-on-surface hover:text-primary-text truncate block"
                                            >
                                                {item.productName} {item.size ? `(${item.size})` : ""}
                                            </Link>
                                        ) : (
                                            <p className="text-xs font-semibold text-on-surface truncate">
                                                {item.productName} {item.size ? `(${item.size})` : ""}
                                            </p>
                                        )}
                                        <p className="text-[11px] text-on-surface-variant tabular-nums">
                                            {item.unitsSold} sold • {item.orderCount} orders
                                        </p>
                                    </div>
                                    <span className="text-xs font-semibold text-on-surface tabular-nums shrink-0">
                                        {formatPaise(item.revenue)}
                                    </span>
                                </div>
                            ))}
                        </div>
                    )}
                </section>
            </div>

            {/* C. Order Status Breakdown + Pending Actions & Quick Shortcuts */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                <section className="xl:col-span-7 bg-surface-container-lowest border border-outline-variant/80 rounded-sm p-5 sm:p-6">
                    <div className="flex items-center justify-between gap-2 pb-4 mb-4 border-b border-outline-variant/60">
                        <div>
                            <h2 className="font-headline text-xl font-semibold text-on-surface">
                                Orders by Status
                            </h2>
                            <p className="text-xs text-on-surface-variant">
                                Distribution across fulfillment stages
                            </p>
                        </div>
                        <Link
                            to="/admin/orders"
                            className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-primary-text hover:text-on-surface"
                        >
                            <span>Orders</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                    </div>

                    {derived.totalOrders === 0 ? (
                        <p className="text-xs text-on-surface-variant py-6 text-center">
                            No orders placed yet.
                        </p>
                    ) : (
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                            {ALL_ORDER_STATUSES.map((status) => {
                                const count = derived.ordersByStatus[status] || 0;
                                const pct =
                                    derived.totalOrders > 0
                                        ? Math.round((count / derived.totalOrders) * 100)
                                        : 0;
                                return (
                                    <Link
                                        key={status}
                                        to={`/admin/orders?status=${encodeURIComponent(status)}`}
                                        className="p-3.5 rounded-sm border border-outline-variant/70 bg-surface hover:border-charcoal transition-colors block"
                                    >
                                        <span
                                            className={`inline-block px-2 py-0.5 rounded-[2px] border text-[10px] font-semibold uppercase tracking-wider ${
                                                ORDER_STATUS_STYLES[status]
                                            }`}
                                        >
                                            {status}
                                        </span>
                                        <p className="font-headline text-2xl font-semibold text-on-surface mt-2 tabular-nums">
                                            {count}
                                        </p>
                                        <p className="text-[11px] text-on-surface-variant">
                                            {pct}% of total
                                        </p>
                                    </Link>
                                );
                            })}
                        </div>
                    )}
                </section>

                {/* Pending Actions & Quick Shortcuts */}
                <section className="xl:col-span-5 bg-surface-container-lowest border border-outline-variant/80 rounded-sm p-5 sm:p-6 flex flex-col justify-between gap-4">
                    <div>
                        <div className="pb-4 mb-4 border-b border-outline-variant/60 flex items-center justify-between">
                            <div>
                                <h2 className="font-headline text-xl font-semibold text-on-surface">
                                    Pending Actions
                                </h2>
                                <p className="text-xs text-on-surface-variant">
                                    Operational tasks requiring attention
                                </p>
                            </div>
                        </div>

                        <div className="space-y-2.5">
                            <div className="p-3 rounded-sm border border-outline-variant/70 bg-surface flex items-center justify-between gap-3">
                                <div className="flex items-center gap-3 min-w-0">
                                    <Truck className="w-4 h-4 text-primary-text shrink-0" />
                                    <div className="min-w-0">
                                        <p className="text-xs font-semibold text-on-surface">
                                            Orders Awaiting Dispatch
                                        </p>
                                        <p className="text-[11px] text-on-surface-variant tabular-nums">
                                            {derived.ordersToShip} active (Pending / Confirmed / Processing)
                                        </p>
                                    </div>
                                </div>
                                <Link
                                    to="/admin/orders"
                                    className="px-3 py-1.5 rounded-sm bg-primary text-on-primary hover:bg-primary-hover text-[11px] font-semibold uppercase tracking-wider shrink-0"
                                >
                                    Manage
                                </Link>
                            </div>

                            <div className="p-3 rounded-sm border border-outline-variant/70 bg-surface flex items-center justify-between gap-3">
                                <div className="flex items-center gap-3 min-w-0">
                                    <AlertTriangle className="w-4 h-4 text-[#991B1B] shrink-0" />
                                    <div className="min-w-0">
                                        <p className="text-xs font-semibold text-on-surface">
                                            Low / Out-of-Stock Variants
                                        </p>
                                        <p className="text-[11px] text-on-surface-variant tabular-nums">
                                            {derived.lowStockVariants.length} variants at ≤ 5 units
                                        </p>
                                    </div>
                                </div>
                                <Link
                                    to="/admin/products"
                                    className="px-3 py-1.5 rounded-sm border border-charcoal text-charcoal hover:bg-charcoal hover:text-on-charcoal text-[11px] font-semibold uppercase tracking-wider shrink-0 transition-colors"
                                >
                                    Restock
                                </Link>
                            </div>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-outline-variant/60">
                        {[
                            { label: "Categories", to: "/admin/categories", icon: FolderTree },
                            { label: "Coupons", to: "/admin/coupons", icon: TicketPercent },
                            { label: "Analytics", to: "/admin/analytics", icon: BarChart3 },
                            { label: "All Orders", to: "/admin/orders", icon: ShoppingCart }
                        ].map((shortcut) => {
                            const Icon = shortcut.icon;
                            return (
                                <Link
                                    key={shortcut.label}
                                    to={shortcut.to}
                                    className="px-3 py-2 rounded-sm border border-outline-variant/80 bg-surface hover:border-charcoal transition-colors flex items-center gap-2 text-xs font-semibold text-on-surface"
                                >
                                    <Icon className="w-3.5 h-3.5 text-primary-text shrink-0" />
                                    <span className="truncate">{shortcut.label}</span>
                                </Link>
                            );
                        })}
                    </div>
                </section>
            </div>

            {/* D. Recent Orders + E. Inventory Alerts */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                <section className="xl:col-span-8 bg-surface-container-lowest border border-outline-variant/80 rounded-sm p-5 sm:p-6 min-w-0">
                    <div className="flex items-center justify-between gap-3 pb-4 mb-4 border-b border-outline-variant/60">
                        <div>
                            <h2 className="font-headline text-xl font-semibold text-on-surface">
                                Recent Orders
                            </h2>
                            <p className="text-xs text-on-surface-variant">
                                Latest customer orders across COD and Razorpay
                            </p>
                        </div>
                        <Link
                            to="/admin/orders"
                            className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-primary-text hover:text-on-surface shrink-0"
                        >
                            <span>View All</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                    </div>

                    {recentOrders.length === 0 ? (
                        <p className="text-xs text-on-surface-variant py-8 text-center">
                            No recent orders to display.
                        </p>
                    ) : (
                        <div className="overflow-x-auto -mx-2 px-2">
                            <table className="w-full text-left border-collapse min-w-[640px]">
                                <thead>
                                    <tr className="border-b border-outline-variant/70 text-[10px] font-label font-semibold uppercase tracking-[0.14em] text-on-surface-variant">
                                        <th className="py-2.5 pr-4">Order</th>
                                        <th className="py-2.5 pr-4">Customer</th>
                                        <th className="py-2.5 pr-4">Date</th>
                                        <th className="py-2.5 pr-4">Amount</th>
                                        <th className="py-2.5 pr-4">Payment</th>
                                        <th className="py-2.5 pr-4">Status</th>
                                        <th className="py-2.5 text-right">Action</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-outline-variant/50 text-xs">
                                    {recentOrders.map((order) => (
                                        <tr key={order._id} className="hover:bg-surface/60">
                                            <td className="py-3 pr-4 font-mono font-semibold text-on-surface whitespace-nowrap">
                                                <Link
                                                    to={`/admin/orders/${order._id}`}
                                                    className="hover:text-primary-text"
                                                >
                                                    {order.orderNumber}
                                                </Link>
                                            </td>
                                            <td className="py-3 pr-4">
                                                <p className="font-medium text-on-surface truncate max-w-[150px]">
                                                    {order.user?.name || "Customer"}
                                                </p>
                                                <p className="text-[11px] text-on-surface-variant truncate max-w-[150px]">
                                                    {order.user?.email || "—"}
                                                </p>
                                            </td>
                                            <td className="py-3 pr-4 text-on-surface-variant whitespace-nowrap">
                                                {new Date(order.createdAt).toLocaleDateString("en-IN", {
                                                    day: "2-digit",
                                                    month: "short",
                                                    year: "numeric"
                                                })}
                                            </td>
                                            <td className="py-3 pr-4 font-semibold text-on-surface tabular-nums whitespace-nowrap">
                                                {formatPaise(order.totalAmount)}
                                            </td>
                                            <td className="py-3 pr-4 whitespace-nowrap">
                                                <span
                                                    className={`inline-block px-2 py-0.5 rounded-[2px] border text-[10px] font-semibold uppercase tracking-wider ${
                                                        PAYMENT_STATUS_STYLES[order.paymentStatus] ||
                                                        "bg-stone-100 text-stone-700 border-stone-200"
                                                    }`}
                                                >
                                                    {order.paymentMethod} • {order.paymentStatus}
                                                </span>
                                            </td>
                                            <td className="py-3 pr-4 whitespace-nowrap">
                                                <span
                                                    className={`inline-block px-2 py-0.5 rounded-[2px] border text-[10px] font-semibold uppercase tracking-wider ${
                                                        ORDER_STATUS_STYLES[order.orderStatus] ||
                                                        "bg-stone-100 text-stone-700 border-stone-200"
                                                    }`}
                                                >
                                                    {order.orderStatus}
                                                </span>
                                            </td>
                                            <td className="py-3 text-right whitespace-nowrap">
                                                <Link
                                                    to={`/admin/orders/${order._id}`}
                                                    className="font-label text-[11px] font-semibold uppercase tracking-wider text-primary-text hover:underline"
                                                >
                                                    {isOrderAwaitingDispatch(order)
                                                        ? "Dispatch"
                                                        : "Details"}
                                                </Link>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>

                {/* Inventory Alerts */}
                <section className="xl:col-span-4 bg-surface-container-lowest border border-outline-variant/80 rounded-sm p-5 sm:p-6 min-w-0">
                    <div className="flex items-center justify-between gap-3 pb-4 mb-4 border-b border-outline-variant/60">
                        <div>
                            <h2 className="font-headline text-xl font-semibold text-on-surface">
                                Inventory Alerts
                            </h2>
                            <p className="text-xs text-on-surface-variant">
                                Variants with stock ≤ 5 units
                            </p>
                        </div>
                        <Link
                            to="/admin/products"
                            className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-primary-text hover:text-on-surface shrink-0"
                        >
                            <span>Products</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                    </div>

                    {derived.lowStockVariants.length === 0 ? (
                        <div className="py-8 text-center">
                            <p className="text-xs font-medium text-emerald-800">
                                All active product variants have healthy stock levels.
                            </p>
                        </div>
                    ) : (
                        <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                            {derived.lowStockVariants.map((variant) => {
                                const isOut = variant.stock === 0;
                                return (
                                    <Link
                                        key={`${variant.productId}:${variant.variantId}`}
                                        to={`/admin/products/${variant.productId}/edit`}
                                        className="p-3 rounded-sm border border-outline-variant/70 bg-surface hover:border-charcoal transition-colors flex items-center justify-between gap-3"
                                    >
                                        <div className="min-w-0">
                                            <p className="text-xs font-semibold text-on-surface truncate">
                                                {variant.name}
                                            </p>
                                            <p className="text-[11px] text-on-surface-variant truncate">
                                                {variant.size} • SKU {variant.sku}
                                            </p>
                                        </div>
                                        <span
                                            className={`shrink-0 px-2 py-0.5 rounded-[2px] border text-[10px] font-semibold uppercase tracking-wider tabular-nums ${
                                                isOut
                                                    ? "bg-red-50 text-[#991B1B] border-red-200"
                                                    : "bg-amber-50 text-amber-800 border-amber-200"
                                            }`}
                                        >
                                            {isOut ? "Out of stock" : `${variant.stock} left`}
                                        </span>
                                    </Link>
                                );
                            })}
                        </div>
                    )}
                </section>
            </div>
        </div>
    );
}
