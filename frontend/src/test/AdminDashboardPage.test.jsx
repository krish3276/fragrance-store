import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import AdminDashboardPage from "../pages/admin/AdminDashboardPage";
import API from "../api/api";

vi.mock("../api/api", () => ({
    default: {
        get: vi.fn()
    },
    formatPaise: (p) => `₹${(Number(p || 0) / 100).toLocaleString("en-IN")}`
}));

vi.mock("../context/AuthContext", () => ({
    useAuth: () => ({ logout: vi.fn() })
}));

describe("AdminDashboardPage", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("renders summary.avgOrderValue and applies awaiting-dispatch rule to count and Dispatch link", async () => {
        API.get.mockImplementation((url) => {
            if (url === "/admin/dashboard/stats") {
                return Promise.resolve({
                    data: {
                        data: {
                            grossCapturedRevenue: 250000,
                            totalRefunded: 0,
                            netRevenue: 250000,
                            nonInrAnomalies: [],
                            ordersByStatus: { Pending: 3, Delivered: 2 },
                            ordersAwaitingDispatch: 2,
                            totalCustomers: 2,
                            totalProducts: 5,
                            lowStockVariants: [],
                            recentOrders: [
                                {
                                    _id: "o1",
                                    orderNumber: "ORD-COD-PEND",
                                    user: { name: "A" },
                                    totalAmount: 100000,
                                    paymentMethod: "COD",
                                    paymentStatus: "Pending",
                                    orderStatus: "Pending"
                                },
                                {
                                    _id: "o2",
                                    orderNumber: "ORD-RZP-UNPAID",
                                    user: { name: "B" },
                                    totalAmount: 100000,
                                    paymentMethod: "Razorpay",
                                    paymentStatus: "Pending",
                                    orderStatus: "Pending"
                                },
                                {
                                    _id: "o3",
                                    orderNumber: "ORD-RZP-PAID",
                                    user: { name: "C" },
                                    totalAmount: 100000,
                                    paymentMethod: "Razorpay",
                                    paymentStatus: "Paid",
                                    orderStatus: "Pending"
                                }
                            ]
                        }
                    }
                });
            }
            if (url.startsWith("/admin/dashboard/analytics")) {
                return Promise.resolve({
                    data: {
                        data: {
                            summary: {
                                totalOrders: 2,
                                totalRevenue: 250000,
                                totalUnits: 2,
                                avgOrderValue: 125000
                            },
                            revenueTrend: [],
                            hotProducts: [],
                            paymentMethodSplit: [],
                            topCities: [],
                            customerSplit: {
                                newCustomers: { customers: 2, orders: 2, revenue: 250000 },
                                repeatCustomers: { customers: 0, orders: 0, revenue: 0 }
                            }
                        }
                    }
                });
            }
            return Promise.reject(new Error(`Unexpected URL: ${url}`));
        });

        render(
            <MemoryRouter>
                <AdminDashboardPage />
            </MemoryRouter>
        );

        expect(await screen.findByText("₹1,250")).toBeInTheDocument();
        expect(screen.getByText("2 awaiting dispatch")).toBeInTheDocument();

        const codRow = screen.getByText("ORD-COD-PEND").closest("tr");
        const rzpUnpaidRow = screen.getByText("ORD-RZP-UNPAID").closest("tr");
        const rzpPaidRow = screen.getByText("ORD-RZP-PAID").closest("tr");

        expect(within(codRow).getByRole("link", { name: "Dispatch" })).toBeInTheDocument();
        expect(within(rzpUnpaidRow).getByRole("link", { name: "Details" })).toBeInTheDocument();
        expect(within(rzpPaidRow).getByRole("link", { name: "Dispatch" })).toBeInTheDocument();
    });
});
