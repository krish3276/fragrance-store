import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import API from "../api/api";
import CheckoutPage from "../pages/CheckoutPage";

vi.mock("../context/AuthContext", () => ({
    useAuth: () => ({
        user: { _id: "u1", name: "Aarav", email: "aarav@gmail.com", phone: "9876543210" }
    })
}));

vi.mock("../context/CartContext", () => ({
    useCart: () => ({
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
        refreshCart: vi.fn()
    })
}));

vi.mock("../utils/pincodeLookup", () => ({
    lookupIndianPincode: vi.fn(() => Promise.resolve(null))
}));

describe("REL-FE-01: Axios request timeout & Checkout timeout handling", () => {
    let originalAdapter;

    beforeEach(() => {
        originalAdapter = API.defaults.adapter;
    });

    afterEach(() => {
        API.defaults.adapter = originalAdapter;
        vi.restoreAllMocks();
    });

    it("configures a 20s timeout and formats ECONNABORTED timeout errors without breaking normal responses", async () => {
        expect(API.defaults.timeout).toBe(20000);

        API.defaults.adapter = async (config) => {
            if (config.url === "/ok") {
                return { status: 200, statusText: "OK", headers: {}, config, data: { success: true } };
            }
            if (config.url === "/slow") {
                const err = new Error("timeout of 20000ms exceeded");
                err.code = "ECONNABORTED";
                err.config = config;
                throw err;
            }
            const httpErr = new Error("Request failed");
            httpErr.config = config;
            httpErr.response = { status: 400, data: { message: "Invalid input" } };
            throw httpErr;
        };

        const okRes = await API.get("/ok");
        expect(okRes.status).toBe(200);

        await expect(API.get("/slow")).rejects.toThrow(
            "Request timed out. Please check your connection and try again."
        );
        await expect(API.get("/bad")).rejects.toThrow("Request failed");
    });

    it("resets CheckoutPage loading state after timeout and does NOT retry /orders/checkout", async () => {
        let checkoutCalls = 0;
        API.defaults.adapter = async (config) => {
            if (config.url === "/settings") {
                return {
                    status: 200,
                    headers: {},
                    config,
                    data: { data: { settings: { freeShippingThreshold: 99900, shippingFee: 9900 } } }
                };
            }
            if (config.url === "/users/addresses") {
                return { status: 200, headers: {}, config, data: { data: { addresses: [] } } };
            }
            if (config.url === "/coupons/available") {
                return { status: 200, headers: {}, config, data: { data: { coupons: [] } } };
            }
            if (config.url === "/orders/checkout") {
                checkoutCalls += 1;
                const err = new Error("timeout of 20000ms exceeded");
                err.code = "ECONNABORTED";
                err.config = config;
                throw err;
            }
            return { status: 200, headers: {}, config, data: {} };
        };

        render(
            <MemoryRouter>
                <CheckoutPage />
            </MemoryRouter>
        );

        const user = userEvent.setup();
        await user.type(screen.getByLabelText(/Full Name/i), "Aarav Sharma");
        await user.type(screen.getByLabelText(/10-Digit Mobile Number/i), "9876543210");
        await user.type(screen.getByLabelText(/House \/ Flat \/ Street Address/i), "42 MG Road");
        await user.type(screen.getByLabelText(/6-Digit PIN Code/i), "400001");
        await user.type(screen.getByLabelText(/^City/i), "Mumbai");
        await user.type(screen.getByLabelText(/^State/i), "Maharashtra");

        const submitBtn = screen.getByRole("button", { name: /Place COD Order/i });
        await user.click(submitBtn);

        await waitFor(() => {
            expect(
                screen.getByText(/Request timed out\. Please check your connection and try again\./i)
            ).toBeInTheDocument();
        });

        expect(checkoutCalls).toBe(1);
        expect(screen.getByRole("button", { name: /Place COD Order/i })).not.toBeDisabled();
    }, 15000);
});
