import { createContext, useCallback, useContext, useEffect, useState } from "react";
import API from "../api/api";
import { useAuth } from "./AuthContext";

const CartContext = createContext(null);

export function CartProvider({ children }) {
    const { user, logout } = useAuth();
    const [items, setItems] = useState([]);
    const [subtotal, setSubtotal] = useState(0);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [drawerOpen, setDrawerOpen] = useState(false);

    const refreshCart = useCallback(async () => {
        if (!user) {
            setItems([]);
            setSubtotal(0);
            setError("");
            return;
        }
        setLoading(true);
        setError("");
        try {
            const res = await API.get("/cart");
            setItems(res.data?.data?.items || []);
            setSubtotal(res.data?.data?.subtotal || 0);
            setError("");
        } catch (err) {
            if (err?.response?.status === 401) {
                setItems([]);
                setSubtotal(0);
                setError("");
                if (typeof logout === "function") {
                    logout();
                }
                return;
            }
            setError(
                err?.response?.data?.message ||
                    "Unable to load your fragrance bag. Please try again."
            );
        } finally {
            setLoading(false);
        }
    }, [user, logout]);

    useEffect(() => {
        refreshCart();
    }, [refreshCart]);

    const itemCount = items.reduce((sum, item) => sum + Number(item.quantity || 0), 0);

    return (
        <CartContext.Provider
            value={{
                items,
                subtotal,
                itemCount,
                loading,
                error,
                drawerOpen,
                openDrawer: () => setDrawerOpen(true),
                closeDrawer: () => setDrawerOpen(false),
                refreshCart,
                retryCart: refreshCart,
                clearError: () => setError(""),
                setItems,
                setSubtotal
            }}
        >
            {children}
        </CartContext.Provider>
    );
}

export const useCart = () => {
    const ctx = useContext(CartContext);
    if (!ctx) throw new Error("useCart must be used inside CartProvider");
    return ctx;
};
