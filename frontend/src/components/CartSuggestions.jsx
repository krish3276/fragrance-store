import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Plus, Sparkles } from "lucide-react";
import API, { formatPaise } from "../api/api";
import { useCart } from "../context/CartContext";

/**
 * Displays live cross-sell product suggestions excluding items already in the cart.
 */
export default function CartSuggestions({ cartItems = [], variant = "drawer", onNavigate }) {
    const { refreshCart } = useCart();
    const [catalog, setCatalog] = useState([]);
    const [addingId, setAddingId] = useState(null);
    const [errorMsg, setErrorMsg] = useState("");

    useEffect(() => {
        let active = true;
        API.get("/products?limit=12")
            .then((res) => {
                if (!active) return;
                const products = res.data?.data?.products || [];
                setCatalog(Array.isArray(products) ? products : []);
            })
            .catch(() => {
                if (active) setCatalog([]);
            });
        return () => {
            active = false;
        };
    }, []);

    const suggestions = useMemo(() => {
        const inCartIds = new Set(
            cartItems.map((item) => String(item.productId || ""))
        );
        const maxCount = variant === "drawer" ? 3 : 4;

        const eligible = [];
        for (const product of catalog) {
            if (!product?._id || inCartIds.has(String(product._id))) continue;
            const firstInStock = Array.isArray(product.variants)
                ? product.variants.find((v) => Number(v.stock) > 0)
                : null;
            if (!firstInStock) continue;
            eligible.push({ product, variant: firstInStock });
            if (eligible.length >= maxCount) break;
        }
        return eligible;
    }, [catalog, cartItems, variant]);

    const handleQuickAdd = async (product, selectedVariant) => {
        setAddingId(product._id);
        setErrorMsg("");
        try {
            await API.post("/cart/items", {
                productId: product._id,
                variantId: selectedVariant._id,
                quantity: 1
            });
            await refreshCart();
        } catch (err) {
            setErrorMsg(err.response?.data?.message || "Could not add item to bag.");
        } finally {
            setAddingId(null);
        }
    };

    if (suggestions.length === 0) return null;

    if (variant === "page") {
        return (
            <section className="mt-14 pt-10 border-t border-outline-variant/70">
                <div className="flex items-center justify-between mb-6">
                    <div>
                        <span className="font-label text-[10px] font-semibold uppercase tracking-[0.22em] text-primary-text flex items-center gap-1.5">
                            <Sparkles className="w-3 h-3" /> Complete Your Collection
                        </span>
                        <h2 className="font-headline text-2xl sm:text-3xl font-semibold text-on-surface mt-1">
                            Pair With Another Signature Scent
                        </h2>
                    </div>
                    <Link
                        to="/shop"
                        className="font-label text-[11px] font-semibold uppercase tracking-[0.14em] text-primary-text hover:text-on-surface transition-colors"
                    >
                        View All →
                    </Link>
                </div>

                {errorMsg && (
                    <p className="text-xs text-[#991B1B] mb-4">{errorMsg}</p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                    {suggestions.map(({ product, variant: v }) => {
                        const isAdding = addingId === product._id;
                        return (
                            <div
                                key={product._id}
                                className="bg-surface-container-lowest border border-outline-variant rounded-xl p-4 flex flex-col justify-between gap-3 hover:border-champagne-gold/70 transition-colors"
                            >
                                <div className="flex gap-3.5 items-center">
                                    <Link
                                        to={`/product/${product.slug}`}
                                        onClick={onNavigate}
                                        className="w-16 h-20 rounded-sm overflow-hidden bg-charcoal shrink-0 border border-outline-variant/50"
                                    >
                                        {product.images?.[0] ? (
                                            <img
                                                src={product.images[0]}
                                                alt={product.name}
                                                className="w-full h-full object-cover"
                                            />
                                        ) : (
                                            <div className="w-full h-full flex items-center justify-center text-gold-on-dark text-[10px] font-display">
                                                AURELIA
                                            </div>
                                        )}
                                    </Link>
                                    <div className="min-w-0 flex-1">
                                        <Link
                                            to={`/product/${product.slug}`}
                                            onClick={onNavigate}
                                            className="font-headline text-lg font-semibold text-on-surface hover:text-primary-text transition-colors line-clamp-1"
                                        >
                                            {product.name}
                                        </Link>
                                        <p className="text-[11px] text-on-surface-variant uppercase tracking-wider mt-0.5">
                                            {v.size} {product.fragranceFamily ? `• ${product.fragranceFamily}` : ""}
                                        </p>
                                        <p className="text-sm font-semibold text-on-surface tabular-nums mt-1">
                                            {formatPaise(v.price)}
                                        </p>
                                    </div>
                                </div>

                                <button
                                    type="button"
                                    disabled={isAdding}
                                    onClick={() => handleQuickAdd(product, v)}
                                    className="w-full py-2 px-3 rounded-sm border border-charcoal/80 text-charcoal hover:bg-charcoal hover:text-on-charcoal disabled:opacity-50 font-label text-[11px] font-semibold uppercase tracking-[0.14em] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                >
                                    <Plus className="w-3.5 h-3.5" />
                                    <span>{isAdding ? "Adding..." : "Add to Bag"}</span>
                                </button>
                            </div>
                        );
                    })}
                </div>
            </section>
        );
    }

    return (
        <div className="mt-2 pt-4 border-t border-outline-variant/80">
            <div className="flex items-center justify-between mb-3">
                <span className="font-label text-[10px] font-semibold uppercase tracking-[0.18em] text-primary-text flex items-center gap-1.5">
                    <Sparkles className="w-3 h-3" /> Complete Your Collection
                </span>
            </div>

            {errorMsg && (
                <p className="text-[11px] text-[#991B1B] mb-2">{errorMsg}</p>
            )}

            <div className="flex flex-col gap-2.5">
                {suggestions.map(({ product, variant: v }) => {
                    const isAdding = addingId === product._id;
                    return (
                        <div
                            key={product._id}
                            className="flex items-center gap-3 p-2.5 rounded-sm bg-surface-container-low border border-outline-variant/60"
                        >
                            <Link
                                to={`/product/${product.slug}`}
                                onClick={onNavigate}
                                className="w-12 h-14 rounded-sm overflow-hidden bg-charcoal shrink-0 border border-outline-variant/40"
                            >
                                {product.images?.[0] ? (
                                    <img
                                        src={product.images[0]}
                                        alt={product.name}
                                        className="w-full h-full object-cover"
                                    />
                                ) : (
                                    <div className="w-full h-full flex items-center justify-center text-gold-on-dark text-[9px] font-display">
                                        AURELIA
                                    </div>
                                )}
                            </Link>

                            <div className="flex-1 min-w-0">
                                <Link
                                    to={`/product/${product.slug}`}
                                    onClick={onNavigate}
                                    className="font-headline text-base font-semibold text-on-surface hover:text-primary-text transition-colors line-clamp-1"
                                >
                                    {product.name}
                                </Link>
                                <p className="text-[11px] text-on-surface-variant tabular-nums">
                                    {v.size} • <span className="font-semibold text-on-surface">{formatPaise(v.price)}</span>
                                </p>
                            </div>

                            <button
                                type="button"
                                disabled={isAdding}
                                onClick={() => handleQuickAdd(product, v)}
                                className="shrink-0 px-3 py-1.5 rounded-sm border border-charcoal/80 text-charcoal hover:bg-charcoal hover:text-on-charcoal disabled:opacity-50 font-label text-[10px] font-semibold uppercase tracking-[0.12em] flex items-center gap-1 transition-colors cursor-pointer"
                            >
                                <Plus className="w-3 h-3" />
                                <span>{isAdding ? "..." : "Add"}</span>
                            </button>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
