import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import API from "../api/api";
import { AuthProvider, useAuth } from "../context/AuthContext";
import { CartProvider, useCart } from "../context/CartContext";
import { WishlistProvider, useWishlist } from "../context/WishlistContext";

vi.mock("../api/api", () => ({
    default: {
        get: vi.fn(),
        post: vi.fn(),
        patch: vi.fn(),
        delete: vi.fn()
    },
    formatPaise: (p = 0) => `₹${Math.round(Number(p || 0)) / 100}`
}));

function AuthProbe() {
    const { user, loading, login, logout } = useAuth();
    return (
        <div>
            <span data-testid="auth-loading">{String(loading)}</span>
            <span data-testid="auth-email">{user?.email || "none"}</span>
            <button onClick={() => login({ email: "a@b.com", password: "pw" })}>Login</button>
            <button onClick={logout}>Logout</button>
        </div>
    );
}

function CartAndWishlistProbe() {
    const { items, subtotal, itemCount } = useCart();
    const { wishlistCount } = useWishlist();
    return (
        <div>
            <span data-testid="cart-count">{itemCount}</span>
            <span data-testid="cart-subtotal">{subtotal}</span>
            <span data-testid="cart-items-len">{items.length}</span>
            <span data-testid="wishlist-count">{wishlistCount}</span>
        </div>
    );
}

describe("AuthContext, CartContext & WishlistContext", () => {
    beforeEach(() => {
        localStorage.clear();
        vi.clearAllMocks();
    });

    it("hydrates user, cart, and wishlist when token is present and clears on logout", async () => {
        localStorage.setItem("token", "test-jwt");
        API.get.mockImplementation((url) => {
            if (url === "/auth/profile") {
                return Promise.resolve({ data: { data: { user: { _id: "u1", email: "client@gmail.com", role: "customer" } } } });
            }
            if (url === "/cart") {
                return Promise.resolve({
                    data: {
                        data: {
                            items: [{ productId: "p1", variantId: "v1", quantity: 2, lineTotal: 200000 }],
                            subtotal: 200000
                        }
                    }
                });
            }
            if (url === "/wishlist") {
                return Promise.resolve({ data: { data: { products: [{ _id: "p2", name: "Oud" }] } } });
            }
            return Promise.resolve({ data: { data: {} } });
        });

        render(
            <AuthProvider>
                <CartProvider>
                    <WishlistProvider>
                        <AuthProbe />
                        <CartAndWishlistProbe />
                    </WishlistProvider>
                </CartProvider>
            </AuthProvider>
        );

        await waitFor(() => {
            expect(screen.getByTestId("auth-email")).toHaveTextContent("client@gmail.com");
        });
        await waitFor(() => {
            expect(screen.getByTestId("cart-count")).toHaveTextContent("2");
            expect(screen.getByTestId("cart-subtotal")).toHaveTextContent("200000");
            expect(screen.getByTestId("wishlist-count")).toHaveTextContent("1");
        });

        const user = userEvent.setup();
        await user.click(screen.getByText("Logout"));

        await waitFor(() => {
            expect(screen.getByTestId("auth-email")).toHaveTextContent("none");
            expect(screen.getByTestId("cart-count")).toHaveTextContent("0");
            expect(screen.getByTestId("wishlist-count")).toHaveTextContent("0");
        });
        expect(localStorage.getItem("token")).toBeNull();
    });

    it("clears invalid token when /auth/profile fails", async () => {
        localStorage.setItem("token", "expired-jwt");
        API.get.mockRejectedValue(new Error("Unauthorized"));

        render(
            <AuthProvider>
                <AuthProbe />
            </AuthProvider>
        );

        await waitFor(() => {
            expect(screen.getByTestId("auth-loading")).toHaveTextContent("false");
        });
        expect(screen.getByTestId("auth-email")).toHaveTextContent("none");
        expect(localStorage.getItem("token")).toBeNull();
    });
});
