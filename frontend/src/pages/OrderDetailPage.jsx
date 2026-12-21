import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import {
    AlertTriangle,
    ArrowLeft,
    Check,
    CheckCircle2,
    Clock,
    CreditCard,
    MapPin,
    Package,
    PackageCheck,
    RefreshCw,
    ShieldCheck,
    Truck,
    XCircle
} from "lucide-react";
import API, { formatPaise } from "../api/api";
import { useAuth } from "../context/AuthContext";
import CancelOrderModal from "../components/CancelOrderModal";
import heroBannerImg from "../assets/hero-banner.jpg";
import {
    ORDER_STATUS_STYLES,
    PAYMENT_STATUS_STYLES,
    REFUND_STATUS_META,
    TIMELINE_STAGES,
    formatOrderDate,
    formatOrderDateTime,
    isOrderCancellable
} from "../utils/orderHelpers";

const STAGE_ICONS = {
    Pending: Package,
    Confirmed: CheckCircle2,
    Processing: Clock,
    Shipped: Truck,
    Delivered: PackageCheck
};

export default function OrderDetailPage() {
    const { orderId } = useParams();
    const { hash } = useLocation();
    const navigate = useNavigate();
    const { user, loading: authLoading } = useAuth();
    const activeView = hash === "#track" ? "track" : "details";

    const switchView = (view) => {
        navigate(`/orders/${encodeURIComponent(orderId)}#${view}`, { replace: true });
    };

    const [order, setOrder] = useState(null);
    const [loading, setLoading] = useState(true);
    const [errorState, setErrorState] = useState({ status: 0, message: "" });

    const [cancelOpen, setCancelOpen] = useState(false);
    const [cancelling, setCancelling] = useState(false);
    const [cancelError, setCancelError] = useState("");
    const [cancelSuccess, setCancelSuccess] = useState("");

    const fetchOrder = useCallback(async () => {
        if (!user || !orderId) {
            setLoading(false);
            return;
        }
        setLoading(true);
        setErrorState({ status: 0, message: "" });
        try {
            const res = await API.get(`/orders/${encodeURIComponent(orderId)}`);
            setOrder(res.data?.data?.order || null);
        } catch (err) {
            setOrder(null);
            setErrorState({
                status: err.response?.status || 500,
                message:
                    err.response?.data?.message ||
                    "We could not load this order's details right now."
            });
        } finally {
            setLoading(false);
        }
    }, [user, orderId]);

    useEffect(() => {
        if (!authLoading) {
            fetchOrder();
        }
    }, [authLoading, fetchOrder]);

    const handleConfirmCancel = async (reason) => {
        if (!order || cancelling) return;
        setCancelling(true);
        setCancelError("");
        try {
            const res = await API.patch(
                `/orders/${encodeURIComponent(order.orderNumber)}/cancel`,
                { reason }
            );
            setOrder(res.data?.data?.order || order);
            setCancelOpen(false);
            setCancelSuccess(`Order ${order.orderNumber} has been cancelled.`);
            await fetchOrder();
        } catch (err) {
            setCancelError(err.response?.data?.message || "Unable to cancel this order.");
        } finally {
            setCancelling(false);
        }
    };

    if (authLoading || loading) {
        return (
            <div className="bg-surface min-h-[75vh] max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-5">
                <div className="h-16 bg-surface-container-lowest border border-outline-variant rounded-sm animate-pulse" />
                <div className="h-72 bg-surface-container-lowest border border-outline-variant rounded-sm animate-pulse" />
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <div className="lg:col-span-7 h-60 bg-surface-container-lowest border border-outline-variant rounded-sm animate-pulse" />
                    <div className="lg:col-span-5 h-60 bg-surface-container-lowest border border-outline-variant rounded-sm animate-pulse" />
                </div>
            </div>
        );
    }

    if (!user) {
        return (
            <div className="bg-surface min-h-[70vh] flex items-center justify-center px-4 py-16">
                <div className="max-w-md w-full bg-surface-container-lowest border border-outline-variant rounded-sm p-8 text-center space-y-3">
                    <Package className="w-8 h-8 text-primary-text mx-auto" />
                    <h1 className="font-headline text-3xl font-semibold text-on-surface">
                        Sign in to track your order
                    </h1>
                    <p className="text-xs sm:text-sm text-on-surface-variant">
                        Order tracking and details are available only to the signed-in account holder.
                    </p>
                    <Link
                        to="/login"
                        className="inline-block mt-2 px-7 py-3 rounded-sm bg-charcoal text-on-charcoal hover:bg-primary font-label text-xs font-semibold uppercase tracking-[0.14em]"
                    >
                        Sign In
                    </Link>
                </div>
            </div>
        );
    }

    if (errorState.message || !order) {
        const isForbidden = errorState.status === 403;
        const isNotFound = errorState.status === 404 || errorState.status === 400;
        return (
            <div className="bg-surface min-h-[70vh] flex items-center justify-center px-4 py-16">
                <div className="max-w-md w-full bg-surface-container-lowest border border-outline-variant rounded-sm p-8 text-center space-y-3">
                    <AlertTriangle className="w-9 h-9 text-[#991B1B] mx-auto" />
                    <h1 className="font-headline text-2xl font-semibold text-on-surface">
                        {isForbidden
                            ? "Access Denied"
                            : isNotFound
                              ? "Order Not Found"
                              : "Could Not Load Order"}
                    </h1>
                    <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
                        {errorState.message || "We could not find an order matching that reference."}
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                        <Link
                            to="/orders"
                            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-sm bg-charcoal text-on-charcoal text-xs font-semibold uppercase tracking-wider"
                        >
                            <ArrowLeft className="w-3.5 h-3.5" />
                            <span>Back to My Orders</span>
                        </Link>
                        {!isForbidden && !isNotFound && (
                            <button
                                type="button"
                                onClick={fetchOrder}
                                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-sm border border-outline-variant text-xs font-semibold uppercase tracking-wider cursor-pointer"
                            >
                                <RefreshCw className="w-3.5 h-3.5" />
                                <span>Retry</span>
                            </button>
                        )}
                    </div>
                </div>
            </div>
        );
    }

    const isCancelled = order.orderStatus === "Cancelled";
    const canCancel = isOrderCancellable(order.orderStatus);
    const currentStageIdx = TIMELINE_STAGES.findIndex((s) => s.key === order.orderStatus);
    const paymentDetails = order.paymentDetails || {};
    const refundKey = paymentDetails.refundStatus || "None";
    const refundMeta = REFUND_STATUS_META[refundKey] || REFUND_STATUS_META.None;
    const addr = order.shippingAddress || {};

    return (
        <div className="bg-surface text-on-surface min-h-[75vh]">
            {/* Breadcrumb */}
            <div className="border-b border-outline-variant/60 bg-surface-container-low/50">
                <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-wrap items-center gap-2 text-xs text-on-surface-variant">
                    <Link to="/" className="hover:text-on-surface">
                        Home
                    </Link>
                    <span>/</span>
                    <Link to="/account" className="hover:text-on-surface">
                        My Account
                    </Link>
                    <span>/</span>
                    <Link to="/orders" className="hover:text-on-surface">
                        My Orders
                    </Link>
                    <span>/</span>
                    <span className="text-primary-text font-medium">Order Details</span>
                </div>
            </div>

            <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6">
                {/* 4.1 Order Header */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-outline-variant/70">
                    <div className="space-y-1.5">
                        <Link
                            to="/orders"
                            className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-on-surface-variant hover:text-on-surface"
                        >
                            <ArrowLeft className="w-3.5 h-3.5" />
                            <span>Back to My Orders</span>
                        </Link>
                        <div className="flex flex-wrap items-center gap-2.5 pt-1">
                            <h1 className="font-display text-2xl sm:text-4xl font-semibold text-on-surface">
                                Order #{order.orderNumber}
                            </h1>
                            <span
                                className={`px-2.5 py-1 rounded-[2px] border text-[11px] font-semibold uppercase tracking-wider ${
                                    ORDER_STATUS_STYLES[order.orderStatus] || ORDER_STATUS_STYLES.Pending
                                }`}
                            >
                                {order.orderStatus}
                            </span>
                            <span
                                className={`px-2.5 py-1 rounded-[2px] border text-[11px] font-semibold uppercase tracking-wider ${
                                    PAYMENT_STATUS_STYLES[order.paymentStatus] ||
                                    PAYMENT_STATUS_STYLES.Pending
                                }`}
                            >
                                Payment {order.paymentStatus}
                            </span>
                        </div>
                        <p className="text-xs sm:text-sm text-on-surface-variant">
                            Placed on {formatOrderDateTime(order.createdAt)}
                        </p>
                    </div>

                    {canCancel && (
                        <button
                            type="button"
                            onClick={() => {
                                setCancelError("");
                                setCancelOpen(true);
                            }}
                            className="px-5 py-2.5 rounded-sm border border-[#FCA5A5] text-[#991B1B] hover:bg-[#FEE2E2] font-label text-xs font-semibold uppercase tracking-wider self-start md:self-auto cursor-pointer transition-colors"
                        >
                            Cancel Order
                        </button>
                    )}
                </div>

                {cancelSuccess && (
                    <div className="p-4 rounded-sm bg-[#E6F4EE] border border-[#0F3D33]/25 text-[#0F3D33] flex items-center gap-2.5 text-xs sm:text-sm">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>{cancelSuccess}</span>
                    </div>
                )}

                {/* View Switcher: Order Details vs Track Order */}
                <div
                    role="tablist"
                    aria-label="Order view"
                    className="inline-flex rounded-sm border border-outline-variant bg-surface-container-lowest p-1 gap-1"
                >
                    <button
                        type="button"
                        role="tab"
                        aria-selected={activeView === "details"}
                        onClick={() => switchView("details")}
                        className={`inline-flex items-center gap-2 px-4 py-2 rounded-sm font-label text-xs font-semibold uppercase tracking-[0.12em] transition-colors cursor-pointer ${
                            activeView === "details"
                                ? "bg-charcoal text-on-charcoal"
                                : "text-on-surface-variant hover:text-on-surface"
                        }`}
                    >
                        <Package className="w-3.5 h-3.5" />
                        <span>Order Details</span>
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={activeView === "track"}
                        onClick={() => switchView("track")}
                        className={`inline-flex items-center gap-2 px-4 py-2 rounded-sm font-label text-xs font-semibold uppercase tracking-[0.12em] transition-colors cursor-pointer ${
                            activeView === "track"
                                ? "bg-charcoal text-on-charcoal"
                                : "text-on-surface-variant hover:text-on-surface"
                        }`}
                    >
                        <Truck className="w-3.5 h-3.5" />
                        <span>Track Order</span>
                    </button>
                </div>

                {/* 4.2 & 4.4 Main Tracking Section */}
                {activeView === "track" && (
                <section id="track" className="bg-surface-container-lowest border border-outline-variant rounded-sm p-6 sm:p-8 space-y-6 scroll-mt-24">
                    <div>
                        <span className="font-label text-[11px] font-semibold uppercase tracking-[0.22em] text-primary-text">
                            TRACK YOUR ORDER
                        </span>
                        <h2 className="font-headline text-2xl sm:text-3xl font-semibold text-on-surface mt-1">
                            {isCancelled ? "Order Cancelled" : "Delivery Progress"}
                        </h2>
                        <p className="text-xs sm:text-sm text-on-surface-variant mt-1">
                            Follow every step of your Aurelia order, from confirmation to delivery.
                        </p>
                    </div>

                    {isCancelled ? (
                        <div className="space-y-4">
                            <div className="p-5 rounded-sm bg-[#FEE2E2]/60 border border-[#FCA5A5] space-y-2">
                                <div className="flex items-center gap-2 text-[#991B1B] font-semibold text-sm">
                                    <XCircle className="w-5 h-5 shrink-0" />
                                    <span>This order has been cancelled</span>
                                </div>
                                {order.cancelledAt && (
                                    <p className="text-xs text-[#991B1B]/90">
                                        Cancelled on {formatOrderDateTime(order.cancelledAt)}
                                    </p>
                                )}
                                {order.cancellationReason && (
                                    <p className="text-xs text-[#991B1B]/90">
                                        Reason: <strong>{order.cancellationReason}</strong>
                                    </p>
                                )}
                            </div>

                            {/* Refund Status Card */}
                            <div className={`p-5 rounded-sm border space-y-2 ${refundMeta.className}`}>
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="font-label text-xs font-semibold uppercase tracking-wider">
                                        {refundMeta.label}
                                    </span>
                                    {paymentDetails.refundAmount != null && (
                                        <span className="font-semibold text-sm tabular-nums">
                                            {formatPaise(paymentDetails.refundAmount)}
                                        </span>
                                    )}
                                </div>
                                <p className="text-xs leading-relaxed">{refundMeta.description}</p>
                                <div className="flex flex-wrap gap-x-5 gap-y-1 text-[11px] pt-1">
                                    {paymentDetails.refundId && (
                                        <span>
                                            Refund Ref: <strong>{paymentDetails.refundId}</strong>
                                        </span>
                                    )}
                                    {paymentDetails.refundInitiatedAt && (
                                        <span>
                                            Initiated: {formatOrderDateTime(paymentDetails.refundInitiatedAt)}
                                        </span>
                                    )}
                                    {paymentDetails.refundedAt && (
                                        <span>
                                            Completed: {formatOrderDateTime(paymentDetails.refundedAt)}
                                        </span>
                                    )}
                                    {paymentDetails.refundFailureReason && (
                                        <span>Note: {paymentDetails.refundFailureReason}</span>
                                    )}
                                </div>
                            </div>
                        </div>
                    ) : (
                        <ol className="relative space-y-0">
                            {TIMELINE_STAGES.map((stage, idx) => {
                                const Icon = STAGE_ICONS[stage.key] || Package;
                                const completed = idx < currentStageIdx;
                                const current = idx === currentStageIdx;
                                const isLast = idx === TIMELINE_STAGES.length - 1;

                                // Only display real backend timestamps where accurate
                                const stageTimestamp =
                                    stage.key === "Pending"
                                        ? formatOrderDateTime(order.createdAt)
                                        : stage.key === "Delivered" && order.orderStatus === "Delivered"
                                          ? formatOrderDateTime(order.updatedAt)
                                          : null;

                                return (
                                    <li key={stage.key} className="relative flex gap-4 pb-6 last:pb-0">
                                        {/* Vertical connector */}
                                        {!isLast && (
                                            <span
                                                aria-hidden="true"
                                                className={`absolute left-[17px] top-9 bottom-0 w-[2px] ${
                                                    completed ? "bg-[#B89A52]" : "bg-outline-variant/60"
                                                }`}
                                            />
                                        )}

                                        {/* Stage icon */}
                                        <div
                                            className={`relative z-10 w-9 h-9 rounded-full flex items-center justify-center border shrink-0 ${
                                                completed
                                                    ? "bg-[#B89A52] text-white border-[#B89A52]"
                                                    : current
                                                      ? "bg-[#171615] text-[#FAF8F5] border-[#B89A52] ring-4 ring-[#B89A52]/20"
                                                      : "bg-surface text-on-surface-variant border-outline-variant"
                                            }`}
                                        >
                                            {completed ? (
                                                <Check className="w-4 h-4" />
                                            ) : (
                                                <Icon className="w-4 h-4" />
                                            )}
                                        </div>

                                        {/* Stage copy */}
                                        <div className="pt-1 min-w-0 flex-1">
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <h3
                                                    className={`font-headline text-lg font-semibold ${
                                                        completed || current
                                                            ? "text-on-surface"
                                                            : "text-on-surface-variant"
                                                    }`}
                                                >
                                                    {stage.title}
                                                </h3>
                                                <div className="flex items-center gap-2">
                                                    {current && (
                                                        <span className="px-2 py-0.5 rounded-[2px] bg-[#171615] text-[#D5C19A] font-label text-[10px] font-semibold uppercase tracking-wider">
                                                            Current Stage
                                                        </span>
                                                    )}
                                                    {stageTimestamp && (
                                                        <span className="text-xs text-on-surface-variant">
                                                            {stageTimestamp}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                            <p
                                                className={`text-xs sm:text-sm mt-0.5 leading-relaxed ${
                                                    completed || current
                                                        ? "text-on-surface-variant"
                                                        : "text-on-surface-variant/70"
                                                }`}
                                            >
                                                {stage.description}
                                            </p>
                                        </div>
                                    </li>
                                );
                            })}
                        </ol>
                    )}
                </section>
                )}

                {/* Two-Column Order Details */}
                {activeView === "details" && (
                <div id="details" className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start scroll-mt-24">
                    {/* Left Column: Items + Delivery Address */}
                    <div className="lg:col-span-7 space-y-6">
                        {/* 5. Items in This Order */}
                        <section className="bg-surface-container-lowest border border-outline-variant rounded-sm p-6 space-y-4">
                            <div className="flex items-center justify-between gap-2 border-b border-outline-variant/60 pb-3">
                                <h2 className="font-label text-xs font-semibold uppercase tracking-[0.18em] text-primary-text">
                                    ITEMS IN THIS ORDER ({order.items?.length || 0})
                                </h2>
                            </div>

                            <div className="divide-y divide-outline-variant/60">
                                {(order.items || []).map((item) => {
                                    const productSlug =
                                        typeof item.product === "object" ? item.product?.slug : null;
                                    const productHref = productSlug
                                        ? `/product/${encodeURIComponent(productSlug)}`
                                        : null;
                                    const itemImg = (
                                        <img
                                            src={item.image || heroBannerImg}
                                            alt={item.productName}
                                            onError={(e) => {
                                                if (e.currentTarget.dataset.fallbackApplied) return;
                                                e.currentTarget.dataset.fallbackApplied = "true";
                                                e.currentTarget.src = heroBannerImg;
                                            }}
                                            className="w-16 h-20 rounded-sm object-cover border border-outline-variant/70 bg-surface-container-low shrink-0"
                                        />
                                    );
                                    return (
                                    <div
                                        key={item._id || `${item.product}-${item.variantId}`}
                                        className="py-4 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                                    >
                                        <div className="flex items-center gap-4 min-w-0">
                                            {productHref ? (
                                                <Link
                                                    to={productHref}
                                                    className="shrink-0 hover:opacity-90 transition-opacity"
                                                >
                                                    {itemImg}
                                                </Link>
                                            ) : (
                                                itemImg
                                            )}
                                            <div className="min-w-0 space-y-1">
                                                {productHref ? (
                                                    <Link
                                                        to={productHref}
                                                        className="font-headline text-lg font-semibold text-on-surface hover:text-primary-text transition-colors truncate block"
                                                    >
                                                        {item.productName}
                                                    </Link>
                                                ) : (
                                                    <p className="font-headline text-lg font-semibold text-on-surface truncate">
                                                        {item.productName}
                                                    </p>
                                                )}
                                                <p className="text-xs text-on-surface-variant">
                                                    Size: <strong className="text-on-surface">{item.size}</strong>
                                                    {item.sku ? ` · SKU: ${item.sku}` : ""}
                                                </p>
                                                <p className="text-xs text-on-surface-variant tabular-nums">
                                                    Qty {item.quantity} × {formatPaise(item.unitPrice)}
                                                </p>
                                            </div>
                                        </div>

                                        <div className="sm:text-right shrink-0">
                                            <span className="font-semibold text-base tabular-nums text-on-surface">
                                                {formatPaise(item.totalPrice)}
                                            </span>
                                        </div>
                                    </div>
                                    );
                                })}
                            </div>
                        </section>

                        {/* 6. Delivery Address Snapshot */}
                        <section className="bg-surface-container-lowest border border-outline-variant rounded-sm p-6 space-y-3">
                            <div className="flex items-center gap-2 border-b border-outline-variant/60 pb-3">
                                <MapPin className="w-4 h-4 text-primary-text" />
                                <h2 className="font-label text-xs font-semibold uppercase tracking-[0.18em] text-primary-text">
                                    DELIVERY ADDRESS
                                </h2>
                            </div>
                            <div className="text-sm space-y-1 text-on-surface-variant">
                                <p className="font-semibold text-on-surface">{addr.fullName}</p>
                                <p>
                                    {addr.addressLine1}
                                    {addr.addressLine2 ? `, ${addr.addressLine2}` : ""}
                                </p>
                                <p>
                                    {addr.city}, {addr.state} — {addr.postalCode}
                                </p>
                                <p>{addr.country || "India"}</p>
                                <p className="pt-1 text-xs text-on-surface tabular-nums">
                                    Phone: <strong>{addr.phone}</strong>
                                </p>
                            </div>
                        </section>
                    </div>

                    {/* Right Column: Price Breakdown + Payment Information */}
                    <div className="lg:col-span-5 space-y-6">
                        {/* 8. Price Breakdown */}
                        <section className="bg-surface-container-lowest border border-outline-variant rounded-sm p-6 space-y-4">
                            <h2 className="font-label text-xs font-semibold uppercase tracking-[0.18em] text-primary-text border-b border-outline-variant/60 pb-3">
                                ORDER SUMMARY
                            </h2>

                            <div className="space-y-2.5 text-sm">
                                <div className="flex justify-between text-on-surface-variant">
                                    <span>Item Subtotal</span>
                                    <span className="tabular-nums text-on-surface">
                                        {formatPaise(order.subtotal)}
                                    </span>
                                </div>

                                {order.discount > 0 && (
                                    <div className="flex justify-between text-[#0F3D33]">
                                        <span>
                                            Discount
                                            {order.couponCode ? ` (${order.couponCode})` : ""}
                                        </span>
                                        <span className="tabular-nums font-medium">
                                            -{formatPaise(order.discount)}
                                        </span>
                                    </div>
                                )}

                                <div className="flex justify-between text-on-surface-variant">
                                    <span>Shipping Charge</span>
                                    <span className="tabular-nums text-on-surface">
                                        {order.shippingCharge > 0
                                            ? formatPaise(order.shippingCharge)
                                            : "Free"}
                                    </span>
                                </div>

                                <div className="pt-3 border-t border-outline-variant flex justify-between items-baseline">
                                    <span className="font-semibold text-on-surface">Order Total</span>
                                    <span className="font-headline text-2xl font-semibold tabular-nums text-on-surface">
                                        {formatPaise(order.totalAmount)}
                                    </span>
                                </div>
                            </div>
                        </section>

                        {/* 7. Payment Information */}
                        <section className="bg-surface-container-lowest border border-outline-variant rounded-sm p-6 space-y-4">
                            <div className="flex items-center gap-2 border-b border-outline-variant/60 pb-3">
                                <CreditCard className="w-4 h-4 text-primary-text" />
                                <h2 className="font-label text-xs font-semibold uppercase tracking-[0.18em] text-primary-text">
                                    PAYMENT INFORMATION
                                </h2>
                            </div>

                            <div className="space-y-2.5 text-xs sm:text-sm">
                                <div className="flex justify-between gap-2">
                                    <span className="text-on-surface-variant">Payment Method</span>
                                    <span className="font-semibold text-on-surface">
                                        {order.paymentMethod === "COD"
                                            ? "Cash on Delivery"
                                            : order.paymentMethod}
                                    </span>
                                </div>

                                <div className="flex justify-between items-center gap-2">
                                    <span className="text-on-surface-variant">Payment Status</span>
                                    <span
                                        className={`px-2 py-0.5 rounded-[2px] border text-[11px] font-semibold uppercase ${
                                            PAYMENT_STATUS_STYLES[order.paymentStatus] ||
                                            PAYMENT_STATUS_STYLES.Pending
                                        }`}
                                    >
                                        {order.paymentStatus}
                                    </span>
                                </div>

                                {paymentDetails.paidAt && (
                                    <div className="flex justify-between gap-2">
                                        <span className="text-on-surface-variant">Paid On</span>
                                        <span className="text-on-surface">
                                            {formatOrderDate(paymentDetails.paidAt)}
                                        </span>
                                    </div>
                                )}

                                {paymentDetails.razorpayPaymentId && (
                                    <div className="flex justify-between gap-2">
                                        <span className="text-on-surface-variant">Transaction ID</span>
                                        <span className="font-mono text-xs text-on-surface break-all text-right">
                                            {paymentDetails.razorpayPaymentId}
                                        </span>
                                    </div>
                                )}

                                {paymentDetails.razorpayOrderId && !paymentDetails.razorpayPaymentId && (
                                    <div className="flex justify-between gap-2">
                                        <span className="text-on-surface-variant">Payment Ref</span>
                                        <span className="font-mono text-xs text-on-surface break-all text-right">
                                            {paymentDetails.razorpayOrderId}
                                        </span>
                                    </div>
                                )}

                                {refundKey !== "None" && (
                                    <div className="flex justify-between items-center gap-2 pt-2 border-t border-outline-variant/50">
                                        <span className="text-on-surface-variant">Refund Status</span>
                                        <span className="font-semibold text-on-surface">
                                            {refundMeta.label}
                                        </span>
                                    </div>
                                )}
                            </div>

                            <div className="pt-2 border-t border-outline-variant/50 flex items-center gap-2 text-[11px] text-on-surface-variant">
                                <ShieldCheck className="w-4 h-4 text-primary-text shrink-0" />
                                <span>
                                    {order.paymentMethod === "COD"
                                        ? "Pay via cash or UPI upon delivery. Payment status updates after delivery."
                                        : "Payments are verified securely via Razorpay."}
                                </span>
                            </div>
                        </section>
                    </div>
                </div>
                )}
            </div>

            <CancelOrderModal
                open={cancelOpen}
                orderNumber={order.orderNumber}
                submitting={cancelling}
                error={cancelError}
                onClose={() => !cancelling && setCancelOpen(false)}
                onConfirm={handleConfirmCancel}
            />
        </div>
    );
}
