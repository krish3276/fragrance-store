import { useEffect, useLayoutEffect } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation, useParams } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import { CartProvider } from "./context/CartContext";
import { WishlistProvider } from "./context/WishlistContext";
import Layout from "./components/Layout";
import AuthPage from "./pages/AuthPage";
import HomePage from "./pages/HomePage";
import ShopPage from "./pages/ShopPage";
import ProductDetailPage from "./pages/ProductDetailPage";
import WishlistPage from "./pages/WishlistPage";
import AtelierPage from "./pages/AtelierPage";
import ScentExchangePage from "./pages/ScentExchangePage";
import ContactPage from "./pages/ContactPage";
import NewsletterUnsubscribePage from "./pages/NewsletterUnsubscribePage";
import CartPage from "./pages/CartPage";
import CheckoutPage from "./pages/CheckoutPage";
import OrdersPage from "./pages/OrdersPage";
import OrderDetailPage from "./pages/OrderDetailPage";
import AccountPage from "./pages/AccountPage";
import ForgotPasswordPage from "./pages/ForgotPasswordPage";
import ResetPasswordPage from "./pages/ResetPasswordPage";
import AdminRoute from "./components/admin/AdminRoute";
import AdminLayout from "./components/admin/AdminLayout";
import { ADMIN_NAV_ITEMS } from "./components/admin/adminNavConfig";
import AdminLoginPage from "./pages/admin/AdminLoginPage";
import AdminDashboardPage from "./pages/admin/AdminDashboardPage";
import AdminAnalyticsPage from "./pages/admin/AdminAnalyticsPage";
import AdminProductsPage from "./pages/admin/AdminProductsPage";
import AdminProductCreatePage from "./pages/admin/AdminProductCreatePage";
import AdminProductEditPage from "./pages/admin/AdminProductEditPage";
import AdminOrdersPage from "./pages/admin/AdminOrdersPage";
import AdminOrderDetailPage from "./pages/admin/AdminOrderDetailPage";
import AdminCategoriesPage from "./pages/admin/AdminCategoriesPage";
import AdminCategoryFormPage from "./pages/admin/AdminCategoryFormPage";
import AdminCollectionsPage from "./pages/admin/AdminCollectionsPage";
import AdminCollectionFormPage from "./pages/admin/AdminCollectionFormPage";
import AdminCouponsPage from "./pages/admin/AdminCouponsPage";
import AdminCouponFormPage from "./pages/admin/AdminCouponFormPage";
import AdminSettingsPage from "./pages/admin/AdminSettingsPage";
import AdminContentPage from "./pages/admin/AdminContentPage";
import AdminCustomersPage from "./pages/admin/AdminCustomersPage";
import AdminCustomerDetailPage from "./pages/admin/AdminCustomerDetailPage";
import AdminReviewsPage from "./pages/admin/AdminReviewsPage";
import AdminSectionPlaceholder from "./pages/admin/AdminSectionPlaceholder";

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
                                                    <AdminSectionPlaceholder
                                                        title={item.label}
                                                        subtitle={item.subtitle}
                                                    />
                                                )}
                                            </AdminLayout>
                                        </AdminRoute>
                                    }
                                />
                            ))}
                            <Route
                                path="*"
                                element={
                                    <StorefrontRoute>
                                        <HomePage />
                                    </StorefrontRoute>
                                }
                            />
                        </Routes>
                    </WishlistProvider>
                </CartProvider>
            </AuthProvider>
        </BrowserRouter>
    );
}
