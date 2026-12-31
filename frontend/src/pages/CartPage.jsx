import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Minus, Plus, ShieldCheck, ShoppingBag, Sparkles, Tag, Trash2, Truck } from "lucide-react";
import API, { formatPaise } from "../api/api";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import heroBannerImg from "../assets/hero-banner.jpg";
import CartSuggestions from "../components/CartSuggestions";

export default function CartPage() {
    const { user } = useAuth();
    const { items, subtotal, loading, refreshCart } = useCart();

    const [settings, setSettings] = useState({ defaultShippingCharge: 4900, freeShippingThreshold: 99900 });
    const [busyKey, setBusyKey] = useState(null);
    const [clearing, setClearing] = useState(false);

    const [couponCode, setCouponCode] = useState("");
    const [couponData, setCouponData] = useState(null);
    const [couponError, setCouponError] = useState("");
    const [validatingCoupon, setValidatingCoupon] = useState(false);

    useEffect(() => {
        API.get("/settings")
            .then((res) => {
                const s = res.data?.data?.settings;
                if (s) setSettings(s);
            })
            .catch(() => {});
    }, []);

    const threshold = settings.freeShippingThreshold ?? 99900;
    const defaultShipping = settings.defaultShippingCharge ?? 4900;
    const discount = couponData?.discount || 0;
    const netMerchandise = Math.max(0, subtotal - discount);
    const shippingCharge = items.length === 0 ? 0 : netMerchandise >= threshold ? 0 : defaultShipping;
    const estimatedTotal = netMerchandise + shippingCharge;
    const remainingForFree = Math.max(0, threshold - netMerchandise);
    const progressPct = threshold > 0 ? Math.min(100, Math.round((netMerchandise / threshold) * 100)) : 100;

    const handleQuantity = async (item, nextQty) => {
        const key = `${item.productId}:${item.variantId}`;
        setBusyKey(key);
        try {
            if (nextQty <= 0) {
                await API.delete(`/cart/items/${item.productId}/${item.variantId}`);
            } else {
                await API.patch(`/cart/items/${item.productId}/${item.variantId}`, { quantity: nextQty });
            }
            await refreshCart();
            setCouponData(null);
        } finally {
            setBusyKey(null);
        }
    };

    const handleRemove = async (item) => {
        const key = `${item.productId}:${item.variantId}`;
        setBusyKey(key);
        try {
            await API.delete(`/cart/items/${item.productId}/${item.variantId}`);
            await refreshCart();
            setCouponData(null);
        } finally {
            setBusyKey(null);
        }
    };

    const handleClearCart = async () => {
        setClearing(true);
        try {
            await API.delete("/cart");
            await refreshCart();
            setCouponData(null);
        } finally {
            setClearing(false);
        }
    };

    const handleValidateCoupon = async (e) => {
        e.preventDefault();
        if (!couponCode.trim()) return;
        setValidatingCoupon(true);
        setCouponError("");
        try {
            const res = await API.post("/coupons/validate", { code: couponCode.trim() });
            setCouponData(res.data?.data || null);
        } catch (err) {
            setCouponData(null);
            setCouponError(err.response?.data?.message || "Invalid or inapplicable coupon.");
        } finally {
            setValidatingCoupon(false);
        }
    };

    return (
        <div className="bg-surface text-on-surface min-h-[75vh]">
            <section className="border-b border-outline-variant/70 bg-surface-container-low">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
                    <span className="font-label text-[10px] font-semibold uppercase tracking-[0.22em] text-primary-text">
                        Aurelia Bag
                    </span>
                    <h1 className="font-display text-4xl sm:text-5xl font-semibold text-on-surface mt-1">
                        Shopping Bag
                    </h1>
                </div>
            </section>

            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-14">
                {!user ? (
                    <div className="max-w-lg mx-auto bg-surface-container-lowest border border-outline-variant rounded-xl p-10 text-center flex flex-col items-center gap-3">
                        <ShoppingBag className="w-8 h-8 text-primary-text" />
                        <h2 className="font-headline text-3xl font-semibold">Sign in to view your bag</h2>
                        <p className="text-xs sm:text-sm text-on-surface-variant">
                            Access your saved fragrances and proceed to express checkout across India.
                        </p>
                        <Link
                            to="/login"
                            className="mt-2 px-7 py-3 rounded-sm bg-primary text-on-primary hover:bg-primary-hover font-label text-xs font-semibold uppercase tracking-[0.14em]"
                        >
                            Sign In
                        </Link>
                    </div>
                ) : loading && items.length === 0 ? (
                    <p className="text-center py-16 font-headline text-2xl">Loading your bag...</p>
                ) : items.length === 0 ? (
                    <div className="max-w-lg mx-auto bg-surface-container-lowest border border-outline-variant rounded-xl p-10 text-center flex flex-col items-center gap-3">
                        <Sparkles className="w-8 h-8 text-primary-text" />
                        <h2 className="font-headline text-3xl font-semibold">Your bag is empty</h2>
                        <p className="text-xs sm:text-sm text-on-surface-variant">
                            Discover our small-batch Eau de Parfums and botanical extraits.
                        </p>
                        <Link
                            to="/shop"
                            className="mt-2 px-7 py-3 rounded-sm bg-charcoal text-on-charcoal hover:bg-primary hover:text-on-primary font-label text-xs font-semibold uppercase tracking-[0.14em] transition-colors"
                        >
                            Explore Collection
                        </Link>
                    </div>
                ) : (
                    <>
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
                        {/* Left: Items List */}
                        <div className="lg:col-span-8 flex flex-col gap-5">
                            {/* Free Shipping Progress */}
                            <div className="p-4 rounded-xl bg-surface-container-lowest border border-outline-variant">
                                <p className="text-xs text-on-surface mb-2 flex items-center gap-2">
                                    <Truck className="w-4 h-4 text-primary-text shrink-0" />
                                    {remainingForFree === 0 ? (
                                        <span>
                                            Unlocked: <strong>Complimentary Pan-India Shipping</strong>
                                        </span>
                                    ) : (
                                        <span>
                                            Add <strong>{formatPaise(remainingForFree)}</strong> more for{" "}
                                            <strong>Free Pan-India Shipping</strong>
                                        </span>
                                    )}
                                </p>
                                <div className="w-full h-1.5 bg-surface-container-high rounded-full overflow-hidden">
                                    <div
                                        className="h-full bg-champagne-gold rounded-full transition-all duration-300"
                                        style={{ width: `${progressPct}%` }}
                                    />
                                </div>
                            </div>

                            <div className="bg-surface-container-lowest border border-outline-variant rounded-xl divide-y divide-outline-variant/60">
                                {items.map((item) => {
                                    const key = `${item.productId}:${item.variantId}`;
                                    const isBusy = busyKey === key;
                                    return (
                                        <div key={key} className="p-5 flex gap-4 sm:gap-6 items-center">
                                            <Link
                                                to={`/product/${item.slug}`}
                                                className="w-20 h-24 sm:w-24 sm:h-28 rounded-sm overflow-hidden bg-charcoal shrink-0 border border-outline-variant/60"
                                            >
                                                <img
                                                    src={item.image || heroBannerImg}
                                                    alt={item.name}
                                                    onError={(e) => {
                                                        e.currentTarget.src = heroBannerImg;
                                                    }}
                                                    className="w-full h-full object-cover"
                                                />
                                            </Link>

                                            <div className="flex-1 min-w-0 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                                <div>
                                                    <Link
                                                        to={`/product/${item.slug}`}
                                                        className="font-headline text-2xl font-semibold text-on-surface hover:text-primary-text transition-colors"
                                                    >
                                                        {item.name}
                                                    </Link>
                                                    <p className="text-xs text-on-surface-variant mt-0.5">
                                                        Size: {item.size} • {formatPaise(item.unitPrice)} each
                                                    </p>
                                                </div>

                                                <div className="flex items-center justify-between sm:justify-end gap-5">
                                                    <div className="inline-flex items-center border border-outline-variant rounded-sm bg-surface">
                                                        <button
                                                            type="button"
                                                            disabled={isBusy}
                                                            onClick={() => handleQuantity(item, item.quantity - 1)}
                                                            aria-label="Decrease quantity"
                                                            className="px-2.5 py-1.5 text-on-surface-variant hover:text-on-surface disabled:opacity-40 cursor-pointer"
                                                        >
                                                            <Minus className="w-3.5 h-3.5" />
                                                        </button>
                                                        <span className="px-3 text-xs font-semibold tabular-nums">
                                                            {item.quantity}
                                                        </span>
                                                        <button
                                                            type="button"
                                                            disabled={isBusy || item.quantity >= item.stock}
                                                            onClick={() => handleQuantity(item, item.quantity + 1)}
                                                            aria-label="Increase quantity"
                                                            className="px-2.5 py-1.5 text-on-surface-variant hover:text-on-surface disabled:opacity-40 cursor-pointer"
                                                        >
                                                            <Plus className="w-3.5 h-3.5" />
                                                        </button>
                                                    </div>

                                                    <span className="text-base font-semibold text-on-surface tabular-nums min-w-[76px] text-right">
                                                        {formatPaise(item.lineTotal)}
                                                    </span>

                                                    <button
                                                        type="button"
                                                        disabled={isBusy}
                                                        onClick={() => handleRemove(item)}
                                                        aria-label={`Remove ${item.name}`}
                                                        className="p-1.5 text-outline hover:text-[#991B1B] transition-colors cursor-pointer"
                                                    >
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>

                            <div className="flex items-center justify-between">
                                <Link
                                    to="/shop"
                                    className="font-label text-xs font-semibold uppercase tracking-[0.14em] text-primary-text hover:text-on-surface"
                                >
                                    ← Continue Shopping
                                </Link>
                                <button
                                    type="button"
                                    disabled={clearing}
                                    onClick={handleClearCart}
                                    className="text-xs text-[#991B1B] hover:underline cursor-pointer"
                                >
                                    {clearing ? "Clearing..." : "Clear Bag"}
                                </button>
                            </div>
                        </div>

                        {/* Right: Summary & Coupon Preview */}
                        <aside className="lg:col-span-4 bg-surface-container-lowest border border-outline-variant rounded-xl p-6 flex flex-col gap-5 sticky top-28">
                            <h2 className="font-headline text-2xl font-semibold text-on-surface">
                                Order Summary
                            </h2>

                            <form onSubmit={handleValidateCoupon} className="flex gap-2">
                                <div className="relative flex-1">
                                    <Tag className="w-3.5 h-3.5 text-outline absolute left-3 top-1/2 -translate-y-1/2" />
                                    <input
                                        type="text"
                                        value={couponCode}
                                        onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                                        placeholder="Coupon code (e.g. WELCOME10)"
                                        className="w-full pl-8 pr-3 py-2.5 rounded-sm border border-outline-variant bg-surface text-xs uppercase focus:outline-none focus:border-champagne-gold"
                                    />
                                </div>
                                <button
                                    type="submit"
                                    disabled={validatingCoupon}
                                    className="px-4 py-2.5 rounded-sm bg-charcoal text-on-charcoal hover:bg-primary hover:text-on-primary font-label text-[11px] font-semibold uppercase tracking-wider cursor-pointer transition-colors"
                                >
                                    {validatingCoupon ? "..." : "Apply"}
                                </button>
                            </form>

                            {couponError && <p className="text-xs text-[#991B1B]">{couponError}</p>}
                            {couponData && (
                                <div className="px-3 py-2 rounded-sm bg-[#E6F4EE] text-[#0F3D33] text-xs flex items-center justify-between">
                                    <span>
                                        Applied <strong>{couponData.code}</strong>
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setCouponData(null);
                                            setCouponCode("");
                                        }}
                                        className="underline cursor-pointer"
                                    >
                                        Remove
                                    </button>
                                </div>
                            )}

                            <div className="flex flex-col gap-2.5 text-sm border-t border-outline-variant/60 pt-4 tabular-nums">
                                <div className="flex justify-between text-on-surface-variant">
                                    <span>Subtotal</span>
                                    <span>{formatPaise(subtotal)}</span>
                                </div>
                                {discount > 0 && (
                                    <div className="flex justify-between text-secondary font-medium">
                                        <span>Coupon Discount</span>
                                        <span>-{formatPaise(discount)}</span>
                                    </div>
                                )}
                                <div className="flex justify-between text-on-surface-variant">
                                    <span>Estimated Shipping</span>
                                    <span>{shippingCharge === 0 ? "Free" : formatPaise(shippingCharge)}</span>
                                </div>
                                <div className="flex justify-between font-semibold text-base text-on-surface pt-3 border-t border-outline-variant/60">
                                    <span>Estimated Total</span>
                                    <span className="font-headline text-2xl">{formatPaise(estimatedTotal)}</span>
                                </div>
                            </div>

                            <Link
                                to={couponData?.code ? `/checkout?coupon=${encodeURIComponent(couponData.code)}` : "/checkout"}
                                className="w-full py-3.5 px-5 rounded-sm bg-primary text-on-primary hover:bg-primary-hover font-label text-xs font-semibold uppercase tracking-[0.14em] flex items-center justify-center gap-2 transition-colors"
                            >
                                <span>Proceed to Checkout</span>
                                <ArrowRight className="w-4 h-4" />
                            </Link>

                            <div className="flex items-center justify-center gap-2 text-[11px] text-on-surface-variant">
                                <ShieldCheck className="w-3.5 h-3.5 text-primary-text" />
                                <span>Razorpay UPI / Cards &amp; Cash on Delivery</span>
                            </div>
                        </aside>
                    </div>
                    <CartSuggestions cartItems={items} variant="page" />
                </>
                )}
            </div>
        </div>
    );
}
