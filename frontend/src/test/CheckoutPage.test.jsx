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

    it("saves new address only after /orders/checkout succeeds and warns non-blockingly if save fails", async () => {
        const user = userEvent.setup();
        let resolveRefreshCart;
        const refreshCart = vi.fn(
            () =>
                new Promise((resolve) => {
                    resolveRefreshCart = resolve;
                })
        );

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

        let checkoutAttempt = 0;
        API.post.mockImplementation((url) => {
            if (url === "/orders/checkout") {
                checkoutAttempt += 1;
                if (checkoutAttempt === 1) {
                    return Promise.reject({
                        response: { data: { message: "Out of stock" } }
                    });
                }
                return Promise.resolve({
                    data: {
                        data: {
                            order: { orderNumber: "ORD-1001", totalAmount: 149900 }
                        }
                    }
                });
            }
            if (url === "/users/addresses") {
                return Promise.reject(new Error("Address save failed"));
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

        // First attempt fails at /orders/checkout -> address must NOT be saved
        await user.click(screen.getByRole("button", { name: /Place COD Order/i }));
        await waitFor(() => {
            expect(screen.getByText(/Out of stock/i)).toBeInTheDocument();
        });
        expect(API.post).not.toHaveBeenCalledWith("/users/addresses", expect.any(Object));

        // Retry succeeds at /orders/checkout -> address save attempted AFTER checkout, warning is non-blocking
        await user.click(screen.getByRole("button", { name: /Place COD Order/i }));

        await waitFor(() => {
            expect(
                screen.getByText(/Your order is proceeding, but we could not save this address to your profile\./i)
            ).toBeInTheDocument();
        });
        expect(API.post.mock.calls.map(([u]) => u)).toEqual([
            "/orders/checkout",
            "/orders/checkout",
            "/users/addresses"
        ]);
        expect(refreshCart).toHaveBeenCalledTimes(1);
        resolveRefreshCart();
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

        // 2. ₹999 -> Free shipping (>= ₹999 qualifies for Free)
        const r2 = renderWithSubtotal(99900);
        expect(screen.getByText("Free")).toBeInTheDocument();
        r2.unmount();

        // 3. ₹1,000 -> Free shipping
        const r3 = renderWithSubtotal(100000);
        expect(screen.getByText("Free")).toBeInTheDocument();
        r3.unmount();

        // 4. ₹1,199 with ₹200 discount -> net ₹999 -> Free shipping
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
            expect(screen.getByText("Free")).toBeInTheDocument();
        });
        r4.unmount();
    });

    it("auto-applies ?coupon=CODE once when cart loads late, stays removed on Remove, and allows entering a new code", async () => {
        const user = userEvent.setup();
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
        API.post.mockImplementation((url, body) => {
            if (url === "/coupons/validate") {
                if (body?.code === "SAVE10") {
                    return Promise.resolve({ data: { data: { code: "SAVE10", discount: 10000 } } });
                }
                if (body?.code === "NEW20") {
                    return Promise.resolve({ data: { data: { code: "NEW20", discount: 20000 } } });
                }
            }
            return Promise.resolve({ data: { data: {} } });
        });

        // Start with empty cart (simulating late cart load)
        mockUseCart.mockReturnValue({
            items: [],
            subtotal: 0,
            refreshCart: vi.fn().mockResolvedValue(undefined)
        });
        const { rerender } = render(
            <MemoryRouter initialEntries={["/checkout?coupon=SAVE10"]}>
                <CheckoutPage />
            </MemoryRouter>
        );
        expect(API.post).not.toHaveBeenCalledWith("/coupons/validate", expect.anything());

        // Cart finishes loading with 1 item -> SAVE10 auto-applies once
        mockUseCart.mockReturnValue({
            items: [
                {
                    productId: "p1",
                    variantId: "v1",
                    productName: "Oud",
                    size: "50ml",
                    unitPrice: 150000,
                    quantity: 1,
                    totalPrice: 150000,
                    image: ""
                }
            ],
            subtotal: 150000,
            refreshCart: vi.fn().mockResolvedValue(undefined)
        });
        rerender(
            <MemoryRouter initialEntries={["/checkout?coupon=SAVE10"]}>
                <CheckoutPage />
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByText(/SAVE10/i)).toBeInTheDocument();
        });
        expect(API.post).toHaveBeenCalledTimes(1);
        expect(API.post).toHaveBeenCalledWith("/coupons/validate", { code: "SAVE10" });

        // Click Remove -> SAVE10 stays removed and validate is NOT called again
        await user.click(screen.getByRole("button", { name: /^Remove$/i }));
        await waitFor(() => {
            expect(screen.queryByRole("button", { name: /^Remove$/i })).not.toBeInTheDocument();
        });
        expect(API.post).toHaveBeenCalledTimes(1);

        // Manually entering a new code still works
        await user.type(screen.getByPlaceholderText(/coupon code/i), "NEW20");
        await user.click(screen.getByRole("button", { name: /^Apply$/i }));
        await waitFor(() => {
            expect(screen.getByText(/NEW20/i)).toBeInTheDocument();
        });
        expect(API.post).toHaveBeenCalledTimes(2);
        expect(API.post).toHaveBeenLastCalledWith("/coupons/validate", { code: "NEW20" });
    });

    it("handles Razorpay payment.failed without cancelling or clearing cart, and allows later success or modal dismiss", async () => {
        const user = userEvent.setup();
        const refreshCart = vi.fn().mockResolvedValue(undefined);
        const listeners = {};
        let rzpOptions = null;

        window.Razorpay = function MockRazorpay(opts) {
            rzpOptions = opts;
            this.on = (event, cb) => {
                listeners[event] = cb;
            };
            this.open = vi.fn();
        };

        mockUseCart.mockReturnValue({
            items: [
                {
                    productId: "p1",
                    variantId: "v1",
                    productName: "Royal Oud",
                    size: "50ml",
                    unitPrice: 149900,
                    quantity: 1,
                    totalPrice: 149900,
                    image: ""
                }
            ],
            subtotal: 149900,
            refreshCart
        });

        API.get.mockImplementation((url) => {
            if (url === "/users/addresses") {
                return Promise.resolve({
                    data: {
                        data: {
                            addresses: [
                                {
                                    _id: "addr1",
                                    fullName: "Asha",
                                    phone: "9876543210",
                                    addressLine1: "12 MG Road",
                                    city: "Mumbai",
                                    state: "Maharashtra",
                                    postalCode: "400001",
                                    country: "India",
                                    isDefault: true
                                }
                            ]
                        }
                    }
                });
            }
            if (url === "/storefront/settings") {
                return Promise.resolve({
                    data: { data: { settings: { freeShippingThreshold: 99900, defaultShippingCharge: 4900 } } }
                });
            }
            return Promise.resolve({ data: { data: {} } });
        });

        API.post.mockImplementation((url) => {
            if (url === "/orders/checkout") {
                return Promise.resolve({
                    data: { data: { order: { orderNumber: "ORD-RZP-1" } } }
                });
            }
            if (url === "/payments/razorpay/create-order") {
                return Promise.resolve({
                    data: {
                        data: {
                            razorpayOrderId: "order_test_1",
                            amount: 149900,
                            currency: "INR",
                            keyId: "rzp_test_dummy"
                        }
                    }
                });
            }
            if (url === "/payments/razorpay/verify") {
                return Promise.resolve({ data: { data: { verified: true } } });
            }
            return Promise.resolve({ data: { data: {} } });
        });

        render(
            <MemoryRouter initialEntries={["/checkout"]}>
                <CheckoutPage />
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByText(/12 MG Road/)).toBeInTheDocument();
        });

        await user.click(screen.getByRole("button", { name: /Razorpay Online/i }));
        await user.click(screen.getByRole("button", { name: /Pay .* with Razorpay/i }));

        await waitFor(() => {
            expect(typeof listeners["payment.failed"]).toBe("function");
        });

        // 1. Trigger payment.failed -> shows error, does not cancel order or clear cart
        listeners["payment.failed"]({
            error: { description: "Insufficient funds" }
        });

        await waitFor(() => {
            expect(screen.getByRole("alert")).toHaveTextContent(/Insufficient funds/);
            expect(screen.getByRole("alert")).toHaveTextContent(/ORD-RZP-1/);
        });
        expect(refreshCart).not.toHaveBeenCalled();
        expect(API.post.mock.calls.some(([url]) => url.includes("cancel"))).toBe(false);

        // 2. Dismissing modal still works cleanly
        rzpOptions.modal.ondismiss();
        await waitFor(() => {
            expect(screen.getByRole("alert")).toHaveTextContent(/Payment window closed/i);
        });

        // 3. Retrying and succeeding clears cart and verifies payment
        await rzpOptions.handler({
            razorpay_order_id: "order_test_1",
            razorpay_payment_id: "pay_test_1",
            razorpay_signature: "sig_test_1"
        });
        await waitFor(() => {
            expect(API.post).toHaveBeenCalledWith("/payments/razorpay/verify", {
                orderNumber: "ORD-RZP-1",
                razorpay_order_id: "order_test_1",
                razorpay_payment_id: "pay_test_1",
                razorpay_signature: "sig_test_1"
            });
            expect(refreshCart).toHaveBeenCalledTimes(1);
        });

        delete window.Razorpay;
    });
});
