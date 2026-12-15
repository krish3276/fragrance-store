import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
    AlertTriangle,
    ArrowRight,
    Clock,
    FolderTree,
    IndianRupee,
    Package,
    Plus,
    RefreshCw,
    ShoppingBag,
    ShoppingCart,
    TicketPercent,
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

export default function AdminDashboardPage() {
    const navigate = useNavigate();
    const { logout } = useAuth();

    const [stats, setStats] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const fetchStats = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const res = await API.get("/admin/dashboard/stats");
            setStats(res.data?.data || null);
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
    }, [logout, navigate]);

    useEffect(() => {
        fetchStats();
    }, [fetchStats]);

    const derived = useMemo(() => {
        const ordersByStatus = stats?.ordersByStatus || {};
        const totalOrders = Object.values(ordersByStatus).reduce(
            (sum, count) => sum + Number(count || 0),
            0
        );
        const lowStockVariants = stats?.lowStockVariants || [];
        const outOfStockCount = lowStockVariants.filter((v) => v.stock === 0).length;

        return {
            ordersByStatus,
            totalOrders,
            pendingOrders: ordersByStatus.Pending || 0,
            lowStockVariants,
            outOfStockCount,
            lowStockOnlyCount: lowStockVariants.length - outOfStockCount
        };
    }, [stats]);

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
                    onClick={fetchStats}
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
            support: `${derived.pendingOrders} pending fulfillment`,
            icon: ShoppingBag
        },
        {
            label: "Pending Orders",
            value: derived.pendingOrders,
            support: `${derived.ordersByStatus.Confirmed || 0} confirmed • ${
                derived.ordersByStatus.Shipped || 0
            } shipped`,
            icon: Clock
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

    return (
        <div className="space-y-6">
            {/* Top Bar Action */}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-on-surface-variant">
                    Live metrics aggregated from MongoDB orders, inventory, and customer records.
                </p>
                <button
                    type="button"
                    onClick={fetchStats}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-sm border border-outline-variant bg-surface-container-lowest text-xs font-semibold uppercase tracking-wider text-on-surface hover:border-charcoal transition-colors cursor-pointer"
                >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Refresh</span>
                </button>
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

            {/* Non-INR Payment Anomaly Notice (only shown if API reports any) */}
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

            {/* B. Order Status Breakdown + Quick Actions */}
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
                                    <div
                                        key={status}
                                        className="p-3.5 rounded-sm border border-outline-variant/70 bg-surface"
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
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </section>

                {/* E. Quick Actions */}
                <section className="xl:col-span-5 bg-surface-container-lowest border border-outline-variant/80 rounded-sm p-5 sm:p-6 flex flex-col justify-between">
                    <div>
                        <div className="pb-4 mb-4 border-b border-outline-variant/60">
                            <h2 className="font-headline text-xl font-semibold text-on-surface">
                                Quick Actions
                            </h2>
                            <p className="text-xs text-on-surface-variant">
                                Direct shortcuts to core store management
                            </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {[
                                {
                                    label: "Add Product",
                                    sub: "Catalog & variants",
                                    to: "/admin/products",
                                    icon: Plus
                                },
                                {
                                    label: "Manage Orders",
                                    sub: "Fulfillment & COD",
                                    to: "/admin/orders",
                                    icon: ShoppingCart
                                },
                                {
                                    label: "Manage Categories",
                                    sub: "Formats & gift sets",
                                    to: "/admin/categories",
                                    icon: FolderTree
                                },
                                {
                                    label: "Manage Coupons",
                                    sub: "Discounts & limits",
                                    to: "/admin/coupons",
                                    icon: TicketPercent
                                }
                            ].map((action) => {
                                const Icon = action.icon;
                                return (
                                    <Link
                                        key={action.label}
                                        to={action.to}
                                        className="p-3.5 rounded-sm border border-outline-variant/80 bg-surface hover:border-charcoal transition-colors flex items-center gap-3"
                                    >
                                        <div className="w-8 h-8 rounded-sm bg-charcoal text-gold-on-dark flex items-center justify-center shrink-0">
                                            <Icon className="w-4 h-4" />
                                        </div>
                                        <div className="min-w-0">
                                            <p className="text-xs font-semibold text-on-surface truncate">
                                                {action.label}
                                            </p>
                                            <p className="text-[11px] text-on-surface-variant truncate">
                                                {action.sub}
                                            </p>
                                        </div>
                                    </Link>
                                );
                            })}
                        </div>
                    </div>
                </section>
            </div>

            {/* C. Recent Orders + D. Inventory Overview */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                {/* Recent Orders */}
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
                            <table className="w-full text-left border-collapse min-w-[600px]">
                                <thead>
                                    <tr className="border-b border-outline-variant/70 text-[10px] font-label font-semibold uppercase tracking-[0.14em] text-on-surface-variant">
                                        <th className="py-2.5 pr-4">Order</th>
                                        <th className="py-2.5 pr-4">Customer</th>
                                        <th className="py-2.5 pr-4">Date</th>
                                        <th className="py-2.5 pr-4">Amount</th>
                                        <th className="py-2.5 pr-4">Payment</th>
                                        <th className="py-2.5">Status</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-outline-variant/50 text-xs">
                                    {recentOrders.map((order) => (
                                        <tr key={order._id} className="hover:bg-surface/60">
                                            <td className="py-3 pr-4 font-mono font-semibold text-on-surface whitespace-nowrap">
                                                {order.orderNumber}
                                            </td>
                                            <td className="py-3 pr-4">
                                                <p className="font-medium text-on-surface truncate max-w-[160px]">
                                                    {order.user?.name || "Customer"}
                                                </p>
                                                <p className="text-[11px] text-on-surface-variant truncate max-w-[160px]">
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
                                            <td className="py-3 whitespace-nowrap">
                                                <span
                                                    className={`inline-block px-2 py-0.5 rounded-[2px] border text-[10px] font-semibold uppercase tracking-wider ${
                                                        ORDER_STATUS_STYLES[order.orderStatus] ||
                                                        "bg-stone-100 text-stone-700 border-stone-200"
                                                    }`}
                                                >
                                                    {order.orderStatus}
                                                </span>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>

                {/* D. Inventory Overview */}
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
                                    <div
                                        key={`${variant.productId}:${variant.variantId}`}
                                        className="p-3 rounded-sm border border-outline-variant/70 bg-surface flex items-center justify-between gap-3"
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
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </section>
            </div>
        </div>
    );
}
