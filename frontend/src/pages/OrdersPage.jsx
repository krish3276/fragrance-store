import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CheckCircle2, Package, XCircle } from "lucide-react";
import API, { formatPaise } from "../api/api";
import { useAuth } from "../context/AuthContext";

const TIMELINE_STEPS = ["Pending", "Confirmed", "Processing", "Shipped", "Delivered"];

export default function OrdersPage() {
    const { user } = useAuth();
    const [searchParams] = useSearchParams();
    const placedOrderNumber = searchParams.get("placed");

    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [cancellingOrder, setCancellingOrder] = useState("");
    const [errorMessage, setErrorMessage] = useState("");

    const fetchOrders = useCallback(async () => {
        if (!user) {
            setLoading(false);
            return;
        }
        setLoading(true);
        try {
            const res = await API.get("/orders?page=1&limit=20");
            setOrders(res.data?.data?.orders || []);
        } catch {
            setOrders([]);
        } finally {
            setLoading(false);
        }
    }, [user]);

    useEffect(() => {
        fetchOrders();
    }, [fetchOrders]);

    const handleCancelOrder = async (orderNumber) => {
        setCancellingOrder(orderNumber);
        setErrorMessage("");
        try {
            await API.patch(`/orders/${encodeURIComponent(orderNumber)}/cancel`, {
                reason: "Cancelled by customer"
            });
            await fetchOrders();
        } catch (err) {
            setErrorMessage(err.response?.data?.message || "Unable to cancel order.");
        } finally {
            setCancellingOrder("");
        }
    };

    if (!user) {
        return (
            <div className="max-w-lg mx-auto px-4 py-20 text-center flex flex-col items-center gap-3">
                <Package className="w-8 h-8 text-primary-text" />
                <h1 className="font-headline text-3xl font-semibold">Sign in to view your orders</h1>
                <Link
                    to="/login"
                    className="mt-2 px-7 py-3 rounded-sm bg-primary text-on-primary font-label text-xs font-semibold uppercase tracking-[0.14em]"
                >
                    Sign In
                </Link>
            </div>
        );
    }

    return (
        <div className="bg-surface text-on-surface min-h-[75vh]">
            <section className="border-b border-outline-variant/70 bg-surface-container-low">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
                    <span className="font-label text-[10px] font-semibold uppercase tracking-[0.22em] text-primary-text">
                        Order History
                    </span>
                    <h1 className="font-display text-4xl sm:text-5xl font-semibold mt-1">
                        My Orders &amp; Tracking
                    </h1>
                </div>
            </section>

            <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col gap-6">
                {placedOrderNumber && (
                    <div className="p-4 rounded-xl bg-[#E6F4EE] border border-[#0F3D33]/25 text-[#0F3D33] flex items-center gap-3 text-sm">
                        <CheckCircle2 className="w-5 h-5 shrink-0" />
                        <span>
                            Thank you! Order <strong>{placedOrderNumber}</strong> has been placed successfully.
                        </span>
                    </div>
                )}

                {errorMessage && (
                    <div className="p-4 rounded-xl bg-[#FEE2E2] border border-[#FCA5A5] text-[#991B1B] text-xs sm:text-sm">
                        {errorMessage}
                    </div>
                )}

                {loading ? (
                    <p className="text-center py-12 font-headline text-2xl">Loading orders...</p>
                ) : orders.length === 0 ? (
                    <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-12 text-center flex flex-col items-center gap-3">
                        <Package className="w-8 h-8 text-primary-text" />
                        <h2 className="font-headline text-3xl font-semibold">No orders yet</h2>
                        <p className="text-xs sm:text-sm text-on-surface-variant">
                            Your Aurelia orders will appear here once you complete checkout.
                        </p>
                        <Link
                            to="/shop"
                            className="mt-2 px-7 py-3 rounded-sm bg-charcoal text-on-charcoal font-label text-xs font-semibold uppercase tracking-[0.14em]"
                        >
                            Explore Fragrances
                        </Link>
                    </div>
                ) : (
                    orders.map((order) => {
                        const isCancelled = order.orderStatus === "Cancelled";
                        const canCancel = ["Pending", "Confirmed"].includes(order.orderStatus);
                        const currentStepIdx = TIMELINE_STEPS.indexOf(order.orderStatus);

                        return (
                            <article
                                key={order._id}
                                className="bg-surface-container-lowest border border-outline-variant rounded-xl p-6 flex flex-col gap-5"
                            >
                                <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-outline-variant/60">
                                    <div>
                                        <p className="font-headline text-2xl font-semibold text-on-surface">
                                            {order.orderNumber}
                                        </p>
                                        <p className="text-xs text-on-surface-variant mt-0.5">
                                            Placed on{" "}
                                            {new Date(order.createdAt).toLocaleDateString("en-IN", {
                                                day: "numeric",
                                                month: "short",
                                                year: "numeric"
                                            })}{" "}
                                            • {order.paymentMethod} ({order.paymentStatus})
                                        </p>
                                    </div>

                                    <div className="flex items-center gap-3">
                                        <span className="font-headline text-2xl font-semibold tabular-nums">
                                            {formatPaise(order.totalAmount)}
                                        </span>
                                        {canCancel && (
                                            <button
                                                type="button"
                                                disabled={cancellingOrder === order.orderNumber}
                                                onClick={() => handleCancelOrder(order.orderNumber)}
                                                className="px-3.5 py-2 rounded-sm border border-[#FCA5A5] text-[#991B1B] hover:bg-[#FEE2E2] font-label text-[11px] font-semibold uppercase tracking-wider cursor-pointer transition-colors"
                                            >
                                                {cancellingOrder === order.orderNumber ? "Cancelling..." : "Cancel Order"}
                                            </button>
                                        )}
                                    </div>
                                </div>

                                {/* Status Timeline */}
                                {isCancelled ? (
                                    <div className="px-4 py-3 rounded-sm bg-[#FEE2E2]/70 text-[#991B1B] text-xs font-medium flex items-center gap-2">
                                        <XCircle className="w-4 h-4 shrink-0" />
                                        <span>
                                            Order Cancelled
                                            {order.paymentDetails?.refundStatus &&
                                            order.paymentDetails.refundStatus !== "None"
                                                ? ` • Refund Status: ${order.paymentDetails.refundStatus}`
                                                : ""}
                                        </span>
                                    </div>
                                ) : (
                                    <div className="grid grid-cols-5 gap-2 text-center">
                                        {TIMELINE_STEPS.map((step, idx) => {
                                            const reached = idx <= currentStepIdx;
                                            return (
                                                <div key={step} className="flex flex-col items-center gap-1.5">
                                                    <div
                                                        className={`w-full h-1.5 rounded-full ${
                                                            reached ? "bg-champagne-gold" : "bg-surface-container-high"
                                                        }`}
                                                    />
                                                    <span
                                                        className={`font-label text-[10px] uppercase tracking-wider ${
                                                            reached
                                                                ? "font-semibold text-on-surface"
                                                                : "text-on-surface-variant/70"
                                                        }`}
                                                    >
                                                        {step}
                                                    </span>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}

                                {/* Historical Item Snapshots */}
                                <div className="flex flex-col gap-2.5 pt-2">
                                    {(order.items || []).map((item, idx) => (
                                        <div
                                            key={`${item.sku || idx}`}
                                            className="flex items-center justify-between text-xs text-on-surface-variant"
                                        >
                                            <span>
                                                <strong className="text-on-surface">{item.productName}</strong> ({item.size}) ×{" "}
                                                {item.quantity}
                                            </span>
                                            <span className="tabular-nums font-medium text-on-surface">
                                                {formatPaise(item.totalPrice)}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            </article>
                        );
                    })
                )}
            </div>
        </div>
    );
}
