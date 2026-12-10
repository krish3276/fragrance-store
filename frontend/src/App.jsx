import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import { CartProvider } from "./context/CartContext";
import { WishlistProvider } from "./context/WishlistContext";
import Layout from "./components/Layout";
import AuthPage from "./pages/AuthPage";
import HomePage from "./pages/HomePage";
import ShopPage from "./pages/ShopPage";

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
                            <Route path="/login" element={<AuthPage initialMode="login" />} />
                            <Route path="/signup" element={<AuthPage initialMode="register" />} />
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
