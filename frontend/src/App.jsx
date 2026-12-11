import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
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
import ContactPage from "./pages/ContactPage";
import NewsletterUnsubscribePage from "./pages/NewsletterUnsubscribePage";
import CartPage from "./pages/CartPage";
import CheckoutPage from "./pages/CheckoutPage";
import OrdersPage from "./pages/OrdersPage";
import AccountPage from "./pages/AccountPage";
import ForgotPasswordPage from "./pages/ForgotPasswordPage";
import ResetPasswordPage from "./pages/ResetPasswordPage";

function StorefrontRoute({ children }) {
    return <Layout>{children}</Layout>;
}

export default function App() {
    return (
        <BrowserRouter>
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
