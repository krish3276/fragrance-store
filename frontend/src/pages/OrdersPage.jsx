import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
    AlertTriangle,
    ArrowRight,
    Check,
    CheckCircle2,
    ChevronDown,
    ChevronUp,
    Clock,
    Compass,
    Package,
    RefreshCw,
    Search,
    Truck,
    X,
    XCircle
} from "lucide-react";
import API, { formatPaise } from "../api/api";
import { useAuth } from "../context/AuthContext";
import CancelOrderModal from "../components/CancelOrderModal";
import heroBannerImg from "../assets/hero-banner.jpg";
import {
    IN_PROGRESS_STATUSES,
    ORDER_STATUS_STYLES,
    PAYMENT_STATUS_STYLES,
    TIMELINE_STAGES,
    formatOrderDate,
    isOrderCancellable
} from "../utils/orderHelpers";

const ORDERS_PAGE_LIMIT = 20;

const FILTER_TABS = [
    { key: "all", label: "All Orders" },
    { key: "in_progress", label: "In Progress" },
    { key: "delivered", label: "Delivered" },
    { key: "cancelled", label: "Cancelled" }
];

export default function OrdersPage() {
    const { user, loading: authLoading } = useAuth();
    const [searchParams] = useSearchParams();
    const placedOrderNumber = searchParams.get("placed");

    const [orders, setOrders] = useState([]);
    const [page, setPage] = useState(1);
    const [meta, setMeta] = useState({ page: 1, limit: ORDERS_PAGE_LIMIT, total: 0, totalPages: 1 });
    const [serverSummary, setServerSummary] = useState(null);
    const [loading, setLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const [fetchError, setFetchError] = useState("");
    const [loadMoreError, setLoadMoreError] = useState("");

    const [activeFilter, setActiveFilter] = useState("all");
    const [searchQuery, setSearchQuery] = useState("");
    const [sortBy, setSortBy] = useState("newest");
    const [expandedItems, setExpandedItems] = useState({});

    const [cancelTarget, setCancelTarget] = useState(null);
    const [cancelling, setCancelling] = useState(false);
    const [cancelError, setCancelError] = useState("");
    const [actionSuccess, setActionSuccess] = useState("");

    const fetchOrders = useCallback(async (pageToLoad = 1, { append = false } = {}) => {
        if (!user) {
            setLoading(false);
            return;
        }
        if (append) {
            setLoadingMore(true);
            setLoadMoreError("");
        } else {
            setLoading(true);
            setFetchError("");
            setLoadMoreError("");
        }
        try {
            const res = await API.get(`/orders?page=${pageToLoad}&limit=${ORDERS_PAGE_LIMIT}`);
            const incoming = res.data?.data?.orders || [];
            const nextMeta = res.data?.meta || {
                page: pageToLoad,
                limit: ORDERS_PAGE_LIMIT,
                total: incoming.length,
                totalPages: 1
            };
            const nextSummary = res.data?.data?.summary || null;

            setOrders((prev) => {
                if (!append) return incoming;
                const seen = new Set(prev.map((o) => String(o._id)));
                return [...prev, ...incoming.filter((o) => !seen.has(String(o._id)))];
            });
            setPage(nextMeta.page || pageToLoad);
            setMeta(nextMeta);
            if (nextSummary) setServerSummary(nextSummary);
        } catch (err) {
            const msg = err.response?.data?.message || "Could not load your orders right now.";
            if (append) {
                setLoadMoreError(msg);
            } else {
                setFetchError(msg);
                setOrders([]);
                setServerSummary(null);
            }
        } finally {
            if (append) {
                setLoadingMore(false);
            } else {
                setLoading(false);
            }
        }
    }, [user]);

    useEffect(() => {
        if (!authLoading) {
            fetchOrders(1, { append: false });
        }
    }, [authLoading, fetchOrders]);

    const summary = useMemo(() => {
        if (serverSummary) return serverSummary;
        const total = meta.total > 0 ? meta.total : orders.length;
        const inProgress = orders.filter((o) => IN_PROGRESS_STATUSES.includes(o.orderStatus)).length;
        const delivered = orders.filter((o) => o.orderStatus === "Delivered").length;
        const cancelled = orders.filter((o) => o.orderStatus === "Cancelled").length;
        return { total, inProgress, delivered, cancelled };
    }, [serverSummary, meta.total, orders]);

    const hasMore = page < (meta.totalPages || 1);

    const latestTrackableOrder = useMemo(
        () => orders.find((o) => IN_PROGRESS_STATUSES.includes(o.orderStatus)) || orders[0] || null,
        [orders]
    );

    const filteredOrders = useMemo(() => {
        let list = [...orders];

        if (activeFilter === "in_progress") {
            list = list.filter((o) => IN_PROGRESS_STATUSES.includes(o.orderStatus));
        } else if (activeFilter === "delivered") {
            list = list.filter((o) => o.orderStatus === "Delivered");
        } else if (activeFilter === "cancelled") {
            list = list.filter((o) => o.orderStatus === "Cancelled");
        }

        const q = searchQuery.trim().toLowerCase();
        if (q) {
            list = list.filter((o) => String(o.orderNumber || "").toLowerCase().includes(q));
        }

        list.sort((a, b) => {
            const timeA = new Date(a.createdAt).getTime();
            const timeB = new Date(b.createdAt).getTime();
            return sortBy === "oldest" ? timeA - timeB : timeB - timeA;
        });

        return list;
    }, [orders, activeFilter, searchQuery, sortBy]);

    const handleConfirmCancel = async (reason) => {
        if (!cancelTarget || cancelling) return;
        setCancelling(true);
        setCancelError("");
        setActionSuccess("");
        try {
            await API.patch(`/orders/${encodeURIComponent(cancelTarget.orderNumber)}/cancel`, {
                reason
            });
            const cancelledNum = cancelTarget.orderNumber;
            setCancelTarget(null);
            setActionSuccess(`Order ${cancelledNum} has been cancelled.`);
            await fetchOrders(1, { append: false });
        } catch (err) {
            setCancelError(err.response?.data?.message || "Unable to cancel this order.");
        } finally {
            setCancelling(false);
        }
    };

    if (authLoading) {
        return (
            <div className="bg-surface min-h-[70vh] max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-4">
                <div className="h-24 bg-surface-container-lowest border border-outline-variant rounded-sm animate-pulse" />
                <div className="h-44 bg-surface-container-lowest border border-outline-variant rounded-sm animate-pulse" />
            </div>
        );
    }

    if (!user) {
        return (
            <div className="bg-surface min-h-[70vh] flex items-center justify-center px-4 py-16">
                <div className="max-w-md w-full bg-surface-container-lowest border border-outline-variant rounded-sm p-8 text-center flex flex-col items-center gap-3">
                    <Package className="w-8 h-8 text-primary-text" />
                    <span className="font-label text-[10px] font-semibold uppercase tracking-[0.22em] text-primary-text">
                        My Account
                    </span>
                    <h1 className="font-headline text-3xl font-semibold text-on-surface">
                        Sign in to view your orders
                    </h1>
                    <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
                        Access your Aurelia purchase history, live order tracking, and delivery details.
                    </p>
                    <Link
                        to="/login"
                        className="mt-2 px-7 py-3 rounded-sm bg-charcoal text-on-charcoal hover:bg-primary hover:text-on-primary font-label text-xs font-semibold uppercase tracking-[0.14em] transition-colors"
                    >
                        Sign In
                    </Link>
                </div>
            </div>
        );
    }

    const summaryCards = [
        { key: "all", label: "Total Orders", value: summary.total, icon: Package },
        { key: "in_progress", label: "In Progress", value: summary.inProgress, icon: Truck },
        { key: "delivered", label: "Delivered", value: summary.delivered, icon: CheckCircle2 },
        { key: "cancelled", label: "Cancelled", value: summary.cancelled, icon: XCircle }
    ];

    return (
        <div className="bg-surface text-on-surface min-h-[75vh]">
            {/* 3.1 Page Header */}
            <section className="border-b border-outline-variant/70 bg-surface-container-low">
                <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-9 sm:py-11 flex flex-col md:flex-row md:items-end justify-between gap-5">
                    <div className="max-w-2xl">
                        <span className="font-label text-[10px] font-semibold uppercase tracking-[0.22em] text-primary-text">
                            MY ACCOUNT
                        </span>
                        <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-semibold mt-1 text-on-surface">
                            My Orders
                        </h1>
                        <p className="text-xs sm:text-sm text-on-surface-variant mt-2 leading-relaxed">
                            Your fragrance journey, all in one place. View your purchases, follow
                            deliveries, and revisit your order details.
                        </p>
                    </div>

                    {latestTrackableOrder && (
                        <Link
                            to={`/orders/${encodeURIComponent(latestTrackableOrder.orderNumber)}`}
                            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-sm bg-charcoal text-on-charcoal hover:bg-primary hover:text-on-primary font-label text-xs font-semibold uppercase tracking-[0.14em] shrink-0 transition-colors"
                        >
                            <Compass className="w-4 h-4" />
                            <span>Track Latest Order</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                    )}
                </div>
            </section>

            <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6">
                {placedOrderNumber && (
                    <div className="p-4 rounded-sm bg-[#E6F4EE] border border-[#0F3D33]/25 text-[#0F3D33] flex items-center justify-between gap-3 text-xs sm:text-sm">
                        <div className="flex items-center gap-2.5">
                            <CheckCircle2 className="w-5 h-5 shrink-0" />
                            <span>
                                Thank you! Order <strong>{placedOrderNumber}</strong> has been placed
                                successfully.
                            </span>
                        </div>
                        <Link
                            to={`/orders/${encodeURIComponent(placedOrderNumber)}`}
                            className="font-label text-[11px] font-semibold uppercase tracking-wider underline shrink-0"
                        >
                            Track Order
                        </Link>
                    </div>
                )}

                {actionSuccess && (
                    <div className="p-4 rounded-sm bg-[#E6F4EE] border border-[#0F3D33]/25 text-[#0F3D33] flex items-center gap-2.5 text-xs sm:text-sm">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>{actionSuccess}</span>
                    </div>
                )}

                {/* 3.2 Summary Cards */}
                {!loading && !fetchError && orders.length > 0 && (
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                        {summaryCards.map((card) => {
                            const Icon = card.icon;
                            const isSelected = activeFilter === card.key;
                            return (
                                <button
                                    key={card.key}
                                    type="button"
                                    onClick={() => setActiveFilter(card.key)}
                                    className={`text-left p-4 rounded-sm border transition-colors cursor-pointer ${
                                        isSelected
                                            ? "bg-[#171615] text-[#FAF8F5] border-[#171615]"
                                            : "bg-surface-container-lowest text-on-surface border-outline-variant hover:border-[#B89A52]"
                                    }`}
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <span
                                            className={`font-label text-[10px] font-semibold uppercase tracking-[0.16em] ${
                                                isSelected ? "text-[#D5C19A]" : "text-on-surface-variant"
                                            }`}
                                        >
                                            {card.label}
                                        </span>
                                        <Icon
                                            className={`w-4 h-4 ${
                                                isSelected ? "text-[#B89A52]" : "text-primary-text"
                                            }`}
                                        />
                                    </div>
                                    <p className="font-headline text-2xl sm:text-3xl font-semibold tabular-nums mt-2">
                                        {card.value}
                                    </p>
                                </button>
                            );
                        })}
                    </div>
                )}

                {/* 3.3 Filters, Search & Sort */}
                {!loading && !fetchError && orders.length > 0 && (
                    <div className="bg-surface-container-lowest border border-outline-variant rounded-sm p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                            {FILTER_TABS.map((tab) => {
                                const active = activeFilter === tab.key;
                                return (
                                    <button
                                        key={tab.key}
                                        type="button"
                                        onClick={() => setActiveFilter(tab.key)}
                                        className={`px-3.5 py-1.5 rounded-sm border text-xs font-semibold transition-colors cursor-pointer ${
                                            active
                                                ? "bg-charcoal text-on-charcoal border-charcoal"
                                                : "bg-surface text-on-surface border-outline-variant hover:border-charcoal"
                                        }`}
                                    >
                                        {tab.label}
                                    </button>
                                );
                            })}
                        </div>

                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                            <div className="relative flex-1 sm:w-56">
                                <Search className="w-3.5 h-3.5 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2" />
                                <input
                                    type="text"
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    placeholder="Search order #..."
                                    aria-label="Search by order number"
                                    className="w-full pl-8 pr-8 py-2 rounded-sm bg-surface border border-outline-variant text-xs sm:text-sm focus:outline-none focus:border-charcoal"
                                />
                                {searchQuery && (
                                    <button
                                        type="button"
                                        aria-label="Clear search"
                                        onClick={() => setSearchQuery("")}
                                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface cursor-pointer"
                                    >
                                        <X className="w-3.5 h-3.5" />
                                    </button>
                                )}
                            </div>

                            <select
                                aria-label="Sort orders"
                                value={sortBy}
                                onChange={(e) => setSortBy(e.target.value)}
                                className="px-3 py-2 rounded-sm bg-surface border border-outline-variant text-xs sm:text-sm focus:outline-none focus:border-charcoal"
                            >
                                <option value="newest">Newest First</option>
                                <option value="oldest">Oldest First</option>
                            </select>
                        </div>
                    </div>
                )}

                {/* Loading / Error / Empty / Order Cards */}
                {loading ? (
                    <div className="space-y-4">
                        {[0, 1, 2].map((i) => (
                            <div
                                key={i}
                                className="h-52 bg-surface-container-lowest border border-outline-variant rounded-sm animate-pulse"
                            />
                        ))}
                    </div>
                ) : fetchError ? (
                    <div className="bg-surface-container-lowest border border-[#FCA5A5] rounded-sm p-8 text-center space-y-3">
                        <AlertTriangle className="w-8 h-8 text-[#991B1B] mx-auto" />
                        <h2 className="font-headline text-2xl font-semibold text-on-surface">
                            Could Not Load Orders
                        </h2>
                        <p className="text-xs sm:text-sm text-on-surface-variant">{fetchError}</p>
                        <button
                            type="button"
                            onClick={() => fetchOrders(1, { append: false })}
                            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-sm bg-charcoal text-on-charcoal hover:bg-primary text-xs font-semibold uppercase tracking-wider cursor-pointer"
                        >
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>Retry</span>
                        </button>
                    </div>
                ) : orders.length === 0 ? (
                    <div className="bg-surface-container-lowest border border-outline-variant rounded-sm p-10 sm:p-14 text-center flex flex-col items-center gap-3">
                        <Package className="w-9 h-9 text-primary-text" />
                        <h2 className="font-headline text-3xl font-semibold text-on-surface">
                            Your Fragrance Journey Awaits
                        </h2>
                        <p className="text-xs sm:text-sm text-on-surface-variant max-w-md leading-relaxed">
                            Your next signature scent is waiting to be discovered. Explore the Aurelia
                            collection and find a fragrance that feels uniquely yours.
                        </p>
                        <Link
                            to="/shop"
                            className="mt-2 px-7 py-3 rounded-sm bg-charcoal text-on-charcoal hover:bg-primary hover:text-on-primary font-label text-xs font-semibold uppercase tracking-[0.14em] transition-colors"
                        >
                            Explore Fragrances
                        </Link>
                    </div>
                ) : filteredOrders.length === 0 ? (
                    <div className="bg-surface-container-lowest border border-outline-variant rounded-sm p-10 text-center space-y-3">
                        <Package className="w-8 h-8 text-on-surface-variant mx-auto" />
                        <h2 className="font-headline text-2xl font-semibold text-on-surface">
                            No Matching Orders
                        </h2>
                        <p className="text-xs sm:text-sm text-on-surface-variant">
                            No orders match your current filter or search query.
                        </p>
                        <button
                            type="button"
                            onClick={() => {
                                setActiveFilter("all");
                                setSearchQuery("");
                            }}
                            className="px-4 py-2 rounded-sm border border-outline-variant hover:border-charcoal text-xs font-semibold uppercase tracking-wider cursor-pointer"
                        >
                            Clear Filters
                        </button>
                    </div>
                ) : (
                    <div className="space-y-5">
                        {filteredOrders.map((order) => {
                            const isCancelled = order.orderStatus === "Cancelled";
                            const canCancel = isOrderCancellable(order.orderStatus);
                            const currentStageIdx = TIMELINE_STAGES.findIndex(
                                (s) => s.key === order.orderStatus
                            );
                            const isExpanded = Boolean(expandedItems[order._id]);
                            const visibleItems = isExpanded
                                ? order.items
                                : (order.items || []).slice(0, 2);
                            const hiddenCount = Math.max(0, (order.items?.length || 0) - 2);
                            const detailHref = `/orders/${encodeURIComponent(order.orderNumber)}`;

                            return (
                                <article
                                    key={order._id}
                                    className="bg-surface-container-lowest border border-outline-variant rounded-sm overflow-hidden"
                                >
                                    {/* A. Order Header */}
                                    <div className="px-5 py-4 bg-surface-container-low/60 border-b border-outline-variant/70 flex flex-wrap items-center justify-between gap-4">
                                        <div className="space-y-1">
                                            <div className="flex flex-wrap items-center gap-2.5">
                                                <Link
                                                    to={detailHref}
                                                    className="font-label text-xs font-semibold uppercase tracking-[0.16em] text-on-surface hover:text-primary-text"
                                                >
                                                    ORDER #{order.orderNumber}
                                                </Link>
                                                <span
                                                    className={`px-2.5 py-0.5 rounded-[2px] border text-[10px] font-semibold uppercase tracking-wider ${
                                                        ORDER_STATUS_STYLES[order.orderStatus] ||
                                                        ORDER_STATUS_STYLES.Pending
                                                    }`}
                                                >
                                                    {order.orderStatus}
                                                </span>
                                            </div>
                                            <p className="text-xs text-on-surface-variant">
                                                Placed on {formatOrderDate(order.createdAt)} ·{" "}
                                                {order.paymentMethod} ·{" "}
                                                <span
                                                    className={`inline-block px-1.5 py-0.5 rounded-[2px] border text-[10px] font-semibold ${
                                                        PAYMENT_STATUS_STYLES[order.paymentStatus] ||
                                                        PAYMENT_STATUS_STYLES.Pending
                                                    }`}
                                                >
                                                    Payment {order.paymentStatus}
                                                </span>
                                            </p>
                                        </div>

                                        <div className="text-left sm:text-right">
                                            <span className="block text-[10px] font-label uppercase tracking-wider text-on-surface-variant">
                                                Order Total
                                            </span>
                                            <span className="font-headline text-2xl font-semibold tabular-nums text-on-surface">
                                                {formatPaise(order.totalAmount)}
                                            </span>
                                        </div>
                                    </div>

                                    {/* B. Product Preview (Historical Snapshots) */}
                                    <div className="p-5 space-y-3">
                                        <div className="divide-y divide-outline-variant/50">
                                            {visibleItems.map((item) => (
                                                <div
                                                    key={item._id || `${item.product}-${item.variantId}`}
                                                    className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4"
                                                >
                                                    <div className="flex items-center gap-3.5 min-w-0">
                                                        <img
                                                            src={item.image || heroBannerImg}
                                                            alt={item.productName}
                                                            onError={(e) => {
                                                                if (e.currentTarget.dataset.fallbackApplied) return;
                                                                e.currentTarget.dataset.fallbackApplied = "true";
                                                                e.currentTarget.src = heroBannerImg;
                                                            }}
                                                            className="w-14 h-14 sm:w-16 sm:h-16 rounded-sm object-cover border border-outline-variant/70 bg-surface-container-low shrink-0"
                                                        />
                                                        <div className="min-w-0">
                                                            <p className="font-medium text-sm text-on-surface truncate">
                                                                {item.productName}
                                                            </p>
                                                            <p className="text-xs text-on-surface-variant mt-0.5 tabular-nums">
                                                                {item.size} · Qty {item.quantity} ·{" "}
                                                                {formatPaise(item.unitPrice)} each
                                                            </p>
                                                        </div>
                                                    </div>
                                                    <span className="font-semibold text-sm tabular-nums text-on-surface shrink-0">
                                                        {formatPaise(item.totalPrice)}
                                                    </span>
                                                </div>
                                            ))}
                                        </div>

                                        {hiddenCount > 0 && (
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    setExpandedItems((prev) => ({
                                                        ...prev,
                                                        [order._id]: !prev[order._id]
                                                    }))
                                                }
                                                className="inline-flex items-center gap-1 text-xs font-semibold text-primary-text hover:underline cursor-pointer"
                                            >
                                                {isExpanded ? (
                                                    <>
                                                        <ChevronUp className="w-3.5 h-3.5" />
                                                        <span>Show fewer items</span>
                                                    </>
                                                ) : (
                                                    <>
                                                        <ChevronDown className="w-3.5 h-3.5" />
                                                        <span>View all {order.items.length} items</span>
                                                    </>
                                                )}
                                            </button>
                                        )}

                                        {/* C. Compact Order Progress */}
                                        {isCancelled ? (
                                            <div className="mt-2 px-4 py-3 rounded-sm bg-[#FEE2E2]/70 border border-[#FCA5A5] text-[#991B1B] text-xs flex flex-wrap items-center justify-between gap-2">
                                                <div className="flex items-center gap-2 font-medium">
                                                    <XCircle className="w-4 h-4 shrink-0" />
                                                    <span>
                                                        Order Cancelled
                                                        {order.cancelledAt
                                                            ? ` on ${formatOrderDate(order.cancelledAt)}`
                                                            : ""}
                                                    </span>
                                                </div>
                                                {order.paymentDetails?.refundStatus &&
                                                    order.paymentDetails.refundStatus !== "None" && (
                                                        <span className="font-semibold">
                                                            Refund: {order.paymentDetails.refundStatus}
                                                        </span>
                                                    )}
                                            </div>
                                        ) : (
                                            <div className="pt-3 border-t border-outline-variant/50">
                                                <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
                                                    {TIMELINE_STAGES.map((stage, idx) => {
                                                        const completed = idx < currentStageIdx;
                                                        const current = idx === currentStageIdx;
                                                        return (
                                                            <div
                                                                key={stage.key}
                                                                className="flex flex-col items-center text-center gap-1.5"
                                                            >
                                                                <div className="w-full flex items-center">
                                                                    <div
                                                                        className={`h-1 flex-1 rounded-full ${
                                                                            idx === 0
                                                                                ? "bg-transparent"
                                                                                : completed || current
                                                                                  ? "bg-[#B89A52]"
                                                                                  : "bg-outline-variant/60"
                                                                        }`}
                                                                    />
                                                                    <div
                                                                        className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-semibold shrink-0 border ${
                                                                            completed
                                                                                ? "bg-[#B89A52] text-white border-[#B89A52]"
                                                                                : current
                                                                                  ? "bg-[#171615] text-[#FAF8F5] border-[#B89A52] ring-2 ring-[#B89A52]/25"
                                                                                  : "bg-surface text-on-surface-variant border-outline-variant"
                                                                        }`}
                                                                    >
                                                                        {completed ? (
                                                                            <Check className="w-3 h-3" />
                                                                        ) : current ? (
                                                                            <Clock className="w-3 h-3" />
                                                                        ) : (
                                                                            idx + 1
                                                                        )}
                                                                    </div>
                                                                    <div
                                                                        className={`h-1 flex-1 rounded-full ${
                                                                            idx === TIMELINE_STAGES.length - 1
                                                                                ? "bg-transparent"
                                                                                : completed
                                                                                  ? "bg-[#B89A52]"
                                                                                  : "bg-outline-variant/60"
                                                                        }`}
                                                                    />
                                                                </div>
                                                                <span
                                                                    className={`text-[10px] leading-tight ${
                                                                        current
                                                                            ? "font-semibold text-on-surface"
                                                                            : completed
                                                                              ? "font-medium text-[#7A5D24]"
                                                                              : "text-on-surface-variant"
                                                                    }`}
                                                                >
                                                                    {stage.key}
                                                                </span>
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        )}
                                    </div>

                                    {/* D. Order Actions */}
                                    <div className="px-5 py-3.5 bg-surface-container-low/40 border-t border-outline-variant/60 flex flex-wrap items-center justify-between gap-3">
                                        <div className="flex flex-wrap items-center gap-2.5">
                                            <Link
                                                to={`${detailHref}#details`}
                                                className="px-4 py-2 rounded-sm bg-charcoal text-on-charcoal hover:bg-primary hover:text-on-primary font-label text-[11px] font-semibold uppercase tracking-wider transition-colors"
                                            >
                                                View Details
                                            </Link>
                                            {!isCancelled && (
                                                <Link
                                                    to={`${detailHref}#track`}
                                                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-sm border border-outline-variant bg-surface-container-lowest hover:border-charcoal font-label text-[11px] font-semibold uppercase tracking-wider text-on-surface transition-colors"
                                                >
                                                    <Truck className="w-3.5 h-3.5 text-primary-text" />
                                                    <span>Track Order</span>
                                                </Link>
                                            )}
                                        </div>

                                        {canCancel && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setCancelError("");
                                                    setCancelTarget(order);
                                                }}
                                                className="px-3.5 py-2 rounded-sm border border-[#FCA5A5] text-[#991B1B] hover:bg-[#FEE2E2] font-label text-[11px] font-semibold uppercase tracking-wider cursor-pointer transition-colors"
                                            >
                                                Cancel Order
                                            </button>
                                        )}
                                    </div>
                                </article>
                            );
                        })}

                        {(hasMore || orders.length > 0) && meta.total > orders.length && (
                            <div className="pt-2 flex flex-col items-center gap-3">
                                <p className="text-xs text-on-surface-variant tabular-nums">
                                    Showing {orders.length} of {meta.total} orders
                                </p>
                                {loadMoreError && (
                                    <p className="text-xs text-[#991B1B]" role="alert">
                                        {loadMoreError}
                                    </p>
                                )}
                                {hasMore && (
                                    <button
                                        type="button"
                                        disabled={loadingMore}
                                        onClick={() => fetchOrders(page + 1, { append: true })}
                                        className="px-6 py-2.5 rounded-sm border border-outline-variant bg-surface-container-lowest hover:border-charcoal text-on-surface font-label text-xs font-semibold uppercase tracking-[0.14em] transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                                    >
                                        {loadingMore ? "Loading..." : "Load More Orders"}
                                    </button>
                                )}
                            </div>
                        )}
                    </div>
                )}
            </div>

            <CancelOrderModal
                open={Boolean(cancelTarget)}
                orderNumber={cancelTarget?.orderNumber}
                submitting={cancelling}
                error={cancelError}
                onClose={() => !cancelling && setCancelTarget(null)}
                onConfirm={handleConfirmCancel}
            />
        </div>
    );
}
