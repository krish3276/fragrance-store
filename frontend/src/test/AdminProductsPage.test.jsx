import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import AdminProductsPage from "../pages/admin/AdminProductsPage";
import API from "../api/api";

vi.mock("../api/api", () => ({
    default: {
        get: vi.fn(),
        delete: vi.fn(),
        put: vi.fn()
    },
    formatPaise: (p) => `₹${(Number(p || 0) / 100).toLocaleString("en-IN")}`
}));

vi.mock("../context/AuthContext", () => ({
    useAuth: () => ({ logout: vi.fn() })
}));

describe("REL-BE-03: AdminProductsPage category filter failure & retry", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("shows non-blocking warning when categories fail, keeps product list visible, and clears warning on retry", async () => {
        let failCategories = true;

        API.get.mockImplementation((url) => {
            if (url === "/admin/categories") {
                if (failCategories) {
                    return Promise.reject(new Error("Category service down"));
                }
                return Promise.resolve({
                    data: { data: { categories: [{ _id: "c1", name: "Eau de Parfum" }] } }
                });
            }
            if (url.startsWith("/admin/products")) {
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
                                    isActive: true,
                                    variants: [{ _id: "v1", size: "50ml", sku: "RO-50", price: 149900, stock: 5 }]
                                }
                            ]
                        },
                        meta: { page: 1, limit: 10, total: 1, totalPages: 1 }
                    }
                });
            }
            return Promise.resolve({ data: { data: {} } });
        });

        render(
            <MemoryRouter>
                <AdminProductsPage />
            </MemoryRouter>
        );

        expect(
            await screen.findByText(/Unable to load category filter options\. Product listing remains available\./i)
        ).toBeInTheDocument();
        expect(screen.getAllByText("Royal Oud").length).toBeGreaterThanOrEqual(1);

        failCategories = false;
        const user = userEvent.setup();
        await user.click(screen.getByRole("button", { name: /Retry Categories/i }));

        await waitFor(() => {
            expect(
                screen.queryByText(/Unable to load category filter options\./i)
            ).not.toBeInTheDocument();
        });
        expect(screen.getByRole("option", { name: "Eau de Parfum" })).toBeInTheDocument();
    });
});
