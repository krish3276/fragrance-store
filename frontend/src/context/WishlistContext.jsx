import { createContext, useCallback, useContext, useEffect, useState } from "react";
import API from "../api/api";
import { useAuth } from "./AuthContext";

const WishlistContext = createContext(null);

export function WishlistProvider({ children }) {
    const { user } = useAuth();
    const [products, setProducts] = useState([]);

    const refreshWishlist = useCallback(async () => {
        if (!user) {
            setProducts([]);
            return;
        }
        try {
            const res = await API.get("/wishlist");
            setProducts(res.data?.data?.products || []);
        } catch {
            // Keep silent on background hydration failure
        }
    }, [user]);

    useEffect(() => {
        refreshWishlist();
    }, [refreshWishlist]);

    return (
        <WishlistContext.Provider
            value={{
                products,
                wishlistCount: products.length,
                refreshWishlist,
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
