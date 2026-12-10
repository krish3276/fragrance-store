import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Heart, ShoppingBag, Sparkles, Trash2 } from "lucide-react";
import API, { formatPaise } from "../api/api";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import { useWishlist } from "../context/WishlistContext";
import heroBannerImg from "../assets/hero-banner.jpg";
import PriceDisplay from "../components/PriceDisplay";

export default function WishlistPage() {
    const navigate = useNavigate();
    const { user } = useAuth();
    const { refreshCart, openDrawer } = useCart();
    const { products, refreshWishlist } = useWishlist();
    const [busyId, setBusyId] = useState(null);

    const handleRemove = async (productId) => {
        setBusyId(productId);
        try {
            await API.delete(`/wishlist/${productId}`);
            await refreshWishlist();
        } finally {
            setBusyId(null);
        }
    };

    const handleMoveToBag = async (product) => {
        const variant = product.variants?.[0];
        if (!variant || variant.stock < 1) return;

        setBusyId(product._id);
        try {
            await API.post("/cart/items", {
                productId: product._id,
                variantId: variant._id,
                quantity: 1
            });
            await refreshCart();
            openDrawer();
        } catch {
            navigate(`/product/${product.slug}`);
        } finally {
            setBusyId(null);
        }
    };

    return (
        <div className="bg-surface text-on-surface min-h-[75vh]">
            <section className="border-b border-outline-variant/70 bg-surface-container-low">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
                    <span className="font-label text-[10px] font-semibold uppercase tracking-[0.22em] text-primary-text">
                        Saved Wardrobe
                    </span>
                    <h1 className="font-display text-4xl sm:text-5xl font-semibold text-on-surface mt-1">
                        Your Wishlist
                    </h1>
                    <p className="text-xs sm:text-sm text-on-surface-variant mt-2">
                        Curate the scents you love and revisit them anytime.
                    </p>
                </div>
            </section>

            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
                {!user ? (
                    <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-12 text-center flex flex-col items-center gap-3 max-w-lg mx-auto">
                        <Heart className="w-8 h-8 text-primary-text" />
                        <h2 className="font-headline text-3xl font-semibold">Sign in to view your wishlist</h2>
                        <p className="text-xs sm:text-sm text-on-surface-variant">
                            Keep your favorite Aurelia bottles saved across every device.
                        </p>
                        <Link
                            to="/login"
                            className="mt-2 px-7 py-3 rounded-sm bg-primary text-on-primary hover:bg-primary-hover font-label text-xs font-semibold uppercase tracking-[0.14em]"
                        >
                            Sign In
                        </Link>
                    </div>
                ) : products.length === 0 ? (
                    <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-12 text-center flex flex-col items-center gap-3 max-w-lg mx-auto">
                        <Sparkles className="w-8 h-8 text-primary-text" />
                        <h2 className="font-headline text-3xl font-semibold">Your wishlist is empty</h2>
                        <p className="text-xs sm:text-sm text-on-surface-variant">
                            Tap the heart icon on any fragrance to save it to your personal wardrobe.
                        </p>
                        <Link
                            to="/shop"
                            className="mt-2 px-7 py-3 rounded-sm bg-charcoal text-on-charcoal hover:bg-primary hover:text-on-primary font-label text-xs font-semibold uppercase tracking-[0.14em] transition-colors"
                        >
                            Explore Fragrances
                        </Link>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                        {products.map((product, idx) => {
                            const variant = product.variants?.[0];
                            const isBusy = busyId === product._id;
                            return (
                                <motion.article
                                    key={product._id}
                                    initial={{ opacity: 0, y: 16 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    transition={{ duration: 0.4, delay: idx * 0.05 }}
                                    className="group bg-surface-container-lowest border border-outline-variant hover:border-champagne-gold rounded-xl overflow-hidden flex flex-col justify-between transition-colors"
                                >
                                    <div className="relative aspect-[3/4] bg-charcoal overflow-hidden">
                                        <Link to={`/product/${product.slug}`} className="block w-full h-full">
                                            <img
                                                src={product.images?.[0] || heroBannerImg}
                                                alt={product.name}
                                                onError={(e) => {
                                                    e.currentTarget.src = heroBannerImg;
                                                }}
                                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                                            />
                                        </Link>
                                        <button
                                            type="button"
                                            disabled={isBusy}
                                            onClick={() => handleRemove(product._id)}
                                            aria-label="Remove from wishlist"
                                            className="absolute top-3 right-3 w-9 h-9 rounded-full bg-charcoal/75 text-on-charcoal hover:text-[#FCA5A5] flex items-center justify-center transition-colors cursor-pointer"
                                        >
                                            <Trash2 className="w-4 h-4" />
                                        </button>
                                    </div>

                                    <div className="p-5 flex flex-col gap-3">
                                        <div>
                                            <span className="font-label text-[10px] uppercase tracking-[0.16em] text-primary-text">
                                                {product.fragranceFamily} • {product.gender}
                                            </span>
                                            <Link to={`/product/${product.slug}`}>
                                                <h2 className="font-headline text-2xl font-semibold text-on-surface mt-0.5 hover:text-primary-text transition-colors">
                                                    {product.name}
                                                </h2>
                                            </Link>
                                            {variant && (
                                                <div className="mt-1.5 flex items-center justify-between gap-2">
                                                    <PriceDisplay
                                                        price={variant.price}
                                                        compareAtPrice={product.compareAtPrice}
                                                        size="md"
                                                    />
                                                    <span className="text-[11px] text-on-surface-variant">{variant.size}</span>
                                                </div>
                                            )}
                                        </div>

                                        <button
                                            type="button"
                                            disabled={!variant || variant.stock < 1 || isBusy}
                                            onClick={() => handleMoveToBag(product)}
                                            className="w-full py-2.5 px-4 rounded-sm bg-charcoal text-on-charcoal hover:bg-primary hover:text-on-primary disabled:opacity-45 font-label text-xs font-semibold uppercase tracking-[0.14em] flex items-center justify-center gap-2 transition-colors cursor-pointer"
                                        >
                                            <ShoppingBag className="w-3.5 h-3.5" />
                                            <span>
                                                {!variant || variant.stock < 1 ? "Out of Stock" : "Move to Bag"}
                                            </span>
                                        </button>
                                    </div>
                                </motion.article>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );
}
