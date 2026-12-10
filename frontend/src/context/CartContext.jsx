import { createContext, useCallback, useContext, useEffect, useState } from "react";
import API from "../api/api";
import { useAuth } from "./AuthContext";

const CartContext = createContext(null);

export function CartProvider({ children }) {
    const { user } = useAuth();
    const [items, setItems] = useState([]);
    const [subtotal, setSubtotal] = useState(0);
    const [loading, setLoading] = useState(false);
    const [drawerOpen, setDrawerOpen] = useState(false);

    const refreshCart = useCallback(async () => {
        if (!user) {
            setItems([]);
            setSubtotal(0);
            return;
        }
        setLoading(true);
        try {
            const res = await API.get("/cart");
            setItems(res.data?.data?.items || []);
            setSubtotal(res.data?.data?.subtotal || 0);
        } catch {
            // Keep silent on background hydration failure
        } finally {
            setLoading(false);
        }
    }, [user]);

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
                drawerOpen,
                openDrawer: () => setDrawerOpen(true),
                closeDrawer: () => setDrawerOpen(false),
                refreshCart,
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
