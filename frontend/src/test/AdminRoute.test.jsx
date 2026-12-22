import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import AdminRoute from "../components/admin/AdminRoute";
import { useAuth } from "../context/AuthContext";

vi.mock("../context/AuthContext", () => ({
    useAuth: vi.fn()
}));

describe("AdminRoute", () => {
    it("shows loading state while session hydrates", () => {
        useAuth.mockReturnValue({ user: null, loading: true, logout: vi.fn() });
        render(
            <MemoryRouter initialEntries={["/admin/dashboard"]}>
                <AdminRoute>
                    <div>Secret Admin Panel</div>
                </AdminRoute>
            </MemoryRouter>
        );
        expect(screen.getByText(/Verifying Admin Session/i)).toBeInTheDocument();
    });

    it("redirects unauthenticated users to /admin/login", () => {
        useAuth.mockReturnValue({ user: null, loading: false, logout: vi.fn() });
        render(
            <MemoryRouter initialEntries={["/admin/dashboard"]}>
                <Routes>
                    <Route path="/admin/login" element={<div>Admin Login Page</div>} />
                    <Route
                        path="/admin/dashboard"
                        element={
                            <AdminRoute>
                                <div>Secret Admin Panel</div>
                            </AdminRoute>
                        }
                    />
                </Routes>
            </MemoryRouter>
        );
        expect(screen.getByText("Admin Login Page")).toBeInTheDocument();
    });

    it("blocks authenticated customer accounts from admin routes", () => {
        useAuth.mockReturnValue({
            user: { email: "buyer@gmail.com", role: "customer" },
            loading: false,
            logout: vi.fn()
        });
        render(
            <MemoryRouter initialEntries={["/admin/dashboard"]}>
                <AdminRoute>
                    <div>Secret Admin Panel</div>
                </AdminRoute>
            </MemoryRouter>
        );
        expect(screen.getByText("Administrator Access Required")).toBeInTheDocument();
        expect(screen.queryByText("Secret Admin Panel")).not.toBeInTheDocument();
    });

    it("renders protected content for authenticated admin users", () => {
        useAuth.mockReturnValue({
            user: { email: "admin@example.com", role: "admin" },
            loading: false,
            logout: vi.fn()
        });
        render(
            <MemoryRouter initialEntries={["/admin/dashboard"]}>
                <AdminRoute>
                    <div>Secret Admin Panel</div>
                </AdminRoute>
            </MemoryRouter>
        );
        expect(screen.getByText("Secret Admin Panel")).toBeInTheDocument();
    });
});
