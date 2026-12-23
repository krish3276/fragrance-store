import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import API from "../api/api";
import { AuthProvider, useAuth } from "../context/AuthContext";
import { CartProvider, useCart } from "../context/CartContext";
import { WishlistProvider, useWishlist } from "../context/WishlistContext";

function AuthSyncProbe() {
    const { user, token } = useAuth();
    const { itemCount } = useCart();
    const { wishlistCount } = useWishlist();

    return (
        <div>
            <span data-testid="user-state">{user ? user.email : "logged-out"}</span>
            <span data-testid="token-state">{token || "no-token"}</span>
            <span data-testid="cart-count">{itemCount}</span>
            <span data-testid="wishlist-count">{wishlistCount}</span>
            <button onClick={() => API.get("/orders").catch(() => {})}>Trigger 401</button>
            <button onClick={() => API.post("/auth/login", {}).catch(() => {})}>Trigger Login 401</button>
        </div>
    );
}

describe("REL-FE-02: Axios 401 interceptor & AuthContext synchronization", () => {
    let originalAdapter;

    beforeEach(() => {
        localStorage.clear();
        originalAdapter = API.defaults.adapter;
    });

    afterEach(() => {
        API.defaults.adapter = originalAdapter;
        vi.restoreAllMocks();
    });

    it("clears localStorage, AuthContext user/token, and cart/wishlist on TOKEN_INVALIDATED without reload", async () => {
        localStorage.setItem("token", "active-jwt");
        const expiredSpy = vi.fn();
        window.addEventListener("aurelia:auth-expired", expiredSpy);

        API.defaults.adapter = async (config) => {
            if (config.url === "/auth/profile") {
                return {
                    status: 200,
                    statusText: "OK",
                    headers: {},
                    config,
                    data: { data: { user: { _id: "u1", email: "buyer@gmail.com", role: "customer" } } }
                };
            }
            if (config.url === "/cart") {
                return {
                    status: 200,
                    statusText: "OK",
                    headers: {},
                    config,
                    data: {
                        data: {
                            items: [{ productId: "p1", variantId: "v1", quantity: 2, lineTotal: 100000 }],
                            subtotal: 100000
                        }
                    }
                };
            }
            if (config.url === "/wishlist") {
                return {
                    status: 200,
                    statusText: "OK",
                    headers: {},
                    config,
                    data: { data: { products: [{ _id: "p2", name: "Oud" }] } }
                };
            }
            if (config.url === "/orders") {
                const err = new Error("Token invalidated");
                err.config = config;
                err.response = {
                    status: 401,
                    data: { errorCode: "TOKEN_INVALIDATED", message: "Session expired" }
                };
                throw err;
            }
            if (config.url === "/auth/login") {
                const err = new Error("Bad credentials");
                err.config = config;
                err.response = {
                    status: 401,
                    data: { errorCode: "INVALID_CREDENTIALS", message: "Invalid email or password" }
                };
                throw err;
            }
            return { status: 200, data: {}, headers: {}, config };
        };

        render(
            <AuthProvider>
                <CartProvider>
                    <WishlistProvider>
                        <AuthSyncProbe />
                    </WishlistProvider>
                </CartProvider>
            </AuthProvider>
        );

        await waitFor(() => {
            expect(screen.getByTestId("user-state")).toHaveTextContent("buyer@gmail.com");
            expect(screen.getByTestId("token-state")).toHaveTextContent("active-jwt");
            expect(screen.getByTestId("cart-count")).toHaveTextContent("2");
            expect(screen.getByTestId("wishlist-count")).toHaveTextContent("1");
        });

        const user = userEvent.setup();

        // Non-invalidation 401 (INVALID_CREDENTIALS) must NOT clear session
        await user.click(screen.getByText("Trigger Login 401"));
        expect(screen.getByTestId("user-state")).toHaveTextContent("buyer@gmail.com");
        expect(localStorage.getItem("token")).toBe("active-jwt");
        expect(expiredSpy).toHaveBeenCalledTimes(0);

        // Multiple concurrent TOKEN_INVALIDATED 401s must emit event once and clear all state
        await Promise.all([
            user.click(screen.getByText("Trigger 401")),
            user.click(screen.getByText("Trigger 401"))
        ]);

        await waitFor(() => {
            expect(localStorage.getItem("token")).toBeNull();
            expect(screen.getByTestId("user-state")).toHaveTextContent("logged-out");
            expect(screen.getByTestId("token-state")).toHaveTextContent("no-token");
            expect(screen.getByTestId("cart-count")).toHaveTextContent("0");
            expect(screen.getByTestId("wishlist-count")).toHaveTextContent("0");
        });

        expect(expiredSpy).toHaveBeenCalledTimes(1);
        window.removeEventListener("aurelia:auth-expired", expiredSpy);
    });
});
