import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import CheckoutPage from "../pages/CheckoutPage";
import API from "../api/api";

vi.mock("../api/api", () => ({
    default: {
        get: vi.fn(),
        post: vi.fn()
    },
    formatPaise: (p) => `₹${(Number(p || 0) / 100).toLocaleString("en-IN")}`
}));

const mockUseAuth = vi.fn();
const mockUseCart = vi.fn();

vi.mock("../context/AuthContext", () => ({
    useAuth: () => mockUseAuth()
}));

vi.mock("../context/CartContext", () => ({
    useCart: () => mockUseCart()
}));

vi.mock("../utils/pincodeLookup", () => ({
    lookupIndianPincode: vi.fn(() => Promise.resolve(null))
}));

describe("CheckoutPage", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        API.get.mockImplementation((url) => {
            if (url === "/settings") {
                return Promise.resolve({
                    data: { data: { settings: { freeShippingThreshold: 99900, shippingFee: 9900 } } }
                });
            }
            if (url === "/users/addresses") {
                return Promise.resolve({ data: { data: { addresses: [] } } });
            }
            if (url === "/coupons/available") {
                return Promise.resolve({ data: { data: { coupons: [] } } });
            }
            return Promise.resolve({ data: { data: {} } });
        });
    });

    it("prompts unauthenticated users to sign in", () => {
        mockUseAuth.mockReturnValue({ user: null });
        mockUseCart.mockReturnValue({ items: [], subtotal: 0, refreshCart: vi.fn() });

        render(
            <MemoryRouter>
                <CheckoutPage />
            </MemoryRouter>
        );

        expect(screen.getByText(/sign in to checkout/i)).toBeInTheDocument();
        expect(screen.getByRole("link", { name: /sign in/i })).toHaveAttribute("href", "/login");
    });

    it("validates invalid PIN code and supports coupon apply + COD checkout submission", async () => {
        const user = userEvent.setup();
        const refreshCart = vi.fn().mockResolvedValue(undefined);

        mockUseAuth.mockReturnValue({
            user: { _id: "u1", name: "Aarav", email: "aarav@example.com", phone: "9876543210" }
        });
        mockUseCart.mockReturnValue({
            items: [
                {
                    productId: "p1",
                    variantId: "v1",
                    productName: "Royal Oud",
                    size: "50ml",
                    quantity: 1,
                    unitPrice: 149900,
                    lineTotal: 149900
                }
            ],
            subtotal: 149900,
            refreshCart
        });

        API.post.mockImplementation((url, body) => {
            if (url === "/coupons/validate") {
                return Promise.resolve({
                    data: { data: { code: body.code, discount: 15000 } }
                });
            }
            if (url === "/orders/checkout") {
                return Promise.resolve({
                    data: { data: { order: { orderNumber: "ORD-TEST-1", totalAmount: 134900 } } }
                });
            }
            return Promise.resolve({ data: { data: {} } });
        });

        render(
            <MemoryRouter initialEntries={["/checkout"]}>
                <Routes>
                    <Route path="/checkout" element={<CheckoutPage />} />
                    <Route path="/orders" element={<div>Orders Placed Route</div>} />
                </Routes>
            </MemoryRouter>
        );

        // Apply coupon
        const couponInput = screen.getByPlaceholderText(/coupon code/i);
        await user.type(couponInput, "AURELIA10");
        await user.click(screen.getByRole("button", { name: /^Apply$/i }));

        await waitFor(() => {
            expect(API.post).toHaveBeenCalledWith("/coupons/validate", {
                code: "AURELIA10"
            });
            expect(screen.getByText(/Coupon/i)).toBeInTheDocument();
        });

        // Fill address with invalid PIN first
        await user.type(screen.getByPlaceholderText(/Full Name \*/i), "Aarav Sharma");
        await user.type(screen.getByPlaceholderText(/10-Digit Mobile Number \*/i), "9876543210");
        await user.type(screen.getByPlaceholderText(/House \/ Flat \/ Street Address \*/i), "42 MG Road");
        await user.type(screen.getByPlaceholderText(/6-Digit PIN Code \*/i), "123");
        await user.type(screen.getByPlaceholderText(/City \*/i), "Mumbai");
        await user.type(screen.getByPlaceholderText(/State \(e\.g\. Maharashtra\) \*/i), "Maharashtra");

        await user.click(screen.getByRole("button", { name: /Place COD Order/i }));
        expect(await screen.findByText(/valid 6-digit Indian PIN code/i)).toBeInTheDocument();

        // Fix PIN and submit COD order
        const pinInput = screen.getByPlaceholderText(/6-Digit PIN Code \*/i);
        await user.clear(pinInput);
        await user.type(pinInput, "400001");

        await user.click(screen.getByRole("button", { name: /Place COD Order/i }));

        await waitFor(() => {
            expect(API.post).toHaveBeenCalledWith(
                "/orders/checkout",
                expect.objectContaining({
                    paymentMethod: "COD",
                    couponCode: "AURELIA10"
                })
            );
            expect(refreshCart).toHaveBeenCalled();
            expect(screen.getByText("Orders Placed Route")).toBeInTheDocument();
        });
    });
});
