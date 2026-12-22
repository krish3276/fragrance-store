import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import ProductDetailPage from "../pages/ProductDetailPage";
import API from "../api/api";

vi.mock("framer-motion", () => ({
    motion: new Proxy(
        {},
        {
            get: (_, tag) => {
                const Tag = tag;
                return ({ children, ...props }) => <Tag {...props}>{children}</Tag>;
            }
        }
    ),
    AnimatePresence: ({ children }) => children
}));

vi.mock("../api/api", () => ({
    default: {
        get: vi.fn(),
        post: vi.fn(),
        delete: vi.fn()
    },
    formatPaise: (p) => `₹${(Number(p || 0) / 100).toLocaleString("en-IN")}`
}));

vi.mock("../context/AuthContext", () => ({
    useAuth: () => ({ user: { _id: "u1", name: "Tester" } })
}));

const mockRefreshCart = vi.fn().mockResolvedValue(undefined);
const mockOpenDrawer = vi.fn();

vi.mock("../context/CartContext", () => ({
    useCart: () => ({ refreshCart: mockRefreshCart, openDrawer: mockOpenDrawer })
}));

vi.mock("../context/WishlistContext", () => ({
    useWishlist: () => ({ products: [], refreshWishlist: vi.fn() })
}));

describe("ProductDetailPage", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        API.get.mockImplementation((url) => {
            if (url === "/products/royal-oud") {
                return Promise.resolve({
                    data: {
                        data: {
                            product: {
                                _id: "p1",
                                name: "Royal Oud",
                                slug: "royal-oud",
                                description: "Rich woody extrait.",
                                fragranceFamily: "Woody",
                                gender: "Unisex",
                                category: { name: "Extrait de Parfum", slug: "extrait-de-parfum" },
                                collections: [],
                                images: ["https://res.cloudinary.com/demo/image/upload/v1/oud.jpg"],
                                variants: [
                                    { _id: "v50", size: "50ml", sku: "RO-50", price: 149900, stock: 5 },
                                    { _id: "v100", size: "100ml", sku: "RO-100", price: 249900, stock: 3 }
                                ]
                            },
                            avgRating: 4.8,
                            totalReviews: 12
                        }
                    }
                });
            }
            if (url.startsWith("/reviews/product/")) {
                return Promise.resolve({ data: { data: { reviews: [] } } });
            }
            if (url.startsWith("/products")) {
                return Promise.resolve({ data: { data: { products: [] } } });
            }
            return Promise.resolve({ data: { data: {} } });
        });
        API.post.mockResolvedValue({ data: { success: true } });
    });

    it("renders product details, switches variant price/SKU, and adds selected variant to bag", async () => {
        const user = userEvent.setup();
        render(
            <MemoryRouter initialEntries={["/product/royal-oud"]}>
                <Routes>
                    <Route path="/product/:slug" element={<ProductDetailPage />} />
                </Routes>
            </MemoryRouter>
        );

        expect(await screen.findByRole("heading", { name: "Royal Oud" })).toBeInTheDocument();
        expect(screen.getByText(/RO-50/i)).toBeInTheDocument();

        await user.click(screen.getByRole("button", { name: /100ml/i }));
        expect(screen.getByText(/RO-100/i)).toBeInTheDocument();

        await user.click(screen.getByRole("button", { name: /add to bag/i }));

        await waitFor(() => {
            expect(API.post).toHaveBeenCalledWith("/cart/items", {
                productId: "p1",
                variantId: "v100",
                quantity: 1
            });
            expect(mockRefreshCart).toHaveBeenCalled();
            expect(mockOpenDrawer).toHaveBeenCalled();
        });
    });
});
