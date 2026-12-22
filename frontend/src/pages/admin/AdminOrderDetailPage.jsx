import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
    AlertTriangle,
    ArrowLeft,
    CheckCircle2,
    CreditCard,
    MapPin,
    Package,
    RefreshCw,
    RotateCcw,
    Truck,
    XCircle
} from "lucide-react";
import API, { formatPaise } from "../../api/api";
import { useAuth } from "../../context/AuthContext";
import {
    ORDER_STATUS_STYLES,
    PAYMENT_STATUS_STYLES,
    REFUND_STATUS_LABELS,
    REFUND_STATUS_STYLES
} from "../../components/admin/orderBadges";

const NEXT_STEP_MAP = {
    Pending: { nextStatus: "Confirmed", label: "Mark as Confirmed" },
    Confirmed: { nextStatus: "Processing", label: "Mark as Processing" },
    Processing: { nextStatus: "Shipped", label: "Mark as Shipped" },
    Shipped: { nextStatus: "Delivered", label: "Mark as Delivered" }
};

const TIMELINE_STEPS = ["Pending", "Confirmed", "Processing", "Shipped", "Delivered"];
const CANCELLABLE_STATUSES = ["Pending", "Confirmed", "Processing"];

export default function AdminOrderDetailPage() {
    const { orderId } = useParams();
    const navigate = useNavigate();
    const { logout } = useAuth();

    const [order, setOrder] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [actionLoading, setActionLoading] = useState(false);
    const [actionFeedback, setActionFeedback] = useState({ type: "", text: "" });
    const [cancelModalOpen, setCancelModalOpen] = useState(false);
    const [cancelReason, setCancelReason] = useState("");

    const fetchOrder = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const res = await API.get(`/admin/orders/${orderId}`);
            setOrder(res.data?.data?.order || null);
        } catch (err) {
            if (err.response?.status === 401) {
                logout();
                navigate("/admin/login", { replace: true });
                return;
            }
            setError(err.response?.data?.message || "Order not found or invalid ID.");
        } finally {
            setLoading(false);
        }
    }, [orderId, logout, navigate]);

    useEffect(() => {
        fetchOrder();
    }, [fetchOrder]);

    const handleAdvanceStatus = async (nextStatus) => {
        if (!order || actionLoading) return;
        setActionLoading(true);
        setActionFeedback({ type: "", text: "" });
        try {
            const res = await API.patch(`/admin/orders/${order._id}/status`, {
                orderStatus: nextStatus
            });
            setOrder((prev) => ({
                ...(res.data?.data?.order || prev),
                user: prev?.user
            }));
            await fetchOrder();
            setActionFeedback({
                type: "success",
                text: `Order status updated to ${nextStatus}.`
            });
        } catch (err) {
            setActionFeedback({
                type: "error",
                text: err.response?.data?.message || "Could not update order status."
            });
        } finally {
            setActionLoading(false);
        }
    };

    const handleMarkCodPaid = async () => {
        if (!order || actionLoading) return;
        setActionLoading(true);
        setActionFeedback({ type: "", text: "" });
        try {
            await API.patch(`/admin/orders/${order._id}/status`, {
                paymentStatus: "Paid"
            });
            await fetchOrder();
            setActionFeedback({
                type: "success",
                text: "COD payment marked as Paid."
            });
        } catch (err) {
            setActionFeedback({
                type: "error",
                text: err.response?.data?.message || "Could not mark COD payment as Paid."
            });
        } finally {
            setActionLoading(false);
        }
    };

    const handleConfirmCancel = async () => {
        if (!order || actionLoading) return;
        setActionLoading(true);
        setActionFeedback({ type: "", text: "" });
        try {
            await API.patch(`/admin/orders/${order._id}/status`, {
                orderStatus: "Cancelled",
                reason: cancelReason.trim() || "Cancelled by administrator"
            });
            setCancelModalOpen(false);
            setCancelReason("");
            await fetchOrder();
            setActionFeedback({
                type: "success",
                text: "Order cancelled. Inventory/coupon restoration and refund workflow handled by server."
            });
        } catch (err) {
            setActionFeedback({
                type: "error",
                text: err.response?.data?.message || "Could not cancel order."
            });
        } finally {
            setActionLoading(false);
        }
    };

    const handleRetryRefund = async () => {
        if (!order || actionLoading) return;
        setActionLoading(true);
        setActionFeedback({ type: "", text: "" });
        try {
            const res = await API.post(`/admin/orders/${order._id}/refund/retry`);
            const updatedOrder = res.data?.data?.order;
            if (updatedOrder) {
                setOrder(updatedOrder);
            } else {
                await fetchOrder();
            }
            const nextRefundStatus = updatedOrder?.paymentDetails?.refundStatus;
            const failureReason = updatedOrder?.paymentDetails?.refundFailureReason;
            if (nextRefundStatus === "Failed") {
                setActionFeedback({
                    type: "error",
                    text: `Refund failed: ${failureReason || "Razorpay rejected the refund request."}`
                });
            } else if (nextRefundStatus === "Processed") {
                setActionFeedback({
                    type: "success",
                    text: "Refund processed successfully."
                });
            } else {
                setActionFeedback({
                    type: "success",
                    text: "Refund retry initiated. Order details refreshed."
                });
            }
        } catch (err) {
            setActionFeedback({
                type: "error",
                text: err.response?.data?.message || "Refund retry could not be initiated."
            });
        } finally {
            setActionLoading(false);
        }
    };

    if (loading) {
        return (
            <div className="space-y-4 max-w-6xl">
                <div className="h-6 w-36 bg-surface-container-high rounded animate-pulse" />
                <div className="h-72 bg-surface-container-lowest border border-outline-variant/70 rounded-sm animate-pulse" />
            </div>
        );
    }

    if (error || !order) {
        return (
            <div className="max-w-lg bg-surface-container-lowest border border-outline-variant rounded-sm p-8 text-center">
                <AlertTriangle className="w-8 h-8 text-[#991B1B] mx-auto mb-3" />
                <h2 className="font-headline text-2xl font-semibold text-on-surface mb-1.5">
                    Order Not Available
                </h2>
                <p className="text-xs sm:text-sm text-on-surface-variant mb-5">
                    {error || "This order could not be found."}
                </p>
                <Link
                    to="/admin/orders"
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-sm bg-charcoal text-on-charcoal text-xs font-semibold uppercase tracking-wider"
                >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back to Orders</span>
                </Link>
            </div>
        );
    }

    const nextStep = NEXT_STEP_MAP[order.orderStatus];
    const isRazorpayPendingUnpaid =
        order.paymentMethod === "Razorpay" &&
        order.orderStatus === "Pending" &&
        order.paymentStatus !== "Paid";
    const canCancel = CANCELLABLE_STATUSES.includes(order.orderStatus);
    const canMarkCodPaid =
        order.paymentMethod === "COD" &&
        order.orderStatus === "Delivered" &&
        order.paymentStatus === "Pending";
    const refundStatus = order.paymentDetails?.refundStatus || "None";
    const canRetryRefund =
        order.orderStatus === "Cancelled" &&
        order.paymentStatus === "Paid" &&
        refundStatus === "Failed";

    const currentTimelineIdx = TIMELINE_STEPS.indexOf(order.orderStatus);

    return (
        <div className="space-y-6 max-w-6xl">
            {/* Top Navigation & Header Summary */}
            <div className="flex flex-wrap items-center justify-between gap-4">
                <Link
                    to="/admin/orders"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-on-surface-variant hover:text-on-surface"
                >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back to Orders</span>
                </Link>

                <button
                    type="button"
                    onClick={fetchOrder}
                    disabled={actionLoading}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-outline-variant bg-surface-container-lowest text-xs font-semibold uppercase tracking-wider hover:border-charcoal cursor-pointer"
                >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Refresh</span>
                </button>
            </div>

            {actionFeedback.text && (
                <div
                    role="alert"
                    className={`px-4 py-3 rounded-sm text-xs font-medium flex items-center gap-2 ${
                        actionFeedback.type === "success"
                            ? "bg-emerald-50 border border-emerald-200 text-emerald-800"
                            : "bg-[#FEE2E2] border border-[#FCA5A5] text-[#991B1B]"
                    }`}
                >
                    {actionFeedback.type === "success" ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                    )}
                    <span>{actionFeedback.text}</span>
                </div>
            )}

            {/* Order Header + Allowed Admin Actions */}
            <section className="bg-surface-container-lowest border border-outline-variant/80 rounded-sm p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                        <h2 className="font-mono text-xl sm:text-2xl font-bold text-on-surface">
                            {order.orderNumber}
                        </h2>
                        <span
                            className={`px-2.5 py-0.5 rounded-[2px] border text-[10px] font-semibold uppercase tracking-wider ${
                                ORDER_STATUS_STYLES[order.orderStatus]
                            }`}
                        >
                            {order.orderStatus}
                        </span>
                        <span
                            className={`px-2.5 py-0.5 rounded-[2px] border text-[10px] font-semibold uppercase tracking-wider ${
                                PAYMENT_STATUS_STYLES[order.paymentStatus]
                            }`}
                        >
                            {order.paymentMethod} • {order.paymentStatus}
                        </span>
                        {refundStatus !== "None" && (
                            <span
                                className={`px-2.5 py-0.5 rounded-[2px] border text-[10px] font-semibold uppercase tracking-wider ${
                                    REFUND_STATUS_STYLES[refundStatus]
                                }`}
                            >
                                {REFUND_STATUS_LABELS[refundStatus] || refundStatus}
                            </span>
                        )}
                    </div>
                    <p className="text-xs text-on-surface-variant mt-1.5">
                        Placed on{" "}
                        {new Date(order.createdAt).toLocaleString("en-IN", {
                            dateStyle: "medium",
                            timeStyle: "short"
                        })}
                    </p>
                </div>

                {/* Strict Backend-Allowed Action Buttons */}
                <div className="flex flex-wrap items-center gap-2.5">
                    {nextStep && (
                        <button
                            type="button"
                            disabled={actionLoading || isRazorpayPendingUnpaid}
                            title={
                                isRazorpayPendingUnpaid
                                    ? "Razorpay payment must be Paid before confirming"
                                    : undefined
                            }
                            onClick={() => handleAdvanceStatus(nextStep.nextStatus)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-sm bg-charcoal text-on-charcoal hover:bg-primary hover:text-on-primary disabled:opacity-45 text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer"
                        >
                            <Truck className="w-3.5 h-3.5" />
                            <span>{nextStep.label}</span>
                        </button>
                    )}

                    {canMarkCodPaid && (
                        <button
                            type="button"
                            disabled={actionLoading}
                            onClick={handleMarkCodPaid}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-sm bg-[#0F3D33] text-white hover:opacity-90 disabled:opacity-50 text-xs font-semibold uppercase tracking-wider cursor-pointer"
                        >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Mark COD Paid</span>
                        </button>
                    )}

                    {canCancel && (
                        <button
                            type="button"
                            disabled={actionLoading}
                            onClick={() => setCancelModalOpen(true)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-sm border border-red-200 text-[#991B1B] hover:bg-red-50 disabled:opacity-50 text-xs font-semibold uppercase tracking-wider cursor-pointer"
                        >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Cancel Order</span>
                        </button>
                    )}

                    {canRetryRefund && (
                        <button
                            type="button"
                            disabled={actionLoading}
                            onClick={handleRetryRefund}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-sm bg-[#991B1B] text-white hover:opacity-90 disabled:opacity-50 text-xs font-semibold uppercase tracking-wider cursor-pointer"
                        >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>{actionLoading ? "Retrying..." : "Retry Refund"}</span>
                        </button>
                    )}
                </div>
            </section>

            {/* E. Order Timeline */}
            <section className="bg-surface-container-lowest border border-outline-variant/80 rounded-sm p-5 sm:p-6 space-y-4">
                <h3 className="font-headline text-xl font-semibold text-on-surface">
                    Order Status &amp; Timeline
                </h3>

                {order.orderStatus === "Cancelled" ? (
                    <div className="p-4 rounded-sm bg-red-50 border border-red-200 text-xs text-[#991B1B] space-y-1">
                        <p className="font-semibold uppercase tracking-wider">Order Cancelled</p>
                        {order.cancelledAt && (
                            <p>
                                Cancelled at:{" "}
                                {new Date(order.cancelledAt).toLocaleString("en-IN", {
                                    dateStyle: "medium",
                                    timeStyle: "short"
                                })}
                            </p>
                        )}
                        {order.cancellationReason && (
                            <p>Reason: {order.cancellationReason}</p>
                        )}
                    </div>
                ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                        {TIMELINE_STEPS.map((step, idx) => {
                            const reached = currentTimelineIdx >= idx;
                            const isCurrent = order.orderStatus === step;
                            return (
                                <div
                                    key={step}
                                    className={`p-3 rounded-sm border text-xs ${
                                        isCurrent
                                            ? "border-charcoal bg-charcoal text-on-charcoal"
                                            : reached
                                              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                                              : "border-outline-variant/70 bg-surface text-on-surface-variant"
                                    }`}
                                >
                                    <p className="font-semibold uppercase tracking-wider text-[10px]">
                                        Step {idx + 1}
                                    </p>
                                    <p className="font-medium mt-1">{step}</p>
                                </div>
                            );
                        })}
                    </div>
                )}
            </section>

            {/* Main Grid: Items + Breakdown + Customer + Payment */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Left: B. Ordered Products & C. Price Breakdown */}
                <div className="lg:col-span-7 space-y-6">
                    <section className="bg-surface-container-lowest border border-outline-variant/80 rounded-sm p-5 sm:p-6 space-y-4">
                        <div className="flex items-center gap-2 pb-3 border-b border-outline-variant/60">
                            <Package className="w-4 h-4 text-primary-text" />
                            <h3 className="font-headline text-xl font-semibold text-on-surface">
                                Ordered Items (Snapshot)
                            </h3>
                        </div>

                        <div className="divide-y divide-outline-variant/50">
                            {(order.items || []).map((item) => (
                                <div
                                    key={item._id || `${item.product}:${item.variantId}`}
                                    className="py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-4"
                                >
                                    <div className="flex items-center gap-3 min-w-0">
                                        <div className="w-12 h-14 rounded-sm bg-surface-container-low border border-outline-variant/60 overflow-hidden shrink-0">
                                            {item.image && (
                                                <img
                                                    src={item.image}
                                                    alt={item.productName}
                                                    className="w-full h-full object-cover"
                                                />
                                            )}
                                        </div>
                                        <div className="min-w-0">
                                            <p className="text-sm font-semibold text-on-surface truncate">
                                                {item.productName}
                                            </p>
                                            <p className="text-xs text-on-surface-variant">
                                                {item.size}
                                                {item.sku ? ` • SKU ${item.sku}` : ""}
                                            </p>
                                            <p className="text-xs text-on-surface-variant mt-0.5 tabular-nums">
                                                {formatPaise(item.unitPrice)} × {item.quantity}
                                            </p>
                                        </div>
                                    </div>
                                    <span className="text-sm font-semibold text-on-surface tabular-nums shrink-0">
                                        {formatPaise(item.totalPrice)}
                                    </span>
                                </div>
                            ))}
                        </div>

                        {/* C. Price Breakdown */}
                        <div className="pt-4 mt-4 border-t border-outline-variant/70 space-y-2 text-xs tabular-nums">
                            <div className="flex justify-between text-on-surface-variant">
                                <span>Subtotal</span>
                                <span>{formatPaise(order.subtotal)}</span>
                            </div>
                            {order.discount > 0 && (
                                <div className="flex justify-between text-emerald-800 font-medium">
                                    <span>
                                        Discount
                                        {order.couponCode ? ` (${order.couponCode})` : ""}
                                    </span>
                                    <span>-{formatPaise(order.discount)}</span>
                                </div>
                            )}
                            <div className="flex justify-between text-on-surface-variant">
                                <span>Shipping (India)</span>
                                <span>
                                    {order.shippingCharge === 0
                                        ? "Free"
                                        : formatPaise(order.shippingCharge)}
                                </span>
                            </div>
                            <div className="flex justify-between text-sm font-bold text-on-surface pt-2 border-t border-outline-variant/60">
                                <span>Total Amount</span>
                                <span>{formatPaise(order.totalAmount)}</span>
                            </div>
                        </div>
                    </section>
                </div>

                {/* Right: A. Customer & Address + D. Payment & Refund */}
                <div className="lg:col-span-5 space-y-6">
                    <section className="bg-surface-container-lowest border border-outline-variant/80 rounded-sm p-5 sm:p-6 space-y-3">
                        <div className="flex items-center gap-2 pb-3 border-b border-outline-variant/60">
                            <MapPin className="w-4 h-4 text-primary-text" />
                            <h3 className="font-headline text-xl font-semibold text-on-surface">
                                Customer &amp; Shipping
                            </h3>
                        </div>

                        <div className="text-xs space-y-1.5">
                            <p className="font-semibold text-sm text-on-surface">
                                {order.user?.name || order.shippingAddress?.fullName}
                            </p>
                            {order.user?.email && (
                                <p className="text-on-surface-variant">{order.user.email}</p>
                            )}
                            <p className="text-on-surface-variant">
                                Phone: {order.shippingAddress?.phone || order.user?.phone || "—"}
                            </p>
                        </div>

                        {order.shippingAddress && (
                            <div className="pt-3 border-t border-outline-variant/50 text-xs text-on-surface-variant leading-relaxed">
                                <p className="font-semibold text-on-surface mb-0.5">
                                    {order.shippingAddress.fullName}
                                </p>
                                <p>{order.shippingAddress.addressLine1}</p>
                                {order.shippingAddress.addressLine2 && (
                                    <p>{order.shippingAddress.addressLine2}</p>
                                )}
                                <p>
                                    {order.shippingAddress.city}, {order.shippingAddress.state} —{" "}
                                    {order.shippingAddress.postalCode}
                                </p>
                                <p>{order.shippingAddress.country || "India"}</p>
                            </div>
                        )}
                    </section>

                    <section className="bg-surface-container-lowest border border-outline-variant/80 rounded-sm p-5 sm:p-6 space-y-3">
                        <div className="flex items-center gap-2 pb-3 border-b border-outline-variant/60">
                            <CreditCard className="w-4 h-4 text-primary-text" />
                            <h3 className="font-headline text-xl font-semibold text-on-surface">
                                Payment &amp; Refund Details
                            </h3>
                        </div>

                        <dl className="text-xs space-y-2">
                            <div className="flex justify-between gap-2">
                                <dt className="text-on-surface-variant">Method</dt>
                                <dd className="font-semibold text-on-surface">
                                    {order.paymentMethod}
                                </dd>
                            </div>
                            <div className="flex justify-between gap-2">
                                <dt className="text-on-surface-variant">Payment Status</dt>
                                <dd className="font-semibold text-on-surface">
                                    {order.paymentStatus}
                                </dd>
                            </div>
                            {order.paymentDetails?.paidAt && (
                                <div className="flex justify-between gap-2">
                                    <dt className="text-on-surface-variant">Paid At</dt>
                                    <dd className="text-on-surface">
                                        {new Date(order.paymentDetails.paidAt).toLocaleString(
                                            "en-IN",
                                            { dateStyle: "medium", timeStyle: "short" }
                                        )}
                                    </dd>
                                </div>
                            )}
                            {order.paymentDetails?.razorpayOrderId && (
                                <div className="flex justify-between gap-2">
                                    <dt className="text-on-surface-variant">Razorpay Order ID</dt>
                                    <dd className="font-mono text-on-surface break-all text-right">
                                        {order.paymentDetails.razorpayOrderId}
                                    </dd>
                                </div>
                            )}
                            {order.paymentDetails?.razorpayPaymentId && (
                                <div className="flex justify-between gap-2">
                                    <dt className="text-on-surface-variant">Razorpay Payment ID</dt>
                                    <dd className="font-mono text-on-surface break-all text-right">
                                        {order.paymentDetails.razorpayPaymentId}
                                    </dd>
                                </div>
                            )}
                            <div className="flex justify-between gap-2 pt-2 border-t border-outline-variant/50">
                                <dt className="text-on-surface-variant">Refund Status</dt>
                                <dd className="font-semibold text-on-surface">
                                    {REFUND_STATUS_LABELS[refundStatus] || refundStatus}
                                </dd>
                            </div>
                            {order.paymentDetails?.refundAmount > 0 && (
                                <div className="flex justify-between gap-2">
                                    <dt className="text-on-surface-variant">Refund Amount</dt>
                                    <dd className="font-semibold tabular-nums text-on-surface">
                                        {formatPaise(order.paymentDetails.refundAmount)}
                                    </dd>
                                </div>
                            )}
                            {order.paymentDetails?.refundId && (
                                <div className="flex justify-between gap-2">
                                    <dt className="text-on-surface-variant">Razorpay Refund ID</dt>
                                    <dd className="font-mono text-on-surface break-all text-right">
                                        {order.paymentDetails.refundId}
                                    </dd>
                                </div>
                            )}
                            {order.paymentDetails?.refundedAt && (
                                <div className="flex justify-between gap-2">
                                    <dt className="text-on-surface-variant">Refunded At</dt>
                                    <dd className="text-on-surface">
                                        {new Date(order.paymentDetails.refundedAt).toLocaleString(
                                            "en-IN",
                                            { dateStyle: "medium", timeStyle: "short" }
                                        )}
                                    </dd>
                                </div>
                            )}
                            {order.paymentDetails?.refundFailureReason && (
                                <div className="pt-2 text-[#991B1B]">
                                    <span className="font-semibold">Failure Reason: </span>
                                    <span>{order.paymentDetails.refundFailureReason}</span>
                                </div>
                            )}
                        </dl>
                    </section>
                </div>
            </div>

            {/* Cancel Confirmation Modal */}
            {cancelModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
                    <div
                        onClick={() => setCancelModalOpen(false)}
                        className="fixed inset-0 bg-charcoal/50 backdrop-blur-xs"
                    />
                    <div className="relative z-10 max-w-md w-full bg-surface-container-lowest border border-outline-variant rounded-sm p-6 space-y-4 shadow-xl">
                        <h3 className="font-headline text-xl font-semibold text-on-surface">
                            Cancel Order {order.orderNumber}?
                        </h3>
                        <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
                            The backend transaction will cancel this order, safely restore reserved
                            variant stock and coupon usage once, and initiate the refund workflow if
                            already paid.
                        </p>
                        <div>
                            <label className="block text-xs font-semibold text-on-surface mb-1">
                                Cancellation Reason (Optional)
                            </label>
                            <input
                                type="text"
                                value={cancelReason}
                                onChange={(e) => setCancelReason(e.target.value)}
                                placeholder="e.g. Customer requested cancellation"
                                className="w-full px-3 py-2 rounded-sm bg-surface border border-outline-variant text-xs focus:outline-none focus:border-charcoal"
                            />
                        </div>
                        <div className="flex items-center justify-end gap-3 pt-2">
                            <button
                                type="button"
                                onClick={() => setCancelModalOpen(false)}
                                className="px-4 py-2 rounded-sm border border-outline-variant text-xs font-semibold uppercase tracking-wider cursor-pointer"
                            >
                                Keep Order
                            </button>
                            <button
                                type="button"
                                disabled={actionLoading}
                                onClick={handleConfirmCancel}
                                className="px-4 py-2 rounded-sm bg-[#991B1B] text-white text-xs font-semibold uppercase tracking-wider cursor-pointer disabled:opacity-50"
                            >
                                {actionLoading ? "Cancelling..." : "Confirm Cancel"}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
