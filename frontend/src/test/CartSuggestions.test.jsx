import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import CartSuggestions from "../components/CartSuggestions";
import API from "../api/api";
import { useCart } from "../context/CartContext";

vi.mock("../api/api", () => ({
    default: {
        get: vi.fn(),
        post: vi.fn()
    },
    formatPaise: (p = 0) => `₹${Math.round(Number(p || 0)) / 100}`
}));

vi.mock("../context/CartContext", () => ({
    useCart: vi.fn()
}));

describe("CartSuggestions", () => {
    const refreshCart = vi.fn();

    beforeEach(() => {
        vi.clearAllMocks();
        useCart.mockReturnValue({ refreshCart });
        API.get.mockResolvedValue({
            data: {
                data: {
                    products: [
                        {
                            _id: "p1",
                            name: "Royal Oud",
                            slug: "royal-oud",
                            images: [],
                            variants: [{ _id: "v1", size: "50ml", price: 149900, stock: 5 }]
                        },
                        {
                            _id: "p2",
                            name: "Out Of Stock Musk",
                            slug: "out-musk",
                            images: [],
                            variants: [{ _id: "v2", size: "50ml", price: 99900, stock: 0 }]
                        },
                        {
                            _id: "p3",
                            name: "Mogra Twilight",
                            slug: "mogra-twilight",
                            images: [],
                            variants: [{ _id: "v3", size: "50ml", price: 119900, stock: 10 }]
                        }
                    ]
                }
            }
        });
    });

    it("excludes items already in cart and out-of-stock products, and adds suggestion on click", async () => {
        API.post.mockResolvedValue({ data: { success: true } });

        render(
            <MemoryRouter>
                <CartSuggestions cartItems={[{ productId: "p1", variantId: "v1" }]} variant="drawer" />
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByText("Mogra Twilight")).toBeInTheDocument();
        });
        expect(screen.queryByText("Royal Oud")).not.toBeInTheDocument();
        expect(screen.queryByText("Out Of Stock Musk")).not.toBeInTheDocument();

        const user = userEvent.setup();
        await user.click(screen.getByRole("button", { name: /Add/i }));

        await waitFor(() => {
            expect(API.post).toHaveBeenCalledWith("/cart/items", {
                productId: "p3",
                variantId: "v3",
                quantity: 1
            });
            expect(refreshCart).toHaveBeenCalled();
        });
    });
});
