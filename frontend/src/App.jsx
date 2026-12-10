import { BrowserRouter, Link, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { CartProvider } from "./context/CartContext";
import { WishlistProvider } from "./context/WishlistContext";
import Layout from "./components/Layout";
import AuthPage from "./pages/AuthPage";

function HomePlaceholder() {
    const { user, loading } = useAuth();

    if (loading) {
        return (
            <div className="py-28 flex items-center justify-center font-headline text-2xl text-on-surface">
                Loading Aurelia...
            </div>
        );
    }

    return (
        <Layout>
            <section className="max-w-5xl mx-auto px-6 py-20 text-center flex flex-col items-center gap-4">
                <span className="font-label text-[11px] font-semibold uppercase tracking-[0.24em] text-primary-text">
                    Maison de Parfum • India
                </span>
                <h1 className="font-headline text-4xl sm:text-5xl font-semibold text-on-surface">
                    {user ? `Welcome back, ${user.name}` : "Crafted for Lasting Presence"}
                </h1>
                <p className="max-w-lg text-sm text-on-surface-variant leading-relaxed">
                    Your classic Aurelia navbar is live above—complete with announcement bar,
                    category links, search bar, wishlist badge, account menu, and shopping bag.
                </p>
                {!user && (
                    <div className="flex gap-3 mt-3">
                        <Link
                            to="/login"
                            className="px-6 py-2.5 rounded-sm bg-primary text-on-primary font-label text-xs font-semibold uppercase tracking-[0.14em] hover:bg-primary-hover transition-colors"
                        >
                            Sign In
                        </Link>
                        <Link
                            to="/signup"
                            className="px-6 py-2.5 rounded-sm border border-charcoal text-on-surface font-label text-xs font-semibold uppercase tracking-[0.14em] hover:bg-charcoal hover:text-on-charcoal transition-colors"
                        >
                            Create Account
                        </Link>
                    </div>
                )}
            </section>
        </Layout>
    );
}

export default function App() {
    return (
        <BrowserRouter>
            <AuthProvider>
                <CartProvider>
                    <WishlistProvider>
                        <Routes>
                            <Route path="/" element={<HomePlaceholder />} />
                            <Route path="/login" element={<AuthPage initialMode="login" />} />
                            <Route path="/signup" element={<AuthPage initialMode="register" />} />
                            <Route path="/shop" element={<HomePlaceholder />} />
                            <Route path="/collections" element={<HomePlaceholder />} />
                            <Route path="/wishlist" element={<HomePlaceholder />} />
                            <Route path="/cart" element={<HomePlaceholder />} />
                            <Route path="/orders" element={<HomePlaceholder />} />
                            <Route path="/account" element={<HomePlaceholder />} />
                            <Route path="/admin" element={<HomePlaceholder />} />
                            <Route path="*" element={<Navigate to="/" replace />} />
                        </Routes>
                    </WishlistProvider>
                </CartProvider>
            </AuthProvider>
        </BrowserRouter>
    );
}
