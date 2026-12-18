import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
    AlertTriangle,
    ChevronLeft,
    ChevronRight,
    Edit3,
    Plus,
    Power,
    RefreshCw,
    RotateCcw,
    Trash2
} from "lucide-react";
import API, { formatPaise } from "../../api/api";
import { useAuth } from "../../context/AuthContext";

export default function AdminCouponsPage() {
    const navigate = useNavigate();
    const { logout } = useAuth();

    const [coupons, setCoupons] = useState([]);
    const [meta, setMeta] = useState({ page: 1, limit: 10, total: 0, totalPages: 1 });
    const [statusFilter, setStatusFilter] = useState("");
    const [page, setPage] = useState(1);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [feedback, setFeedback] = useState({ type: "", text: "" });
    const [toggleTarget, setToggleTarget] = useState(null);
    const [toggling, setToggling] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState(null);
    const [deleting, setDeleting] = useState(false);

    const fetchCoupons = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const params = new URLSearchParams();
            params.set("page", String(page));
            params.set("limit", "10");
            if (statusFilter) params.set("isActive", statusFilter);

            const res = await API.get(`/admin/coupons?${params.toString()}`);
            setCoupons(res.data?.data?.coupons || []);
            setMeta(res.data?.meta || { page: 1, limit: 10, total: 0, totalPages: 1 });
        } catch (err) {
            if (err.response?.status === 401) {
                logout();
                navigate("/admin/login", { replace: true });
                return;
            }
            setError(err.response?.data?.message || "Failed to load coupons.");
        } finally {
            setLoading(false);
        }
    }, [page, statusFilter, logout, navigate]);

    useEffect(() => {
        fetchCoupons();
    }, [fetchCoupons]);

    const handleToggleConfirm = async () => {
        if (!toggleTarget || toggling) return;
        setToggling(true);
        setFeedback({ type: "", text: "" });
        const nextActive = !toggleTarget.isActive;
        try {
            await API.put(`/admin/coupons/${toggleTarget._id}`, { isActive: nextActive });
            setFeedback({
                type: "success",
                text: `Coupon "${toggleTarget.code}" ${
                    nextActive ? "activated" : "deactivated"
                }. Usage history preserved.`
            });
            setToggleTarget(null);
            await fetchCoupons();
        } catch (err) {
            setToggleTarget(null);
            setFeedback({
                type: "error",
                text: err.response?.data?.message || "Could not update coupon status."
            });
        } finally {
            setToggling(false);
        }
    };

    const handleDeleteConfirm = async () => {
        if (!deleteTarget || deleting) return;
        setDeleting(true);
        setFeedback({ type: "", text: "" });
        try {
            const wasUsed = (deleteTarget.usedCount ?? 0) > 0;
            await API.delete(`/admin/coupons/${deleteTarget._id}`);
            setFeedback({
                type: "success",
                text: wasUsed
                    ? `Coupon "${deleteTarget.code}" was used in past orders, so it was deactivated to preserve history.`
                    : `Coupon "${deleteTarget.code}" deleted permanently.`
            });
            setDeleteTarget(null);
            await fetchCoupons();
        } catch (err) {
            setDeleteTarget(null);
            setFeedback({
                type: "error",
                text: err.response?.data?.message || "Could not delete coupon."
            });
        } finally {
            setDeleting(false);
        }
    };

    const formatDiscount = (coupon) =>
        coupon.discountType === "percentage"
            ? `${coupon.discountValue}%`
            : formatPaise(coupon.discountValue);

    const [now] = useState(() => Date.now());

    return (
        <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-on-surface-variant tabular-nums">
                    Showing <strong className="text-on-surface">{coupons.length}</strong> of{" "}
                    <strong className="text-on-surface">{meta.total}</strong> coupons
                </div>
                <Link
                    to="/admin/coupons/new"
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-sm bg-charcoal text-on-charcoal hover:bg-primary hover:text-on-primary text-xs font-semibold uppercase tracking-[0.12em] transition-colors"
                >
                    <Plus className="w-4 h-4" />
                    <span>Add Coupon</span>
                </Link>
            </div>

            {feedback.text && (
                <div
                    role="alert"
                    className={`px-4 py-3 rounded-sm text-xs font-medium ${
                        feedback.type === "success"
                            ? "bg-emerald-50 border border-emerald-200 text-emerald-800"
                            : "bg-[#FEE2E2] border border-[#FCA5A5] text-[#991B1B]"
                    }`}
                >
                    {feedback.text}
                </div>
            )}

            {/* Filter Bar */}
            <div className="bg-surface-container-lowest border border-outline-variant/80 rounded-sm p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                    <select
                        value={statusFilter}
                        onChange={(e) => {
                            setStatusFilter(e.target.value);
                            setPage(1);
                        }}
                        aria-label="Filter by status"
                        className="px-3 py-2 rounded-sm bg-surface border border-outline-variant text-xs focus:outline-none focus:border-charcoal"
                    >
                        <option value="">All Statuses</option>
                        <option value="true">Active Only</option>
                        <option value="false">Inactive Only</option>
                    </select>

                    {statusFilter && (
                        <button
                            type="button"
                            onClick={() => {
                                setStatusFilter("");
                                setPage(1);
                            }}
                            className="inline-flex items-center gap-1 px-3 py-2 rounded-sm border border-outline-variant text-xs font-medium cursor-pointer"
                        >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Clear</span>
                        </button>
                    )}
                </div>

                <button
                    type="button"
                    onClick={fetchCoupons}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-sm border border-outline-variant text-xs font-semibold uppercase tracking-wider hover:border-charcoal cursor-pointer"
                >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Refresh</span>
                </button>
            </div>

            {loading ? (
                <div className="bg-surface-container-lowest border border-outline-variant/80 rounded-sm p-4 space-y-3">
                    {[0, 1, 2].map((n) => (
                        <div key={n} className="h-14 bg-surface-container-low rounded-sm animate-pulse" />
                    ))}
                </div>
            ) : error ? (
                <div className="bg-surface-container-lowest border border-outline-variant rounded-sm p-8 text-center">
                    <AlertTriangle className="w-7 h-7 text-[#991B1B] mx-auto mb-2" />
                    <p className="text-xs sm:text-sm text-on-surface-variant mb-4">{error}</p>
                    <button
                        type="button"
                        onClick={fetchCoupons}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-sm bg-charcoal text-on-charcoal text-xs font-semibold uppercase tracking-wider cursor-pointer"
                    >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Retry</span>
                    </button>
                </div>
            ) : coupons.length === 0 ? (
                <div className="bg-surface-container-lowest border border-outline-variant rounded-sm p-10 text-center space-y-3">
                    <p className="font-headline text-2xl font-semibold text-on-surface">
                        No coupons found
                    </p>
                    {statusFilter ? (
                        <button
                            type="button"
                            onClick={() => {
                                setStatusFilter("");
                                setPage(1);
                            }}
                            className="px-5 py-2 rounded-sm border border-outline-variant text-xs font-semibold uppercase tracking-wider cursor-pointer"
                        >
                            Clear Filters
                        </button>
                    ) : (
                        <Link
                            to="/admin/coupons/new"
                            className="inline-block px-5 py-2.5 rounded-sm bg-charcoal text-on-charcoal text-xs font-semibold uppercase tracking-wider"
                        >
                            Create First Coupon
                        </Link>
                    )}
                </div>
            ) : (
                <>
                    {/* Desktop Table */}
                    <div className="hidden md:block bg-surface-container-lowest border border-outline-variant/80 rounded-sm overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="border-b border-outline-variant/70 text-[10px] font-label font-semibold uppercase tracking-[0.14em] text-on-surface-variant bg-surface-container-low/60">
                                    <th className="py-3 px-4">Code</th>
                                    <th className="py-3 px-4">Discount</th>
                                    <th className="py-3 px-4">Min Order / Cap</th>
                                    <th className="py-3 px-4">Usage</th>
                                    <th className="py-3 px-4">Validity</th>
                                    <th className="py-3 px-4">Status</th>
                                    <th className="py-3 px-4 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-outline-variant/50 text-xs">
                                {coupons.map((coupon) => {
                                    const isExpired = new Date(coupon.expiryDate).getTime() <= now;
                                    return (
                                        <tr key={coupon._id} className="hover:bg-surface/60">
                                            <td className="py-3 px-4">
                                                <span className="font-mono font-bold text-on-surface">
                                                    {coupon.code}
                                                </span>
                                                <span className="block text-[10px] uppercase tracking-wider text-on-surface-variant">
                                                    {coupon.discountType}
                                                </span>
                                            </td>
                                            <td className="py-3 px-4 font-semibold text-on-surface tabular-nums">
                                                {formatDiscount(coupon)}
                                            </td>
                                            <td className="py-3 px-4 text-on-surface-variant tabular-nums">
                                                <span>Min: {formatPaise(coupon.minimumOrderAmount || 0)}</span>
                                                <span className="block text-[11px]">
                                                    Cap:{" "}
                                                    {coupon.maxDiscount != null
                                                        ? formatPaise(coupon.maxDiscount)
                                                        : "None"}
                                                </span>
                                            </td>
                                            <td className="py-3 px-4 tabular-nums text-on-surface">
                                                <span>
                                                    {coupon.usedCount ?? 0} /{" "}
                                                    {coupon.usageLimit != null ? coupon.usageLimit : "∞"}
                                                </span>
                                                <span className="block text-[11px] text-on-surface-variant">
                                                    Per user:{" "}
                                                    {coupon.perUserLimit != null ? coupon.perUserLimit : "∞"}
                                                </span>
                                            </td>
                                            <td className="py-3 px-4 text-on-surface-variant whitespace-nowrap">
                                                <span>
                                                    {new Date(coupon.startDate).toLocaleDateString("en-IN", {
                                                        day: "2-digit",
                                                        month: "short",
                                                        year: "numeric"
                                                    })}
                                                </span>
                                                <span className="block text-[11px]">
                                                    to{" "}
                                                    {new Date(coupon.expiryDate).toLocaleDateString("en-IN", {
                                                        day: "2-digit",
                                                        month: "short",
                                                        year: "numeric"
                                                    })}
                                                </span>
                                            </td>
                                            <td className="py-3 px-4 whitespace-nowrap">
                                                <div className="flex flex-col items-start gap-1">
                                                    <span
                                                        className={`inline-block px-2 py-0.5 rounded-[2px] border text-[10px] font-semibold uppercase tracking-wider ${
                                                            coupon.isActive
                                                                ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                                                : "bg-stone-100 text-stone-600 border-stone-300"
                                                        }`}
                                                    >
                                                        {coupon.isActive ? "Active" : "Inactive"}
                                                    </span>
                                                    {isExpired && (
                                                        <span className="text-[10px] font-semibold text-[#991B1B]">
                                                            Expired
                                                        </span>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="py-3 px-4 text-right whitespace-nowrap">
                                                <div className="inline-flex items-center gap-2">
                                                    <Link
                                                        to={`/admin/coupons/${coupon._id}/edit`}
                                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm border border-outline-variant hover:border-charcoal text-[11px] font-semibold text-on-surface"
                                                    >
                                                        <Edit3 className="w-3 h-3" />
                                                        <span>Edit</span>
                                                    </Link>
                                                    <button
                                                        type="button"
                                                        onClick={() => setToggleTarget(coupon)}
                                                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm border text-[11px] font-semibold cursor-pointer ${
                                                            coupon.isActive
                                                                ? "border-red-200 text-[#991B1B] hover:bg-red-50"
                                                                : "border-emerald-200 text-emerald-800 hover:bg-emerald-50"
                                                        }`}
                                                    >
                                                        <Power className="w-3 h-3" />
                                                        <span>
                                                            {coupon.isActive ? "Deactivate" : "Activate"}
                                                        </span>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setDeleteTarget(coupon)}
                                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm border border-red-200 text-[#991B1B] hover:bg-red-50 text-[11px] font-semibold cursor-pointer"
                                                    >
                                                        <Trash2 className="w-3 h-3" />
                                                        <span>Delete</span>
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>

                    {/* Mobile Cards */}
                    <div className="md:hidden space-y-3">
                        {coupons.map((coupon) => (
                            <div
                                key={coupon._id}
                                className="bg-surface-container-lowest border border-outline-variant/80 rounded-sm p-4 space-y-3"
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <div>
                                        <p className="font-mono text-sm font-bold text-on-surface">
                                            {coupon.code}
                                        </p>
                                        <p className="text-xs text-on-surface-variant">
                                            {formatDiscount(coupon)} ({coupon.discountType}) • Min{" "}
                                            {formatPaise(coupon.minimumOrderAmount || 0)}
                                        </p>
                                    </div>
                                    <span
                                        className={`px-2 py-0.5 rounded-[2px] border text-[10px] font-semibold uppercase ${
                                            coupon.isActive
                                                ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                                : "bg-stone-100 text-stone-600 border-stone-300"
                                        }`}
                                    >
                                        {coupon.isActive ? "Active" : "Inactive"}
                                    </span>
                                </div>

                                <p className="text-xs text-on-surface-variant tabular-nums">
                                    Used: {coupon.usedCount ?? 0} /{" "}
                                    {coupon.usageLimit != null ? coupon.usageLimit : "∞"} • Expires{" "}
                                    {new Date(coupon.expiryDate).toLocaleDateString("en-IN")}
                                </p>

                                <div className="flex gap-2 pt-2 border-t border-outline-variant/50">
                                    <Link
                                        to={`/admin/coupons/${coupon._id}/edit`}
                                        className="flex-1 py-2 rounded-sm border border-outline-variant text-center text-xs font-semibold text-on-surface"
                                    >
                                        Edit
                                    </Link>
                                    <button
                                        type="button"
                                        onClick={() => setToggleTarget(coupon)}
                                        className={`flex-1 py-2 rounded-sm border text-xs font-semibold cursor-pointer ${
                                            coupon.isActive
                                                ? "border-red-200 text-[#991B1B]"
                                                : "border-emerald-200 text-emerald-800"
                                        }`}
                                    >
                                        {coupon.isActive ? "Deactivate" : "Activate"}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setDeleteTarget(coupon)}
                                        className="px-3 py-2 rounded-sm border border-red-200 text-[#991B1B] text-xs font-semibold cursor-pointer inline-flex items-center justify-center gap-1"
                                    >
                                        <Trash2 className="w-3.5 h-3.5" />
                                        <span>Delete</span>
                                    </button>
                                </div>
                            </div>
                        ))}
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
                                    disabled={page <= 1}
                                    onClick={() => setPage((p) => p - 1)}
                                    className="p-2 rounded-sm border border-outline-variant bg-surface-container-lowest disabled:opacity-40 cursor-pointer"
                                    aria-label="Previous page"
                                >
                                    <ChevronLeft className="w-4 h-4" />
                                </button>
                                <button
                                    type="button"
                                    disabled={page >= meta.totalPages}
                                    onClick={() => setPage((p) => p + 1)}
                                    className="p-2 rounded-sm border border-outline-variant bg-surface-container-lowest disabled:opacity-40 cursor-pointer"
                                    aria-label="Next page"
                                >
                                    <ChevronRight className="w-4 h-4" />
                                </button>
                            </div>
                        </div>
                    )}
                </>
            )}

            {/* Activation / Deactivation Confirmation Modal */}
            {toggleTarget && (
                <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
                    <div
                        onClick={() => setToggleTarget(null)}
                        className="fixed inset-0 bg-charcoal/50 backdrop-blur-xs"
                    />
                    <div className="relative z-10 max-w-md w-full bg-surface-container-lowest border border-outline-variant rounded-sm p-6 space-y-4 shadow-xl">
                        <h3 className="font-headline text-xl font-semibold text-on-surface">
                            {toggleTarget.isActive ? "Deactivate" : "Activate"} Coupon &ldquo;
                            {toggleTarget.code}&rdquo;?
                        </h3>
                        <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
                            {toggleTarget.isActive
                                ? "Deactivating stops customers from applying this coupon at checkout while preserving all usage history and existing orders."
                                : "Activating allows eligible customers to apply this coupon during checkout within its validity dates."}
                        </p>
                        <div className="flex items-center justify-end gap-3 pt-2">
                            <button
                                type="button"
                                onClick={() => setToggleTarget(null)}
                                className="px-4 py-2 rounded-sm border border-outline-variant text-xs font-semibold uppercase tracking-wider cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                disabled={toggling}
                                onClick={handleToggleConfirm}
                                className={`px-4 py-2 rounded-sm text-white text-xs font-semibold uppercase tracking-wider cursor-pointer disabled:opacity-50 ${
                                    toggleTarget.isActive ? "bg-[#991B1B]" : "bg-[#0F3D33]"
                                }`}
                            >
                                {toggling
                                    ? "Updating..."
                                    : toggleTarget.isActive
                                      ? "Confirm Deactivate"
                                      : "Confirm Activate"}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Delete Confirmation Modal */}
            {deleteTarget && (
                <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
                    <div
                        onClick={() => !deleting && setDeleteTarget(null)}
                        className="fixed inset-0 bg-charcoal/50 backdrop-blur-xs"
                    />
                    <div className="relative z-10 max-w-md w-full bg-surface-container-lowest border border-outline-variant rounded-sm p-6 space-y-4 shadow-xl">
                        <h3 className="font-headline text-xl font-semibold text-on-surface">
                            Delete Coupon &ldquo;{deleteTarget.code}&rdquo;?
                        </h3>
                        <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
                            {(deleteTarget.usedCount ?? 0) > 0
                                ? `This coupon has already been used ${deleteTarget.usedCount} time(s), so deleting will deactivate it while preserving order and usage history.`
                                : "This coupon has never been used and will be permanently removed."}
                        </p>
                        <div className="flex items-center justify-end gap-3 pt-2">
                            <button
                                type="button"
                                disabled={deleting}
                                onClick={() => setDeleteTarget(null)}
                                className="px-4 py-2 rounded-sm border border-outline-variant text-xs font-semibold uppercase tracking-wider cursor-pointer disabled:opacity-40"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                disabled={deleting}
                                onClick={handleDeleteConfirm}
                                className="px-4 py-2 rounded-sm bg-[#991B1B] text-white text-xs font-semibold uppercase tracking-wider cursor-pointer disabled:opacity-50"
                            >
                                {deleting ? "Deleting..." : "Confirm Delete"}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
