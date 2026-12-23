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

        // Fill address using accessible labels and trigger invalid PIN error
        const fullNameInput = screen.getByLabelText(/Full Name/i);
        const pinInput = screen.getByLabelText(/6-Digit PIN Code/i);
        expect(fullNameInput).toHaveAttribute("aria-required", "true");

        await user.type(fullNameInput, "Aarav Sharma");
        await user.type(screen.getByLabelText(/10-Digit Mobile Number/i), "9876543210");
        await user.type(screen.getByLabelText(/House \/ Flat \/ Street Address/i), "42 MG Road");
        await user.type(pinInput, "123");
        await user.type(screen.getByLabelText(/^City/i), "Mumbai");
        await user.type(screen.getByLabelText(/^State/i), "Maharashtra");

        await user.click(screen.getByRole("button", { name: /Place COD Order/i }));
        const alerts = await screen.findAllByText(/valid 6-digit Indian PIN code/i);
        expect(alerts.length).toBeGreaterThanOrEqual(1);
        expect(pinInput).toHaveAttribute("aria-invalid", "true");
        expect(pinInput).toHaveAttribute("aria-describedby", "checkout-postalCode-error");

        // Fix PIN and submit COD order
        await user.clear(pinInput);
        await user.type(pinInput, "400001");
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
    }, 15000);

    it("shows non-blocking warning and proceeds with checkout when saving profile address fails", async () => {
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

        API.post.mockImplementation((url) => {
            if (url === "/users/addresses") {
                return Promise.reject(new Error("Address save failed"));
            }
            if (url === "/orders/checkout") {
                return Promise.reject(new Error("Stop before navigate to inspect warning"));
            }
            return Promise.resolve({ data: { data: {} } });
        });

        render(
            <MemoryRouter initialEntries={["/checkout"]}>
                <CheckoutPage />
            </MemoryRouter>
        );

        await user.type(screen.getByLabelText(/Full Name/i), "Aarav Sharma");
        await user.type(screen.getByLabelText(/10-Digit Mobile Number/i), "9876543210");
        await user.type(screen.getByLabelText(/House \/ Flat \/ Street Address/i), "42 MG Road");
        await user.type(screen.getByLabelText(/6-Digit PIN Code/i), "400001");
        await user.type(screen.getByLabelText(/^City/i), "Mumbai");
        await user.type(screen.getByLabelText(/^State/i), "Maharashtra");

        // Check "Save this address" if present
        const saveCheckbox = screen.getByRole("checkbox");
        if (!saveCheckbox.checked) {
            await user.click(saveCheckbox);
        }

        await user.click(screen.getByRole("button", { name: /Place COD Order/i }));

        await waitFor(() => {
            expect(
                screen.getByText(/Your order is proceeding, but we could not save this address to your profile\./i)
            ).toBeInTheDocument();
            expect(API.post).toHaveBeenCalledWith("/orders/checkout", expect.any(Object));
        });
    }, 15000);

    it("charges ₹49 shipping at ₹998 and ₹999 net merchandise, and Free shipping at ₹1,000 (including after discount)", async () => {
        const user = userEvent.setup();
        mockUseAuth.mockReturnValue({
            user: { _id: "u1", name: "Aarav", email: "aarav@example.com", phone: "9876543210" }
        });

        API.get.mockImplementation((url) => {
            if (url === "/users/addresses") {
                return Promise.resolve({ data: { data: { addresses: [] } } });
            }
            if (url === "/storefront/settings") {
                return Promise.resolve({
                    data: { data: { settings: { freeShippingThreshold: 99900, defaultShippingCharge: 4900 } } }
                });
            }
            return Promise.resolve({ data: { data: {} } });
        });

        const renderWithSubtotal = (subtotalPaise) => {
            mockUseCart.mockReturnValue({
                items: [
                    {
                        productId: "p1",
                        variantId: "v1",
                        productName: "Boundary Oud",
                        size: "50ml",
                        unitPrice: subtotalPaise,
                        quantity: 1,
                        totalPrice: subtotalPaise,
                        image: ""
                    }
                ],
                subtotal: subtotalPaise,
                refreshCart: vi.fn().mockResolvedValue(undefined)
            });
            return render(
                <MemoryRouter initialEntries={["/checkout"]}>
                    <CheckoutPage />
                </MemoryRouter>
            );
        };

        // 1. ₹998 -> ₹49 shipping
        const r1 = renderWithSubtotal(99800);
        expect(screen.getByText("₹49")).toBeInTheDocument();
        r1.unmount();

        // 2. ₹999 -> ₹49 shipping (strictly > ₹999 required for Free)
        const r2 = renderWithSubtotal(99900);
        expect(screen.getByText("₹49")).toBeInTheDocument();
        r2.unmount();

        // 3. ₹1,000 -> Free shipping
        const r3 = renderWithSubtotal(100000);
        expect(screen.getByText("Free")).toBeInTheDocument();
        r3.unmount();

        // 4. ₹1,199 with ₹200 discount -> net ₹999 -> ₹49 shipping
        API.post.mockImplementation((url) => {
            if (url === "/coupons/validate") {
                return Promise.resolve({
                    data: { data: { code: "SHIP200", discount: 20000 } }
                });
            }
            return Promise.resolve({ data: { data: {} } });
        });
        const r4 = renderWithSubtotal(119900);
        expect(screen.getByText("Free")).toBeInTheDocument();
        await user.type(screen.getByPlaceholderText(/coupon code/i), "SHIP200");
        await user.click(screen.getByRole("button", { name: /^Apply$/i }));
        await waitFor(() => {
            expect(screen.getByText("₹49")).toBeInTheDocument();
        });
        r4.unmount();
    });
});
