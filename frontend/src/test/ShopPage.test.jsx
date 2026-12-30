import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import ShopPage from "../pages/ShopPage";
import API from "../api/api";

vi.mock("../api/api", () => ({
    default: {
        get: vi.fn(),
        post: vi.fn(),
        delete: vi.fn()
    },
    formatPaise: (p) => `₹${(Number(p || 0) / 100).toLocaleString("en-IN")}`
}));

vi.mock("../context/AuthContext", () => ({
    useAuth: () => ({ user: null })
}));

vi.mock("../context/CartContext", () => ({
    useCart: () => ({ refreshCart: vi.fn(), openDrawer: vi.fn() })
}));

vi.mock("../context/WishlistContext", () => ({
    useWishlist: () => ({ products: [], refreshWishlist: vi.fn() })
}));

function LocationEcho() {
    const loc = useLocation();
    return <div data-testid="location-search">{loc.search}</div>;
}

describe("ShopPage URL filter synchronization", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        API.get.mockImplementation((url) => {
            if (url === "/categories") {
                return Promise.resolve({
                    data: { data: { categories: [{ _id: "cat1", name: "Eau de Parfum", slug: "eau-de-parfum" }] } }
                });
            }
            if (url === "/collections") {
                return Promise.resolve({ data: { data: { collections: [] } } });
            }
            if (url.startsWith("/products")) {
                return Promise.resolve({
                    data: {
                        data: {
                            products: [
                                {
                                    _id: "p1",
                                    name: "Royal Oud",
                                    slug: "royal-oud",
                                    fragranceFamily: "Woody",
                                    gender: "Unisex",
                                    images: [],
                                    variants: [{ _id: "v1", size: "50ml", price: 149900, stock: 5 }]
                                }
                            ]
                        },
                        meta: { page: 1, limit: 12, total: 1, totalPages: 1 }
                    }
                });
            }
            return Promise.resolve({ data: { data: {} } });
        });
    });

    it("syncs initial URL query params to /products API and updates URL when a filter chip is cleared", async () => {
        const user = userEvent.setup();
        render(
            <MemoryRouter initialEntries={["/shop?category=eau-de-parfum&gender=Unisex"]}>
                <ShopPage />
                <LocationEcho />
            </MemoryRouter>
        );

        await waitFor(() => {
            const productCalls = API.get.mock.calls.filter(([u]) => u.startsWith("/products"));
            expect(productCalls.length).toBeGreaterThan(0);
            const lastUrl = productCalls[productCalls.length - 1][0];
            expect(lastUrl).toContain("category=eau-de-parfum");
            expect(lastUrl).toContain("gender=Unisex");
        });

        expect(await screen.findByText("Royal Oud")).toBeInTheDocument();

        const unisexChip = screen.getByRole("button", { name: /^Unisex$/i });
        await user.click(unisexChip);

        await waitFor(() => {
            expect(screen.getByTestId("location-search").textContent).not.toContain("gender=Unisex");
            expect(screen.getByTestId("location-search").textContent).toContain("category=eau-de-parfum");
        });
    });

    it("re-fetches /products when clicking Retry after a fetch error", async () => {
        const user = userEvent.setup();
        let productAttempts = 0;

        API.get.mockImplementation((url) => {
            if (url === "/categories") {
                return Promise.resolve({ data: { data: { categories: [] } } });
            }
            if (url === "/collections") {
                return Promise.resolve({ data: { data: { collections: [] } } });
            }
            if (url.startsWith("/products")) {
                productAttempts += 1;
                if (productAttempts === 1) {
                    return Promise.reject({
                        response: { data: { message: "Network failure" } }
                    });
                }
                return Promise.resolve({
                    data: {
                        data: {
                            products: [
                                {
                                    _id: "p1",
                                    name: "Royal Oud",
                                    slug: "royal-oud",
                                    fragranceFamily: "Woody",
                                    gender: "Unisex",
                                    images: [],
                                    variants: [{ _id: "v1", size: "50ml", price: 149900, stock: 5 }]
                                }
                            ]
                        },
                        meta: { page: 1, limit: 12, total: 1, totalPages: 1 }
                    }
                });
            }
            return Promise.resolve({ data: { data: {} } });
        });

        render(
            <MemoryRouter initialEntries={["/shop"]}>
                <ShopPage />
            </MemoryRouter>
        );

        expect(await screen.findByText("Network failure")).toBeInTheDocument();
        expect(productAttempts).toBe(1);

        await user.click(screen.getByRole("button", { name: /^Retry$/i }));

        expect(await screen.findByText("Royal Oud")).toBeInTheDocument();
        expect(productAttempts).toBe(2);
    });
});
