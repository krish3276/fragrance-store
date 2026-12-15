import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
    AlertTriangle,
    ChevronLeft,
    ChevronRight,
    Eye,
    RefreshCw,
    RotateCcw,
    Search,
    X
} from "lucide-react";
import API, { formatPaise } from "../../api/api";
import { useAuth } from "../../context/AuthContext";
import {
    ORDER_STATUS_STYLES,
    PAYMENT_STATUS_STYLES,
    REFUND_STATUS_LABELS,
    REFUND_STATUS_STYLES
} from "../../components/admin/orderBadges";

const ORDER_STATUSES = [
    "Pending",
    "Confirmed",
    "Processing",
    "Shipped",
    "Delivered",
    "Cancelled"
];
const PAYMENT_STATUSES = ["Pending", "Paid", "Failed", "Refunded"];
const PAYMENT_METHODS = ["COD", "Razorpay"];

export default function AdminOrdersPage() {
    const navigate = useNavigate();
    const { logout } = useAuth();

    const [orders, setOrders] = useState([]);
    const [meta, setMeta] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });

    const [searchInput, setSearchInput] = useState("");
    const [search, setSearch] = useState("");
    const [orderStatus, setOrderStatus] = useState("");
    const [paymentStatus, setPaymentStatus] = useState("");
    const [paymentMethod, setPaymentMethod] = useState("");
    const [page, setPage] = useState(1);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const fetchOrders = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const params = new URLSearchParams();
            params.set("page", String(page));
            params.set("limit", "10");
            if (search) params.set("search", search);
            if (orderStatus) params.set("orderStatus", orderStatus);
            if (paymentStatus) params.set("paymentStatus", paymentStatus);
            if (paymentMethod) params.set("paymentMethod", paymentMethod);

            const res = await API.get(`/admin/orders?${params.toString()}`);
            setOrders(res.data?.data?.orders || []);
            setMeta(res.data?.meta || { page: 1, limit: 10, total: 0, totalPages: 1 });
        } catch (err) {
            if (err.response?.status === 401) {
                logout();
                navigate("/admin/login", { replace: true });
                return;
            }
            setError(err.response?.data?.message || "Failed to load orders.");
        } finally {
            setLoading(false);
        }
    }, [page, search, orderStatus, paymentStatus, paymentMethod, logout, navigate]);

    useEffect(() => {
        fetchOrders();
    }, [fetchOrders]);

    const handleSearchSubmit = (e) => {
        e.preventDefault();
        setPage(1);
        setSearch(searchInput.trim());
    };

    const handleClearFilters = () => {
        setSearchInput("");
        setSearch("");
        setOrderStatus("");
        setPaymentStatus("");
        setPaymentMethod("");
        setPage(1);
    };

    const hasActiveFilters = Boolean(search || orderStatus || paymentStatus || paymentMethod);

    return (
        <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-on-surface-variant tabular-nums">
                    Showing <strong className="text-on-surface">{orders.length}</strong> of{" "}
                    <strong className="text-on-surface">{meta.total}</strong> orders
                </div>
                <button
                    type="button"
                    onClick={fetchOrders}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-sm border border-outline-variant bg-surface-container-lowest text-xs font-semibold uppercase tracking-wider text-on-surface hover:border-charcoal cursor-pointer"
                >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Refresh</span>
                </button>
            </div>

            {/* Filters Bar */}
            <div className="bg-surface-container-lowest border border-outline-variant/80 rounded-sm p-4 flex flex-col xl:flex-row xl:items-center gap-3">
                <form onSubmit={handleSearchSubmit} className="relative flex-1">
                    <Search className="w-4 h-4 text-outline absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                        type="text"
                        value={searchInput}
                        onChange={(e) => setSearchInput(e.target.value)}
                        placeholder="Search by order #, recipient name, or phone..."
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
                        value={orderStatus}
                        onChange={(e) => {
                            setOrderStatus(e.target.value);
                            setPage(1);
                        }}
                        aria-label="Filter by order status"
                        className="px-3 py-2 rounded-sm bg-surface border border-outline-variant text-xs focus:outline-none focus:border-charcoal"
                    >
                        <option value="">All Order Statuses</option>
                        {ORDER_STATUSES.map((s) => (
                            <option key={s} value={s}>
                                {s}
                            </option>
                        ))}
                    </select>

                    <select
                        value={paymentStatus}
                        onChange={(e) => {
                            setPaymentStatus(e.target.value);
                            setPage(1);
                        }}
                        aria-label="Filter by payment status"
                        className="px-3 py-2 rounded-sm bg-surface border border-outline-variant text-xs focus:outline-none focus:border-charcoal"
                    >
                        <option value="">All Payment Statuses</option>
                        {PAYMENT_STATUSES.map((s) => (
                            <option key={s} value={s}>
                                {s}
                            </option>
                        ))}
                    </select>

                    <select
                        value={paymentMethod}
                        onChange={(e) => {
                            setPaymentMethod(e.target.value);
                            setPage(1);
                        }}
                        aria-label="Filter by payment method"
                        className="px-3 py-2 rounded-sm bg-surface border border-outline-variant text-xs focus:outline-none focus:border-charcoal"
                    >
                        <option value="">All Methods</option>
                        {PAYMENT_METHODS.map((m) => (
                            <option key={m} value={m}>
                                {m}
                            </option>
                        ))}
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

            {/* Loading / Error / Empty / Table */}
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
                        onClick={fetchOrders}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-sm bg-charcoal text-on-charcoal text-xs font-semibold uppercase tracking-wider cursor-pointer"
                    >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Retry</span>
                    </button>
                </div>
            ) : orders.length === 0 ? (
                <div className="bg-surface-container-lowest border border-outline-variant rounded-sm p-10 text-center space-y-3">
                    <p className="font-headline text-2xl font-semibold text-on-surface">
                        No orders found
                    </p>
                    <p className="text-xs text-on-surface-variant">
                        {hasActiveFilters
                            ? "Try adjusting or clearing your order filters."
                            : "Customer orders will appear here once placed."}
                    </p>
                    {hasActiveFilters && (
                        <button
                            type="button"
                            onClick={handleClearFilters}
                            className="px-5 py-2 rounded-sm border border-outline-variant text-xs font-semibold uppercase tracking-wider cursor-pointer"
                        >
                            Clear Filters
                        </button>
                    )}
                </div>
            ) : (
                <>
                    {/* Desktop Table */}
                    <div className="hidden md:block bg-surface-container-lowest border border-outline-variant/80 rounded-sm overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="border-b border-outline-variant/70 text-[10px] font-label font-semibold uppercase tracking-[0.14em] text-on-surface-variant bg-surface-container-low/60">
                                    <th className="py-3 px-4">Order #</th>
                                    <th className="py-3 px-4">Customer</th>
                                    <th className="py-3 px-4">Date</th>
                                    <th className="py-3 px-4">Total</th>
                                    <th className="py-3 px-4">Payment</th>
                                    <th className="py-3 px-4">Order Status</th>
                                    <th className="py-3 px-4">Refund</th>
                                    <th className="py-3 px-4 text-right">Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-outline-variant/50 text-xs">
                                {orders.map((order) => {
                                    const refundStatus = order.paymentDetails?.refundStatus || "None";
                                    return (
                                        <tr key={order._id} className="hover:bg-surface/60">
                                            <td className="py-3 px-4 font-mono font-semibold text-on-surface whitespace-nowrap">
                                                {order.orderNumber}
                                            </td>
                                            <td className="py-3 px-4">
                                                <p className="font-medium text-on-surface truncate max-w-[180px]">
                                                    {order.user?.name || order.shippingAddress?.fullName || "Customer"}
                                                </p>
                                                <p className="text-[11px] text-on-surface-variant truncate max-w-[180px]">
                                                    {order.user?.email || "—"}
                                                </p>
                                            </td>
                                            <td className="py-3 px-4 text-on-surface-variant whitespace-nowrap">
                                                {new Date(order.createdAt).toLocaleDateString("en-IN", {
                                                    day: "2-digit",
                                                    month: "short",
                                                    year: "numeric"
                                                })}
                                            </td>
                                            <td className="py-3 px-4 font-semibold text-on-surface tabular-nums whitespace-nowrap">
                                                {formatPaise(order.totalAmount)}
                                            </td>
                                            <td className="py-3 px-4 whitespace-nowrap">
                                                <span
                                                    className={`inline-block px-2 py-0.5 rounded-[2px] border text-[10px] font-semibold uppercase tracking-wider ${
                                                        PAYMENT_STATUS_STYLES[order.paymentStatus] ||
                                                        "bg-stone-100 text-stone-700 border-stone-200"
                                                    }`}
                                                >
                                                    {order.paymentMethod} • {order.paymentStatus}
                                                </span>
                                            </td>
                                            <td className="py-3 px-4 whitespace-nowrap">
                                                <span
                                                    className={`inline-block px-2 py-0.5 rounded-[2px] border text-[10px] font-semibold uppercase tracking-wider ${
                                                        ORDER_STATUS_STYLES[order.orderStatus] ||
                                                        "bg-stone-100 text-stone-700 border-stone-200"
                                                    }`}
                                                >
                                                    {order.orderStatus}
                                                </span>
                                            </td>
                                            <td className="py-3 px-4 whitespace-nowrap">
                                                {refundStatus !== "None" ? (
                                                    <span
                                                        className={`inline-block px-2 py-0.5 rounded-[2px] border text-[10px] font-semibold uppercase tracking-wider ${
                                                            REFUND_STATUS_STYLES[refundStatus]
                                                        }`}
                                                    >
                                                        {REFUND_STATUS_LABELS[refundStatus] || refundStatus}
                                                    </span>
                                                ) : (
                                                    <span className="text-on-surface-variant">—</span>
                                                )}
                                            </td>
                                            <td className="py-3 px-4 text-right whitespace-nowrap">
                                                <Link
                                                    to={`/admin/orders/${order._id}`}
                                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm border border-outline-variant hover:border-charcoal text-[11px] font-semibold text-on-surface"
                                                >
                                                    <Eye className="w-3 h-3" />
                                                    <span>Manage</span>
                                                </Link>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>

                    {/* Mobile Cards */}
                    <div className="md:hidden space-y-3">
                        {orders.map((order) => {
                            const refundStatus = order.paymentDetails?.refundStatus || "None";
                            return (
                                <div
                                    key={order._id}
                                    className="bg-surface-container-lowest border border-outline-variant/80 rounded-sm p-4 space-y-3"
                                >
                                    <div className="flex items-start justify-between gap-2">
                                        <div>
                                            <p className="font-mono text-sm font-semibold text-on-surface">
                                                {order.orderNumber}
                                            </p>
                                            <p className="text-xs text-on-surface-variant">
                                                {order.user?.name || order.shippingAddress?.fullName} •{" "}
                                                {new Date(order.createdAt).toLocaleDateString("en-IN", {
                                                    day: "2-digit",
                                                    month: "short"
                                                })}
                                            </p>
                                        </div>
                                        <span className="font-semibold text-sm tabular-nums text-on-surface">
                                            {formatPaise(order.totalAmount)}
                                        </span>
                                    </div>

                                    <div className="flex flex-wrap gap-1.5">
                                        <span
                                            className={`px-2 py-0.5 rounded-[2px] border text-[10px] font-semibold uppercase ${
                                                ORDER_STATUS_STYLES[order.orderStatus]
                                            }`}
                                        >
                                            {order.orderStatus}
                                        </span>
                                        <span
                                            className={`px-2 py-0.5 rounded-[2px] border text-[10px] font-semibold uppercase ${
                                                PAYMENT_STATUS_STYLES[order.paymentStatus]
                                            }`}
                                        >
                                            {order.paymentMethod} • {order.paymentStatus}
                                        </span>
                                        {refundStatus !== "None" && (
                                            <span
                                                className={`px-2 py-0.5 rounded-[2px] border text-[10px] font-semibold uppercase ${
                                                    REFUND_STATUS_STYLES[refundStatus]
                                                }`}
                                            >
                                                {REFUND_STATUS_LABELS[refundStatus] || refundStatus}
                                            </span>
                                        )}
                                    </div>

                                    <Link
                                        to={`/admin/orders/${order._id}`}
                                        className="block w-full py-2 rounded-sm border border-outline-variant text-center text-xs font-semibold text-on-surface"
                                    >
                                        View &amp; Manage Order
                                    </Link>
                                </div>
                            );
                        })}
                    </div>

                    {/* Pagination */}
                    {meta.totalPages > 1 && (
                        <div className="flex items-center justify-between pt-2">
                            <span className="text-xs text-on-surface-variant">
                                Page {meta.page} of {meta.totalPages}
                            </span>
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
                        </div>
                    )}
                </>
            )}
        </div>
    );
}
