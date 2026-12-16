import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
    AlertTriangle,
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    Eye,
    Power,
    RefreshCw,
    Search,
    Users,
    X
} from "lucide-react";
import API from "../../api/api";
import { useAuth } from "../../context/AuthContext";

const formatDate = (iso) => {
    if (!iso) return "—";
    return new Date(iso).toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric"
    });
};

export default function AdminCustomersPage() {
    const navigate = useNavigate();
    const { user: currentUser, logout } = useAuth();

    const [users, setUsers] = useState([]);
    const [meta, setMeta] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const [searchInput, setSearchInput] = useState("");
    const [searchQuery, setSearchQuery] = useState("");
    const [roleFilter, setRoleFilter] = useState("");
    const [statusFilter, setStatusFilter] = useState("");
    const [page, setPage] = useState(1);

    const [confirmTarget, setConfirmTarget] = useState(null);
    const [actionLoadingId, setActionLoadingId] = useState("");
    const [feedback, setFeedback] = useState({ type: "", text: "" });

    const fetchUsers = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const params = new URLSearchParams({
                page: String(page),
                limit: "20"
            });
            if (searchQuery.trim()) params.set("search", searchQuery.trim());
            if (roleFilter) params.set("role", roleFilter);
            if (statusFilter !== "") params.set("isActive", statusFilter);

            const res = await API.get(`/admin/users?${params.toString()}`);
            setUsers(res.data?.data?.users || []);
            setMeta(res.data?.meta || { page: 1, limit: 20, total: 0, totalPages: 1 });
        } catch (err) {
            if (err.response?.status === 401) {
                logout();
                navigate("/admin/login", { replace: true });
                return;
            }
            setError(err.response?.data?.message || "Failed to load customers.");
        } finally {
            setLoading(false);
        }
    }, [page, searchQuery, roleFilter, statusFilter, logout, navigate]);

    useEffect(() => {
        fetchUsers();
    }, [fetchUsers]);

    const handleSearchSubmit = (e) => {
        e.preventDefault();
        setPage(1);
        setSearchQuery(searchInput);
    };

    const handleClearFilters = () => {
        setSearchInput("");
        setSearchQuery("");
        setRoleFilter("");
        setStatusFilter("");
        setPage(1);
    };

    const handleToggleStatus = async () => {
        if (!confirmTarget || actionLoadingId) return;
        const nextIsActive = !confirmTarget.isActive;
        setActionLoadingId(confirmTarget._id);
        setFeedback({ type: "", text: "" });

        try {
            const res = await API.patch(`/admin/users/${confirmTarget._id}/status`, {
                isActive: nextIsActive
            });
            setConfirmTarget(null);
            setFeedback({
                type: "success",
                text: res.data?.message || `Account ${nextIsActive ? "activated" : "deactivated"}.`
            });
            await fetchUsers();
        } catch (err) {
            if (err.response?.status === 401) {
                logout();
                navigate("/admin/login", { replace: true });
                return;
            }
            setFeedback({
                type: "error",
                text: err.response?.data?.message || "Failed to update account status."
            });
            setConfirmTarget(null);
        } finally {
            setActionLoadingId("");
        }
    };

    const hasActiveFilters = Boolean(searchQuery || roleFilter || statusFilter !== "");

    return (
        <div className="space-y-5">
            {/* Top summary & filters */}
            <div className="bg-surface-container-lowest border border-outline-variant rounded-sm p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs text-on-surface-variant">
                        Showing <span className="font-semibold text-on-surface">{users.length}</span> of{" "}
                        <span className="font-semibold text-on-surface">{meta.total}</span> registered accounts
                    </p>
                    <button
                        type="button"
                        onClick={fetchUsers}
                        disabled={loading}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-outline-variant hover:border-charcoal text-xs font-semibold uppercase tracking-wider cursor-pointer disabled:opacity-50"
                    >
                        <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
                        <span>Refresh</span>
                    </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                    <form onSubmit={handleSearchSubmit} className="md:col-span-6 flex gap-2">
                        <div className="relative flex-1">
                            <Search className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                                type="text"
                                value={searchInput}
                                onChange={(e) => setSearchInput(e.target.value)}
                                placeholder="Search by name, email, or phone..."
                                className="w-full pl-9 pr-8 py-2 rounded-sm bg-surface border border-outline-variant text-sm focus:outline-none focus:border-charcoal"
                            />
                            {searchInput && (
                                <button
                                    type="button"
                                    aria-label="Clear search"
                                    onClick={() => {
                                        setSearchInput("");
                                        setSearchQuery("");
                                        setPage(1);
                                    }}
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface cursor-pointer"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </button>
                            )}
                        </div>
                        <button
                            type="submit"
                            className="px-4 py-2 rounded-sm bg-charcoal text-on-charcoal hover:bg-primary hover:text-on-primary text-xs font-semibold uppercase tracking-wider cursor-pointer"
                        >
                            Search
                        </button>
                    </form>

                    <div className="md:col-span-3">
                        <select
                            aria-label="Filter by role"
                            value={roleFilter}
                            onChange={(e) => {
                                setRoleFilter(e.target.value);
                                setPage(1);
                            }}
                            className="w-full px-3 py-2 rounded-sm bg-surface border border-outline-variant text-sm focus:outline-none focus:border-charcoal"
                        >
                            <option value="">All Roles</option>
                            <option value="customer">Customer</option>
                            <option value="admin">Admin</option>
                        </select>
                    </div>

                    <div className="md:col-span-3 flex gap-2">
                        <select
                            aria-label="Filter by account status"
                            value={statusFilter}
                            onChange={(e) => {
                                setStatusFilter(e.target.value);
                                setPage(1);
                            }}
                            className="w-full px-3 py-2 rounded-sm bg-surface border border-outline-variant text-sm focus:outline-none focus:border-charcoal"
                        >
                            <option value="">All Statuses</option>
                            <option value="true">Active</option>
                            <option value="false">Deactivated</option>
                        </select>

                        {hasActiveFilters && (
                            <button
                                type="button"
                                onClick={handleClearFilters}
                                className="px-3 py-2 rounded-sm border border-outline-variant hover:border-charcoal text-xs font-semibold uppercase tracking-wider shrink-0 cursor-pointer"
                            >
                                Clear
                            </button>
                        )}
                    </div>
                </div>
            </div>

            {feedback.text && (
                <div
                    role="alert"
                    className={`px-4 py-3 rounded-sm border text-xs flex items-center gap-2 ${
                        feedback.type === "success"
                            ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                            : "bg-red-50 border-red-200 text-[#991B1B]"
                    }`}
                >
                    {feedback.type === "success" ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                    )}
                    <span>{feedback.text}</span>
                </div>
            )}

            {/* Table / Empty / Error / Skeleton */}
            {loading ? (
                <div className="bg-surface-container-lowest border border-outline-variant rounded-sm p-4 space-y-3">
                    {[0, 1, 2, 3, 4].map((i) => (
                        <div key={i} className="h-12 bg-surface-container-low rounded-sm animate-pulse" />
                    ))}
                </div>
            ) : error ? (
                <div className="bg-surface-container-lowest border border-red-200 rounded-sm p-8 text-center space-y-3">
                    <AlertTriangle className="w-8 h-8 text-[#991B1B] mx-auto" />
                    <h2 className="font-headline text-xl font-semibold text-on-surface">
                        Could Not Load Customers
                    </h2>
                    <p className="text-sm text-on-surface-variant">{error}</p>
                    <button
                        type="button"
                        onClick={fetchUsers}
                        className="px-5 py-2 rounded-sm bg-charcoal text-on-charcoal hover:bg-primary text-xs font-semibold uppercase tracking-wider cursor-pointer"
                    >
                        Retry
                    </button>
                </div>
            ) : users.length === 0 ? (
                <div className="bg-surface-container-lowest border border-outline-variant rounded-sm p-10 text-center space-y-3">
                    <Users className="w-9 h-9 text-on-surface-variant mx-auto" />
                    <h2 className="font-headline text-xl font-semibold text-on-surface">
                        No Accounts Found
                    </h2>
                    <p className="text-sm text-on-surface-variant">
                        {hasActiveFilters
                            ? "No accounts match the selected filters."
                            : "No registered accounts exist yet."}
                    </p>
                    {hasActiveFilters && (
                        <button
                            type="button"
                            onClick={handleClearFilters}
                            className="px-4 py-2 rounded-sm border border-outline-variant hover:border-charcoal text-xs font-semibold uppercase tracking-wider cursor-pointer"
                        >
                            Clear Filters
                        </button>
                    )}
                </div>
            ) : (
                <>
                    {/* Desktop table */}
                    <div className="hidden lg:block bg-surface-container-lowest border border-outline-variant rounded-sm overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="border-b border-outline-variant bg-surface-container-low/60 text-[11px] font-label font-semibold uppercase tracking-[0.14em] text-on-surface-variant">
                                    <th className="py-3 px-4">Customer</th>
                                    <th className="py-3 px-4">Phone</th>
                                    <th className="py-3 px-4">Role</th>
                                    <th className="py-3 px-4">Saved Addresses</th>
                                    <th className="py-3 px-4">Joined</th>
                                    <th className="py-3 px-4">Status</th>
                                    <th className="py-3 px-4 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-outline-variant/60 text-sm">
                                {users.map((u) => {
                                    const isSelf = String(u._id) === String(currentUser?._id);
                                    const busy = actionLoadingId === u._id;
                                    return (
                                        <tr key={u._id} className="hover:bg-surface-container-low/30">
                                            <td className="py-3.5 px-4">
                                                <p className="font-semibold text-on-surface">{u.name}</p>
                                                <p className="text-xs text-on-surface-variant">{u.email}</p>
                                            </td>
                                            <td className="py-3.5 px-4 text-xs text-on-surface-variant tabular-nums">
                                                {u.phone || "—"}
                                            </td>
                                            <td className="py-3.5 px-4">
                                                <span
                                                    className={`inline-block px-2 py-0.5 rounded-[2px] border text-[10px] font-semibold uppercase tracking-wider ${
                                                        u.role === "admin"
                                                            ? "bg-amber-50 text-amber-900 border-amber-200"
                                                            : "bg-stone-100 text-stone-700 border-stone-300"
                                                    }`}
                                                >
                                                    {u.role}
                                                </span>
                                            </td>
                                            <td className="py-3.5 px-4 text-xs text-on-surface-variant tabular-nums">
                                                {u.addresses?.length || 0}
                                            </td>
                                            <td className="py-3.5 px-4 text-xs text-on-surface-variant tabular-nums">
                                                {formatDate(u.createdAt)}
                                            </td>
                                            <td className="py-3.5 px-4">
                                                <span
                                                    className={`inline-block px-2 py-0.5 rounded-[2px] border text-[10px] font-semibold uppercase tracking-wider ${
                                                        u.isActive
                                                            ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                                            : "bg-red-50 text-[#991B1B] border-red-200"
                                                    }`}
                                                >
                                                    {u.isActive ? "Active" : "Deactivated"}
                                                </span>
                                            </td>
                                            <td className="py-3.5 px-4 text-right">
                                                <div className="inline-flex items-center gap-2">
                                                    <Link
                                                        to={`/admin/customers/${u._id}`}
                                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm border border-outline-variant hover:border-charcoal text-xs font-semibold"
                                                    >
                                                        <Eye className="w-3.5 h-3.5" />
                                                        <span>View</span>
                                                    </Link>
                                                    <button
                                                        type="button"
                                                        disabled={isSelf || busy}
                                                        title={
                                                            isSelf
                                                                ? "You cannot deactivate your own active session"
                                                                : u.isActive
                                                                  ? "Deactivate account"
                                                                  : "Activate account"
                                                        }
                                                        onClick={() => setConfirmTarget(u)}
                                                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm border text-xs font-semibold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                                                            u.isActive
                                                                ? "border-red-200 text-[#991B1B] hover:bg-red-50"
                                                                : "border-emerald-200 text-emerald-800 hover:bg-emerald-50"
                                                        }`}
                                                    >
                                                        <Power className="w-3.5 h-3.5" />
                                                        <span>
                                                            {isSelf
                                                                ? "Current"
                                                                : u.isActive
                                                                  ? "Deactivate"
                                                                  : "Activate"}
                                                        </span>
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>

                    {/* Mobile / Tablet cards */}
                    <div className="lg:hidden space-y-3">
                        {users.map((u) => {
                            const isSelf = String(u._id) === String(currentUser?._id);
                            const busy = actionLoadingId === u._id;
                            return (
                                <div
                                    key={u._id}
                                    className="bg-surface-container-lowest border border-outline-variant rounded-sm p-4 space-y-3"
                                >
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            <p className="font-semibold text-on-surface truncate">{u.name}</p>
                                            <p className="text-xs text-on-surface-variant truncate">{u.email}</p>
                                            <p className="text-xs text-on-surface-variant mt-0.5">
                                                {u.phone || "No phone"} • Joined {formatDate(u.createdAt)}
                                            </p>
                                        </div>
                                        <span
                                            className={`shrink-0 px-2 py-0.5 rounded-[2px] border text-[10px] font-semibold uppercase ${
                                                u.isActive
                                                    ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                                    : "bg-red-50 text-[#991B1B] border-red-200"
                                            }`}
                                        >
                                            {u.isActive ? "Active" : "Deactivated"}
                                        </span>
                                    </div>

                                    <div className="flex items-center justify-between pt-2 border-t border-outline-variant/60">
                                        <span className="text-[11px] font-semibold uppercase text-on-surface-variant">
                                            {u.role} • {u.addresses?.length || 0} address(es)
                                        </span>
                                        <div className="flex items-center gap-2">
                                            <Link
                                                to={`/admin/customers/${u._id}`}
                                                className="px-3 py-1.5 rounded-sm border border-outline-variant text-xs font-semibold"
                                            >
                                                View
                                            </Link>
                                            <button
                                                type="button"
                                                disabled={isSelf || busy}
                                                onClick={() => setConfirmTarget(u)}
                                                className={`px-3 py-1.5 rounded-sm border text-xs font-semibold cursor-pointer disabled:opacity-45 ${
                                                    u.isActive
                                                        ? "border-red-200 text-[#991B1B]"
                                                        : "border-emerald-200 text-emerald-800"
                                                }`}
                                            >
                                                {isSelf ? "Current" : u.isActive ? "Deactivate" : "Activate"}
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    {/* Pagination */}
                    {meta.totalPages > 1 && (
                        <div className="flex items-center justify-between pt-2">
                            <span className="text-xs text-on-surface-variant">
                                Page {meta.page} of {meta.totalPages}
                            </span>
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    disabled={meta.page <= 1}
                                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-sm border border-outline-variant disabled:opacity-40 text-xs font-semibold cursor-pointer"
                                >
                                    <ChevronLeft className="w-3.5 h-3.5" />
                                    <span>Previous</span>
                                </button>
                                <button
                                    type="button"
                                    disabled={meta.page >= meta.totalPages}
                                    onClick={() => setPage((p) => p + 1)}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-sm border border-outline-variant disabled:opacity-40 text-xs font-semibold cursor-pointer"
                                >
                                    <span>Next</span>
                                    <ChevronRight className="w-3.5 h-3.5" />
                                </button>
                            </div>
                        </div>
                    )}
                </>
            )}

            {/* Confirmation Modal */}
            {confirmTarget && (
                <div className="fixed inset-0 z-50 bg-charcoal/55 flex items-center justify-center p-4">
                    <div className="bg-surface-container-lowest border border-outline-variant rounded-sm max-w-md w-full p-6 space-y-4 shadow-xl">
                        <h3 className="font-headline text-xl font-semibold text-on-surface">
                            {confirmTarget.isActive ? "Deactivate Account?" : "Activate Account?"}
                        </h3>
                        <p className="text-sm text-on-surface-variant leading-relaxed">
                            {confirmTarget.isActive ? (
                                <>
                                    Deactivating <strong>{confirmTarget.name}</strong> ({confirmTarget.email})
                                    will immediately invalidate their active session and prevent them from
                                    signing in until reactivated.
                                </>
                            ) : (
                                <>
                                    Activating <strong>{confirmTarget.name}</strong> ({confirmTarget.email})
                                    will restore their ability to sign in and place orders.
                                </>
                            )}
                        </p>
                        <div className="flex items-center justify-end gap-3 pt-2">
                            <button
                                type="button"
                                disabled={Boolean(actionLoadingId)}
                                onClick={() => setConfirmTarget(null)}
                                className="px-4 py-2 rounded-sm border border-outline-variant text-xs font-semibold uppercase tracking-wider cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                disabled={Boolean(actionLoadingId)}
                                onClick={handleToggleStatus}
                                className={`px-4 py-2 rounded-sm text-xs font-semibold uppercase tracking-wider text-white cursor-pointer disabled:opacity-50 ${
                                    confirmTarget.isActive
                                        ? "bg-[#991B1B] hover:bg-red-900"
                                        : "bg-emerald-800 hover:bg-emerald-900"
                                }`}
                            >
                                {actionLoadingId
                                    ? "Updating..."
                                    : confirmTarget.isActive
                                      ? "Confirm Deactivate"
                                      : "Confirm Activate"}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
