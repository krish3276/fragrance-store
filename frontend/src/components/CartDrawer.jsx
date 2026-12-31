import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Minus, Plus, ShieldCheck, ShoppingBag, Sparkles, Trash2, Truck, X } from "lucide-react";
import API, { formatPaise } from "../api/api";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import CartSuggestions from "./CartSuggestions";

const DEFAULT_FREE_SHIPPING_THRESHOLD = 99900; // ₹999 in paise fallback

export default function CartDrawer({ open, onClose }) {
    const { user } = useAuth();
    const { items, subtotal, refreshCart } = useCart();
    const [busyKey, setBusyKey] = useState(null);
    const [freeShippingThreshold, setFreeShippingThreshold] = useState(DEFAULT_FREE_SHIPPING_THRESHOLD);

    useEffect(() => {
        if (!open) return;
        let active = true;
        API.get("/settings")
            .then((res) => {
                if (!active) return;
                const threshold = res.data?.data?.settings?.freeShippingThreshold;
                if (typeof threshold === "number" && threshold >= 0) {
                    setFreeShippingThreshold(threshold);
                }
            })
            .catch(() => {});
        return () => {
            active = false;
        };
    }, [open]);

    const remainingForFreeShipping = Math.max(0, freeShippingThreshold - subtotal);
    const progressPercent =
        freeShippingThreshold > 0
            ? Math.min(100, Math.round((subtotal / freeShippingThreshold) * 100))
            : 100;

    const handleQuantity = async (item, nextQty) => {
        const key = `${item.productId}:${item.variantId}`;
        setBusyKey(key);
        try {
            if (nextQty <= 0) {
                await API.delete(`/cart/items/${item.productId}/${item.variantId}`);
            } else {
                await API.patch(`/cart/items/${item.productId}/${item.variantId}`, {
                    quantity: nextQty
                });
            }
            await refreshCart();
        } catch {
            // Handled silently or via toast later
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
        } finally {
            setBusyKey(null);
        }
    };

    return (
        <AnimatePresence>
            {open && (
                <div className="fixed inset-0 z-50 flex justify-end">
                    {/* Backdrop */}
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.25 }}
                        onClick={onClose}
                        className="fixed inset-0 bg-charcoal/60 backdrop-blur-xs"
                    />

                    {/* Slide-over Panel */}
                    <motion.aside
                        initial={{ x: "100%" }}
                        animate={{ x: 0 }}
                        exit={{ x: "100%" }}
                        transition={{ type: "spring", stiffness: 320, damping: 34 }}
                        aria-label="Your Fragrance Bag"
                        className="relative z-10 w-full max-w-md bg-surface text-on-surface h-full flex flex-col justify-between border-l border-outline-variant shadow-2xl"
                    >
                        {/* Header */}
                        <div>
                            <div className="flex items-center justify-between px-6 py-5 border-b border-outline-variant bg-surface-container-lowest">
                                <div className="flex items-center gap-2.5">
                                    <ShoppingBag className="w-4 h-4 text-primary-text" />
                                    <h2 className="font-headline text-2xl font-semibold text-on-surface">
                                        Your Fragrance Bag
                                    </h2>
                                </div>
                                <button
                                    type="button"
                                    onClick={onClose}
                                    aria-label="Close bag"
                                    className="w-9 h-9 rounded-full hover:bg-surface-container flex items-center justify-center text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>

                            {/* Free Shipping Progress */}
                            <div className="px-6 py-3.5 bg-surface-container-low border-b border-outline-variant/70">
                                <p className="text-xs text-on-surface mb-2 flex items-center gap-1.5">
                                    <Sparkles className="w-3.5 h-3.5 text-primary-text shrink-0" />
                                    {remainingForFreeShipping === 0 ? (
                                        <span>
                                            Unlocked: <strong>Complimentary Pan-India Shipping</strong>
                                        </span>
                                    ) : (
                                        <span>
                                            Add <strong>{formatPaise(remainingForFreeShipping)}</strong> more for{" "}
                                            <strong>Free Pan-India Shipping</strong>
                                        </span>
                                    )}
                                </p>
                                <div className="w-full h-1.5 bg-surface-container-high rounded-full overflow-hidden">
                                    <motion.div
                                        initial={{ width: 0 }}
                                        animate={{ width: `${progressPercent}%` }}
                                        transition={{ duration: 0.5, ease: "easeOut" }}
                                        className="h-full bg-champagne-gold rounded-full"
                                    />
                                </div>
                            </div>
                        </div>

                        {/* Body */}
                        <div className="flex-1 overflow-y-auto px-6 py-5 flex flex-col gap-4">
                            {!user ? (
                                <div className="my-auto text-center py-10 flex flex-col items-center gap-3">
                                    <ShoppingBag className="w-9 h-9 text-outline/60" />
                                    <p className="font-headline text-2xl text-on-surface">
                                        Sign in to view your bag
                                    </p>
                                    <p className="text-xs text-on-surface-variant max-w-xs">
                                        Save your signature scents across devices and enjoy express checkout across India.
                                    </p>
                                    <Link
                                        to="/login"
                                        onClick={onClose}
                                        className="mt-2 px-6 py-2.5 rounded-sm bg-primary text-on-primary font-label text-xs font-semibold uppercase tracking-[0.14em] hover:bg-primary-hover transition-colors"
                                    >
                                        Sign In
                                    </Link>
                                </div>
                            ) : items.length === 0 ? (
                                <div className="my-auto text-center py-10 flex flex-col items-center gap-3">
                                    <ShoppingBag className="w-9 h-9 text-outline/60" />
                                    <p className="font-headline text-2xl text-on-surface">
                                        Your bag is empty
                                    </p>
                                    <p className="text-xs text-on-surface-variant max-w-xs">
                                        Explore our collection of small-batch Eau de Parfums crafted for 8+ hour sillage.
                                    </p>
                                    <Link
                                        to="/shop"
                                        onClick={onClose}
                                        className="mt-2 px-6 py-2.5 rounded-sm bg-charcoal text-on-charcoal font-label text-xs font-semibold uppercase tracking-[0.14em] hover:bg-primary hover:text-on-primary transition-colors"
                                    >
                                        Explore Fragrances
                                    </Link>
                                </div>
                            ) : (
                                items.map((item) => {
                                    const key = `${item.productId}:${item.variantId}`;
                                    const isBusy = busyKey === key;
                                    return (
                                        <motion.div
                                            layout
                                            key={key}
                                            className="flex gap-3.5 pb-4 border-b border-outline-variant/60"
                                        >
                                            <Link
                                                to={`/product/${item.slug}`}
                                                onClick={onClose}
                                                className="w-18 h-22 rounded-sm overflow-hidden bg-charcoal shrink-0 border border-outline-variant/50"
                                            >
                                                {item.image ? (
                                                    <img
                                                        src={item.image}
                                                        alt={item.name}
                                                        className="w-full h-full object-cover"
                                                    />
                                                ) : (
                                                    <div className="w-full h-full flex items-center justify-center text-gold-on-dark text-xs font-display">
                                                        AURELIA
                                                    </div>
                                                )}
                                            </Link>

                                            <div className="flex-1 min-w-0 flex flex-col justify-between">
                                                <div className="flex items-start justify-between gap-2">
                                                    <div>
                                                        <Link
                                                            to={`/product/${item.slug}`}
                                                            onClick={onClose}
                                                            className="font-headline text-lg font-semibold text-on-surface hover:text-primary-text transition-colors line-clamp-1"
                                                        >
                                                            {item.name}
                                                        </Link>
                                                        <p className="text-[11px] text-on-surface-variant uppercase tracking-wider">
                                                            {item.size}
                                                        </p>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        disabled={isBusy}
                                                        onClick={() => handleRemove(item)}
                                                        aria-label={`Remove ${item.name}`}
                                                        className="text-outline hover:text-[#991B1B] p-1 transition-colors cursor-pointer"
                                                    >
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                    </button>
                                                </div>

                                                <div className="flex items-center justify-between pt-2">
                                                    <div className="inline-flex items-center border border-outline-variant rounded-sm bg-surface-container-lowest">
                                                        <button
                                                            type="button"
                                                            disabled={isBusy}
                                                            onClick={() => handleQuantity(item, item.quantity - 1)}
                                                            aria-label="Decrease quantity"
                                                            className="px-2 py-1 text-on-surface-variant hover:text-on-surface disabled:opacity-40 cursor-pointer"
                                                        >
                                                            <Minus className="w-3 h-3" />
                                                        </button>
                                                        <span className="px-2.5 text-xs font-semibold tabular-nums">
                                                            {item.quantity}
                                                        </span>
                                                        <button
                                                            type="button"
                                                            disabled={isBusy || item.quantity >= item.stock}
                                                            onClick={() => handleQuantity(item, item.quantity + 1)}
                                                            aria-label="Increase quantity"
                                                            className="px-2 py-1 text-on-surface-variant hover:text-on-surface disabled:opacity-40 cursor-pointer"
                                                        >
                                                            <Plus className="w-3 h-3" />
                                                        </button>
                                                    </div>

                                                    <span className="text-sm font-semibold text-on-surface tabular-nums">
                                                        {formatPaise(item.lineTotal)}
                                                    </span>
                                                </div>
                                            </div>
                                        </motion.div>
                                    );
                                })
                            )}
                            {user && items.length > 0 && (
                                <CartSuggestions
                                    cartItems={items}
                                    variant="drawer"
                                    onNavigate={onClose}
                                />
                            )}
                        </div>

                        {/* Footer */}
                        {user && items.length > 0 && (
                            <div className="p-6 border-t border-outline-variant bg-surface-container-lowest flex flex-col gap-4">
                                <div className="flex items-center justify-between text-[11px] text-on-surface-variant">
                                    <span className="inline-flex items-center gap-1">
                                        <Truck className="w-3.5 h-3.5 text-primary-text" /> Pan-India Delivery
                                    </span>
                                    <span className="inline-flex items-center gap-1">
                                        <ShieldCheck className="w-3.5 h-3.5 text-primary-text" /> COD &amp; UPI
                                    </span>
                                </div>

                                <div className="flex items-center justify-between">
                                    <span className="text-sm font-medium text-on-surface-variant">Subtotal</span>
                                    <span className="font-headline text-2xl font-semibold text-on-surface tabular-nums">
                                        {formatPaise(subtotal)}
                                    </span>
                                </div>

                                <Link
                                    to="/checkout"
                                    onClick={onClose}
                                    className="w-full py-3.5 px-5 rounded-sm bg-primary text-on-primary hover:bg-primary-hover font-label text-xs font-semibold uppercase tracking-[0.14em] flex items-center justify-center gap-2 transition-colors"
                                >
                                    <span>Proceed to Checkout</span>
                                    <ArrowRight className="w-4 h-4" />
                                </Link>
                            </div>
                        )}
                    </motion.aside>
                </div>
            )}
        </AnimatePresence>
    );
}
