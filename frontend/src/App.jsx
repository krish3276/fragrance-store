import { Suspense, lazy, useEffect, useLayoutEffect } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation, useParams } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import { CartProvider } from "./context/CartContext";
import { WishlistProvider } from "./context/WishlistContext";
import Layout from "./components/Layout";
import ErrorBoundary from "./components/ErrorBoundary";
import HomePage from "./pages/HomePage";
import ShopPage from "./pages/ShopPage";
import ProductDetailPage from "./pages/ProductDetailPage";
import AuthPage from "./pages/AuthPage";
import { ADMIN_NAV_ITEMS } from "./components/admin/adminNavConfig";

const WishlistPage = lazy(() => import("./pages/WishlistPage"));
const AtelierPage = lazy(() => import("./pages/AtelierPage"));
const ScentExchangePage = lazy(() => import("./pages/ScentExchangePage"));
const ContactPage = lazy(() => import("./pages/ContactPage"));
const NewsletterUnsubscribePage = lazy(() => import("./pages/NewsletterUnsubscribePage"));
const CartPage = lazy(() => import("./pages/CartPage"));
const CheckoutPage = lazy(() => import("./pages/CheckoutPage"));
const OrdersPage = lazy(() => import("./pages/OrdersPage"));
const OrderDetailPage = lazy(() => import("./pages/OrderDetailPage"));
const AccountPage = lazy(() => import("./pages/AccountPage"));
const ForgotPasswordPage = lazy(() => import("./pages/ForgotPasswordPage"));
const ResetPasswordPage = lazy(() => import("./pages/ResetPasswordPage"));
const NotFoundPage = lazy(() => import("./pages/NotFoundPage"));

const AdminRoute = lazy(() => import("./components/admin/AdminRoute"));
const AdminLayout = lazy(() => import("./components/admin/AdminLayout"));
const AdminLoginPage = lazy(() => import("./pages/admin/AdminLoginPage"));
const AdminDashboardPage = lazy(() => import("./pages/admin/AdminDashboardPage"));
const AdminAnalyticsPage = lazy(() => import("./pages/admin/AdminAnalyticsPage"));
const AdminProductsPage = lazy(() => import("./pages/admin/AdminProductsPage"));
const AdminInventoryPage = lazy(() => import("./pages/admin/AdminInventoryPage"));
const AdminProductCreatePage = lazy(() => import("./pages/admin/AdminProductCreatePage"));
const AdminProductEditPage = lazy(() => import("./pages/admin/AdminProductEditPage"));
const AdminOrdersPage = lazy(() => import("./pages/admin/AdminOrdersPage"));
const AdminOrderDetailPage = lazy(() => import("./pages/admin/AdminOrderDetailPage"));
const AdminCategoriesPage = lazy(() => import("./pages/admin/AdminCategoriesPage"));
const AdminCategoryFormPage = lazy(() => import("./pages/admin/AdminCategoryFormPage"));
const AdminCollectionsPage = lazy(() => import("./pages/admin/AdminCollectionsPage"));
const AdminCollectionFormPage = lazy(() => import("./pages/admin/AdminCollectionFormPage"));
const AdminCouponsPage = lazy(() => import("./pages/admin/AdminCouponsPage"));
const AdminCouponFormPage = lazy(() => import("./pages/admin/AdminCouponFormPage"));
const AdminSettingsPage = lazy(() => import("./pages/admin/AdminSettingsPage"));
const AdminContentPage = lazy(() => import("./pages/admin/AdminContentPage"));
const AdminCustomersPage = lazy(() => import("./pages/admin/AdminCustomersPage"));
const AdminCustomerDetailPage = lazy(() => import("./pages/admin/AdminCustomerDetailPage"));
const AdminReviewsPage = lazy(() => import("./pages/admin/AdminReviewsPage"));

function RouteFallback() {
    return (
        <div className="min-h-[60vh] bg-surface flex items-center justify-center px-4">
            <div className="flex flex-col items-center gap-3">
                <div className="w-7 h-7 rounded-full border-2 border-champagne-gold/30 border-t-champagne-gold animate-spin" />
                <span className="font-label text-[10px] uppercase tracking-[0.2em] text-on-surface-variant">
                    Aurelia
                </span>
            </div>
        </div>
    );
}

function StorefrontRoute({ children }) {
    return <Layout>{children}</Layout>;
}

function CollectionRedirect() {
    const { slug } = useParams();
    const mappedSlug = slug === "royal" ? "royal-collection" : slug;
    return <Navigate to={`/shop?collection=${encodeURIComponent(mappedSlug || "")}`} replace />;
}

function ScrollToTop() {
    const { pathname, hash } = useLocation();

    useEffect(() => {
        if ("scrollRestoration" in window.history) {
            window.history.scrollRestoration = "manual";
        }
    }, []);

    useLayoutEffect(() => {
        if (hash) {
            const el = document.getElementById(hash.slice(1));
            if (el) {
                el.scrollIntoView();
                return;
            }
        }
        const reset = () => {
            document.documentElement.scrollTop = 0;
            document.body.scrollTop = 0;
            window.scrollTo({ top: 0, left: 0, behavior: "instant" });
        };
        reset();
        const rafId = window.requestAnimationFrame(reset);
        return () => window.cancelAnimationFrame(rafId);
    }, [pathname, hash]);

    return null;
}

export default function App() {
    return (
        <BrowserRouter>
            <ScrollToTop />
            <AuthProvider>
                <CartProvider>
                    <WishlistProvider>
                        <ErrorBoundary>
                            <Suspense fallback={<RouteFallback />}>
                                <Routes>
                            <Route
                                path="/"
                                element={
                                    <StorefrontRoute>
                                        <HomePage />
                                    </StorefrontRoute>
                                }
                            />
                            <Route
                                path="/shop"
                                element={
                                    <StorefrontRoute>
                                        <ShopPage />
                                    </StorefrontRoute>
                                }
                            />
                            <Route
                                path="/collections"
                                element={
                                    <StorefrontRoute>
                                        <ShopPage />
                                    </StorefrontRoute>
                                }
                            />
                            <Route path="/collections/:slug" element={<CollectionRedirect />} />
                            <Route
                                path="/product/:slug"
                                element={
                                    <StorefrontRoute>
                                        <ProductDetailPage />
                                    </StorefrontRoute>
                                }
                            />
                            <Route
                                path="/wishlist"
                                element={
                                    <StorefrontRoute>
                                        <WishlistPage />
                                    </StorefrontRoute>
                                }
                            />
                            <Route
                                path="/atelier"
                                element={
                                    <StorefrontRoute>
                                        <AtelierPage />
                                    </StorefrontRoute>
                                }
                            />
                            <Route
                                path="/scent-exchange"
                                element={
                                    <StorefrontRoute>
                                        <ScentExchangePage />
                                    </StorefrontRoute>
                                }
                            />
                            <Route
                                path="/contact"
                                element={
                                    <StorefrontRoute>
                                        <ContactPage />
                                    </StorefrontRoute>
                                }
                            />
                            <Route
                                path="/newsletter/unsubscribe"
                                element={
                                    <StorefrontRoute>
                                        <NewsletterUnsubscribePage />
                                    </StorefrontRoute>
                                }
                            />
                            <Route
                                path="/cart"
                                element={
                                    <StorefrontRoute>
                                        <CartPage />
                                    </StorefrontRoute>
                                }
                            />
                            <Route
                                path="/checkout"
                                element={
                                    <StorefrontRoute>
                                        <CheckoutPage />
                                    </StorefrontRoute>
                                }
                            />
                            <Route
                                path="/orders"
                                element={
                                    <StorefrontRoute>
                                        <OrdersPage />
                                    </StorefrontRoute>
                                }
                            />
                            <Route
                                path="/orders/:orderId"
                                element={
                                    <StorefrontRoute>
                                        <OrderDetailPage />
                                    </StorefrontRoute>
                                }
                            />
                            <Route
                                path="/account"
                                element={
                                    <StorefrontRoute>
                                        <AccountPage />
                                    </StorefrontRoute>
                                }
                            />
                            <Route path="/login" element={<AuthPage initialMode="login" />} />
                            <Route path="/signup" element={<AuthPage initialMode="register" />} />
                            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                            <Route path="/reset-password/:token" element={<ResetPasswordPage />} />
                            <Route path="/admin/login" element={<AdminLoginPage />} />
                            <Route
                                path="/admin"
                                element={
                                    <AdminRoute>
                                        <Navigate to="/admin/dashboard" replace />
                                    </AdminRoute>
                                }
                            />
                            <Route
                                path="/admin/products/new"
                                element={
                                    <AdminRoute>
                                        <AdminLayout>
                                            <AdminProductCreatePage />
                                        </AdminLayout>
                                    </AdminRoute>
                                }
                            />
                            <Route
                                path="/admin/products/:productId/edit"
                                element={
                                    <AdminRoute>
                                        <AdminLayout>
                                            <AdminProductEditPage />
                                        </AdminLayout>
                                    </AdminRoute>
                                }
                            />
                            <Route
                                path="/admin/orders/:orderId"
                                element={
                                    <AdminRoute>
                                        <AdminLayout>
                                            <AdminOrderDetailPage />
                                        </AdminLayout>
                                    </AdminRoute>
                                }
                            />
                            <Route
                                path="/admin/categories/new"
                                element={
                                    <AdminRoute>
                                        <AdminLayout>
                                            <AdminCategoryFormPage />
                                        </AdminLayout>
                                    </AdminRoute>
                                }
                            />
                            <Route
                                path="/admin/categories/:categoryId/edit"
                                element={
                                    <AdminRoute>
                                        <AdminLayout>
                                            <AdminCategoryFormPage />
                                        </AdminLayout>
                                    </AdminRoute>
                                }
                            />
                            <Route
                                path="/admin/collections/new"
                                element={
                                    <AdminRoute>
                                        <AdminLayout>
                                            <AdminCollectionFormPage />
                                        </AdminLayout>
                                    </AdminRoute>
                                }
                            />
                            <Route
                                path="/admin/collections/:collectionId/edit"
                                element={
                                    <AdminRoute>
                                        <AdminLayout>
                                            <AdminCollectionFormPage />
                                        </AdminLayout>
                                    </AdminRoute>
                                }
                            />
                            <Route
                                path="/admin/customers/:customerId"
                                element={
                                    <AdminRoute>
                                        <AdminLayout>
                                            <AdminCustomerDetailPage />
                                        </AdminLayout>
                                    </AdminRoute>
                                }
                            />
                            <Route
                                path="/admin/coupons/new"
                                element={
                                    <AdminRoute>
                                        <AdminLayout>
                                            <AdminCouponFormPage />
                                        </AdminLayout>
                                    </AdminRoute>
                                }
                            />
                            <Route
                                path="/admin/coupons/:couponId/edit"
                                element={
                                    <AdminRoute>
                                        <AdminLayout>
                                            <AdminCouponFormPage />
                                        </AdminLayout>
                                    </AdminRoute>
                                }
                            />
                            {ADMIN_NAV_ITEMS.map((item) => (
                                <Route
                                    key={item.path}
                                    path={item.path}
                                    element={
                                        <AdminRoute>
                                            <AdminLayout>
                                                {item.path === "/admin/dashboard" ? (
                                                    <AdminDashboardPage />
                                                ) : item.path === "/admin/analytics" ? (
                                                    <AdminAnalyticsPage />
                                                ) : item.path === "/admin/products" ? (
                                                    <AdminProductsPage />
                                                ) : item.path === "/admin/inventory" ? (
                                                    <AdminInventoryPage />
                                                ) : item.path === "/admin/orders" ? (
                                                    <AdminOrdersPage />
                                                ) : item.path === "/admin/customers" ? (
                                                    <AdminCustomersPage />
                                                ) : item.path === "/admin/categories" ? (
                                                    <AdminCategoriesPage />
                                                ) : item.path === "/admin/collections" ? (
                                                    <AdminCollectionsPage />
                                                ) : item.path === "/admin/coupons" ? (
                                                    <AdminCouponsPage />
                                                ) : item.path === "/admin/reviews" ? (
                                                    <AdminReviewsPage />
                                                ) : item.path === "/admin/settings" ? (
                                                    <AdminSettingsPage />
                                                ) : item.path === "/admin/content" ? (
                                                    <AdminContentPage />
                                                ) : (
                                                    <Navigate to="/admin/dashboard" replace />
                                                )}
                                            </AdminLayout>
                                        </AdminRoute>
                                    }
                                />
                            ))}
                            <Route
                                path="/admin/*"
                                element={
                                    <AdminRoute>
                                        <Navigate to="/admin/dashboard" replace />
                                    </AdminRoute>
                                }
                            />
                            <Route
                                path="*"
                                element={
                                    <StorefrontRoute>
                                        <NotFoundPage />
                                    </StorefrontRoute>
                                }
                            />
                            </Routes>
                            </Suspense>
                        </ErrorBoundary>
                    </WishlistProvider>
                </CartProvider>
            </AuthProvider>
        </BrowserRouter>
    );
}
