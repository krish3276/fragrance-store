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
    const { items, subtotal, itemCount, error: cartError, retryCart } = useCart();
    const { wishlistCount, error: wishlistError, retryWishlist } = useWishlist();
    return (
        <div>
            <span data-testid="cart-count">{itemCount}</span>
            <span data-testid="cart-subtotal">{subtotal}</span>
            <span data-testid="cart-items-len">{items.length}</span>
            <span data-testid="cart-error">{cartError}</span>
            <span data-testid="wishlist-count">{wishlistCount}</span>
            <span data-testid="wishlist-error">{wishlistError}</span>
            <button onClick={retryCart}>Retry Cart</button>
            <button onClick={retryWishlist}>Retry Wishlist</button>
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

        API.post.mockResolvedValue({ data: { success: true, data: null } });

        const user = userEvent.setup();
        await user.click(screen.getByText("Logout"));

        await waitFor(() => {
            expect(API.post).toHaveBeenCalledWith("/auth/logout");
            expect(screen.getByTestId("auth-email")).toHaveTextContent("none");
            expect(screen.getByTestId("cart-count")).toHaveTextContent("0");
            expect(screen.getByTestId("wishlist-count")).toHaveTextContent("0");
        });
        expect(localStorage.getItem("token")).toBeNull();
    });

    it("clears frontend auth state and token even when POST /auth/logout fails", async () => {
        localStorage.setItem("token", "test-jwt");
        API.get.mockResolvedValue({
            data: { data: { user: { _id: "u1", email: "client@gmail.com", role: "customer" } } }
        });
        API.post.mockRejectedValue(new Error("Network error"));

        render(
            <AuthProvider>
                <AuthProbe />
            </AuthProvider>
        );

        await waitFor(() => {
            expect(screen.getByTestId("auth-email")).toHaveTextContent("client@gmail.com");
        });

        const user = userEvent.setup();
        await user.click(screen.getByText("Logout"));

        await waitFor(() => {
            expect(screen.getByTestId("auth-email")).toHaveTextContent("none");
            expect(localStorage.getItem("token")).toBeNull();
        });
    });

    it("clears invalid token when /auth/profile returns 401", async () => {
        localStorage.setItem("token", "expired-jwt");
        API.get.mockRejectedValue({ response: { status: 401, data: { message: "Unauthorized" } } });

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

    it("keeps token on transient 500/network error during /auth/profile hydration", async () => {
        localStorage.setItem("token", "valid-jwt");
        API.get.mockRejectedValue({ response: { status: 500, data: { message: "Server error" } } });

        render(
            <AuthProvider>
                <AuthProbe />
            </AuthProvider>
        );

        await waitFor(() => {
            expect(screen.getByTestId("auth-loading")).toHaveTextContent("false");
        });
        expect(localStorage.getItem("token")).toBe("valid-jwt");
    });

    it("skips redundant /auth/profile fetch immediately after login", async () => {
        API.post.mockResolvedValue({
            data: {
                data: {
                    token: "new-jwt",
                    user: { _id: "u1", email: "a@b.com", role: "customer" }
                }
            }
        });

        render(
            <AuthProvider>
                <AuthProbe />
            </AuthProvider>
        );

        const user = userEvent.setup();
        await user.click(screen.getByText("Login"));

        await waitFor(() => {
            expect(screen.getByTestId("auth-email")).toHaveTextContent("a@b.com");
        });
        expect(API.get).not.toHaveBeenCalledWith("/auth/profile");
    });

    it("surfaces CartContext and WishlistContext errors and clears stale errors on retry", async () => {
        localStorage.setItem("token", "test-jwt");
        let failCart = true;
        let failWishlist = true;

        API.get.mockImplementation((url) => {
            if (url === "/auth/profile") {
                return Promise.resolve({ data: { data: { user: { _id: "u1", email: "client@gmail.com", role: "customer" } } } });
            }
            if (url === "/cart") {
                if (failCart) {
                    return Promise.reject({ response: { status: 500, data: { message: "Cart service unavailable" } } });
                }
                return Promise.resolve({ data: { data: { items: [], subtotal: 0 } } });
            }
            if (url === "/wishlist") {
                if (failWishlist) {
                    return Promise.reject({ response: { status: 500, data: { message: "Wishlist service unavailable" } } });
                }
                return Promise.resolve({ data: { data: { products: [{ _id: "p2", name: "Oud" }] } } });
            }
            return Promise.resolve({ data: { data: {} } });
        });

        render(
            <AuthProvider>
                <CartProvider>
                    <WishlistProvider>
                        <CartAndWishlistProbe />
                    </WishlistProvider>
                </CartProvider>
            </AuthProvider>
        );

        await waitFor(() => {
            expect(screen.getByTestId("cart-error")).toHaveTextContent("Cart service unavailable");
            expect(screen.getByTestId("wishlist-error")).toHaveTextContent("Wishlist service unavailable");
        });

        failCart = false;
        failWishlist = false;
        const user = userEvent.setup();
        await user.click(screen.getByText("Retry Cart"));
        await user.click(screen.getByText("Retry Wishlist"));

        await waitFor(() => {
            expect(screen.getByTestId("cart-error")).toHaveTextContent("");
            expect(screen.getByTestId("cart-count")).toHaveTextContent("0");
            expect(screen.getByTestId("wishlist-error")).toHaveTextContent("");
            expect(screen.getByTestId("wishlist-count")).toHaveTextContent("1");
        });
    });

    it("clears local cart and wishlist state on 401 without calling /auth/logout", async () => {
        localStorage.setItem("token", "test-jwt");
        API.get.mockImplementation((url) => {
            if (url === "/auth/profile") {
                return Promise.resolve({ data: { data: { user: { _id: "u1", email: "client@gmail.com", role: "customer" } } } });
            }
            if (url === "/cart") {
                return Promise.reject({ response: { status: 401, data: { message: "Token expired" } } });
            }
            if (url === "/wishlist") {
                return Promise.reject({ response: { status: 401, data: { message: "Token expired" } } });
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
            expect(screen.getByTestId("auth-loading")).toHaveTextContent("false");
            expect(screen.getByTestId("cart-count")).toHaveTextContent("0");
            expect(screen.getByTestId("cart-error")).toHaveTextContent("");
            expect(screen.getByTestId("wishlist-count")).toHaveTextContent("0");
            expect(screen.getByTestId("wishlist-error")).toHaveTextContent("");
        });
        expect(API.post).not.toHaveBeenCalledWith("/auth/logout");
    });
});
