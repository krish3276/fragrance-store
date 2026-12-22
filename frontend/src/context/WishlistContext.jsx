import { createContext, useCallback, useContext, useEffect, useState } from "react";
import API from "../api/api";
import { useAuth } from "./AuthContext";

const WishlistContext = createContext(null);

export function WishlistProvider({ children }) {
    const { user, logout } = useAuth();
    const [products, setProducts] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    const refreshWishlist = useCallback(async () => {
        if (!user) {
            setProducts([]);
            setError("");
            return;
        }
        setLoading(true);
        setError("");
        try {
            const res = await API.get("/wishlist");
            setProducts(res.data?.data?.products || []);
            setError("");
        } catch (err) {
            if (err?.response?.status === 401) {
                setProducts([]);
                setError("");
                if (typeof logout === "function") {
                    logout();
                }
                return;
            }
            setError(
                err?.response?.data?.message ||
                    "Unable to load your saved fragrances. Please try again."
            );
        } finally {
            setLoading(false);
        }
    }, [user, logout]);

    useEffect(() => {
        refreshWishlist();
    }, [refreshWishlist]);

    return (
        <WishlistContext.Provider
            value={{
                products,
                wishlistCount: products.length,
                loading,
                error,
                refreshWishlist,
                retryWishlist: refreshWishlist,
                clearError: () => setError(""),
                setProducts
            }}
        >
            {children}
        </WishlistContext.Provider>
    );
}

export const useWishlist = () => {
    const ctx = useContext(WishlistContext);
    if (!ctx) throw new Error("useWishlist must be used inside WishlistProvider");
    return ctx;
};
