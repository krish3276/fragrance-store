import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
    AlertTriangle,
    Edit3,
    Plus,
    Power,
    RefreshCw,
    RotateCcw,
    Search,
    X
} from "lucide-react";
import API from "../../api/api";
import { useAuth } from "../../context/AuthContext";

export default function AdminCollectionsPage() {
    const navigate = useNavigate();
    const { logout } = useAuth();

    const [collections, setCollections] = useState([]);
    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState("");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [feedback, setFeedback] = useState({ type: "", text: "" });
    const [deactivateTarget, setDeactivateTarget] = useState(null);
    const [togglingId, setTogglingId] = useState("");

    const fetchCollections = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const res = await API.get("/admin/collections");
            setCollections(res.data?.data?.collections || []);
        } catch (err) {
            if (err.response?.status === 401) {
                logout();
                navigate("/admin/login", { replace: true });
                return;
            }
            setError(err.response?.data?.message || "Failed to load collections.");
        } finally {
            setLoading(false);
        }
    }, [logout, navigate]);

    useEffect(() => {
        fetchCollections();
    }, [fetchCollections]);

    const filteredCollections = useMemo(() => {
        const q = search.trim().toLowerCase();
        return collections.filter((col) => {
            if (statusFilter === "true" && !col.isActive) return false;
            if (statusFilter === "false" && col.isActive) return false;
            if (q) {
                const hay = `${col.name} ${col.slug} ${col.description || ""}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });
    }, [collections, search, statusFilter]);

    const handleDeactivateConfirm = async () => {
        if (!deactivateTarget || togglingId) return;
        setTogglingId(deactivateTarget._id);
        setFeedback({ type: "", text: "" });
        try {
            await API.delete(`/admin/collections/${deactivateTarget._id}`);
            setFeedback({
                type: "success",
                text: `Collection "${deactivateTarget.name}" has been soft-deactivated. Existing product references are preserved.`
            });
            setDeactivateTarget(null);
            await fetchCollections();
        } catch (err) {
            setDeactivateTarget(null);
            setFeedback({
                type: "error",
                text: err.response?.data?.message || "Could not deactivate collection."
            });
        } finally {
            setTogglingId("");
        }
    };

    const handleReactivate = async (col) => {
        if (togglingId) return;
        setTogglingId(col._id);
        setFeedback({ type: "", text: "" });
        try {
            await API.put(`/admin/collections/${col._id}`, { isActive: true });
            setFeedback({
                type: "success",
                text: `Collection "${col.name}" has been reactivated.`
            });
            await fetchCollections();
        } catch (err) {
            setFeedback({
                type: "error",
                text: err.response?.data?.message || "Could not reactivate collection."
            });
        } finally {
            setTogglingId("");
        }
    };

    const hasFilters = Boolean(search || statusFilter);

    return (
        <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-on-surface-variant tabular-nums">
                    Showing <strong className="text-on-surface">{filteredCollections.length}</strong>{" "}
                    of <strong className="text-on-surface">{collections.length}</strong> collections
                </div>
                <Link
                    to="/admin/collections/new"
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-sm bg-charcoal text-on-charcoal hover:bg-primary hover:text-on-primary text-xs font-semibold uppercase tracking-[0.12em] transition-colors"
                >
                    <Plus className="w-4 h-4" />
                    <span>Add Collection</span>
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

            {/* Search & Filter */}
            <div className="bg-surface-container-lowest border border-outline-variant/80 rounded-sm p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="relative flex-1">
                    <Search className="w-4 h-4 text-outline absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search collections by name, slug, or description..."
                        className="w-full pl-9 pr-9 py-2 rounded-sm bg-surface border border-outline-variant text-xs sm:text-sm focus:outline-none focus:border-charcoal"
                    />
                    {search && (
                        <button
                            type="button"
                            onClick={() => setSearch("")}
                            aria-label="Clear search"
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface cursor-pointer"
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>
                    )}
                </div>

                <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    aria-label="Filter by status"
                    className="px-3 py-2 rounded-sm bg-surface border border-outline-variant text-xs focus:outline-none focus:border-charcoal"
                >
                    <option value="">All Statuses</option>
                    <option value="true">Active Only</option>
                    <option value="false">Inactive Only</option>
                </select>

                {hasFilters && (
                    <button
                        type="button"
                        onClick={() => {
                            setSearch("");
                            setStatusFilter("");
                        }}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-sm border border-outline-variant text-xs font-medium cursor-pointer"
                    >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Clear</span>
                    </button>
                )}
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
                        onClick={fetchCollections}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-sm bg-charcoal text-on-charcoal text-xs font-semibold uppercase tracking-wider cursor-pointer"
                    >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Retry</span>
                    </button>
                </div>
            ) : filteredCollections.length === 0 ? (
                <div className="bg-surface-container-lowest border border-outline-variant rounded-sm p-10 text-center space-y-3">
                    <p className="font-headline text-2xl font-semibold text-on-surface">
                        No collections found
                    </p>
                    {hasFilters && (
                        <button
                            type="button"
                            onClick={() => {
                                setSearch("");
                                setStatusFilter("");
                            }}
                            className="px-5 py-2 rounded-sm border border-outline-variant text-xs font-semibold uppercase tracking-wider cursor-pointer"
                        >
                            Clear Filters
                        </button>
                    )}
                </div>
            ) : (
                <>
                    {/* Desktop Table */}
                    <div className="hidden md:block bg-surface-container-lowest border border-outline-variant/80 rounded-sm overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="border-b border-outline-variant/70 text-[10px] font-label font-semibold uppercase tracking-[0.14em] text-on-surface-variant bg-surface-container-low/60">
                                    <th className="py-3 px-4">Collection</th>
                                    <th className="py-3 px-4">Slug</th>
                                    <th className="py-3 px-4">Description</th>
                                    <th className="py-3 px-4">Status</th>
                                    <th className="py-3 px-4">Created</th>
                                    <th className="py-3 px-4 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-outline-variant/50 text-xs">
                                {filteredCollections.map((col) => (
                                    <tr key={col._id} className="hover:bg-surface/60">
                                        <td className="py-3 px-4">
                                            <div className="flex items-center gap-3">
                                                <div className="w-12 h-10 rounded-sm bg-surface-container-low border border-outline-variant/60 overflow-hidden shrink-0">
                                                    {col.image ? (
                                                        <img
                                                            src={col.image}
                                                            alt={col.name}
                                                            className="w-full h-full object-cover"
                                                        />
                                                    ) : (
                                                        <div className="w-full h-full flex items-center justify-center text-[9px] text-outline">
                                                            No Img
                                                        </div>
                                                    )}
                                                </div>
                                                <span className="font-semibold text-on-surface">
                                                    {col.name}
                                                </span>
                                            </div>
                                        </td>
                                        <td className="py-3 px-4 font-mono text-on-surface-variant">
                                            {col.slug}
                                        </td>
                                        <td className="py-3 px-4 text-on-surface-variant max-w-xs truncate">
                                            {col.description || "—"}
                                        </td>
                                        <td className="py-3 px-4 whitespace-nowrap">
                                            <span
                                                className={`inline-block px-2 py-0.5 rounded-[2px] border text-[10px] font-semibold uppercase tracking-wider ${
                                                    col.isActive
                                                        ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                                        : "bg-stone-100 text-stone-600 border-stone-300"
                                                }`}
                                            >
                                                {col.isActive ? "Active" : "Inactive"}
                                            </span>
                                        </td>
                                        <td className="py-3 px-4 text-on-surface-variant whitespace-nowrap">
                                            {col.createdAt
                                                ? new Date(col.createdAt).toLocaleDateString("en-IN", {
                                                      day: "2-digit",
                                                      month: "short",
                                                      year: "numeric"
                                                  })
                                                : "—"}
                                        </td>
                                        <td className="py-3 px-4 text-right whitespace-nowrap">
                                            <div className="inline-flex items-center gap-2">
                                                <Link
                                                    to={`/admin/collections/${col._id}/edit`}
                                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm border border-outline-variant hover:border-charcoal text-[11px] font-semibold text-on-surface"
                                                >
                                                    <Edit3 className="w-3 h-3" />
                                                    <span>Edit</span>
                                                </Link>
                                                {col.isActive ? (
                                                    <button
                                                        type="button"
                                                        disabled={togglingId === col._id}
                                                        onClick={() => setDeactivateTarget(col)}
                                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm border border-red-200 text-[#991B1B] hover:bg-red-50 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                                                    >
                                                        <Power className="w-3 h-3" />
                                                        <span>Deactivate</span>
                                                    </button>
                                                ) : (
                                                    <button
                                                        type="button"
                                                        disabled={togglingId === col._id}
                                                        onClick={() => handleReactivate(col)}
                                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm border border-emerald-200 text-emerald-800 hover:bg-emerald-50 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                                                    >
                                                        <Power className="w-3 h-3" />
                                                        <span>Activate</span>
                                                    </button>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {/* Mobile Cards */}
                    <div className="md:hidden space-y-3">
                        {filteredCollections.map((col) => (
                            <div
                                key={col._id}
                                className="bg-surface-container-lowest border border-outline-variant/80 rounded-sm p-4 space-y-3"
                            >
                                <div className="flex items-start gap-3">
                                    <div className="w-14 h-12 rounded-sm bg-surface-container-low border border-outline-variant/60 overflow-hidden shrink-0">
                                        {col.image && (
                                            <img
                                                src={col.image}
                                                alt={col.name}
                                                className="w-full h-full object-cover"
                                            />
                                        )}
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-center justify-between gap-2">
                                            <p className="font-semibold text-sm text-on-surface truncate">
                                                {col.name}
                                            </p>
                                            <span
                                                className={`px-2 py-0.5 rounded-[2px] border text-[10px] font-semibold uppercase ${
                                                    col.isActive
                                                        ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                                        : "bg-stone-100 text-stone-600 border-stone-300"
                                                }`}
                                            >
                                                {col.isActive ? "Active" : "Inactive"}
                                            </span>
                                        </div>
                                        <p className="text-[11px] font-mono text-on-surface-variant">
                                            {col.slug}
                                        </p>
                                        {col.description && (
                                            <p className="text-xs text-on-surface-variant mt-1 line-clamp-2">
                                                {col.description}
                                            </p>
                                        )}
                                    </div>
                                </div>
                                <div className="flex gap-2 pt-2 border-t border-outline-variant/50">
                                    <Link
                                        to={`/admin/collections/${col._id}/edit`}
                                        className="flex-1 py-2 rounded-sm border border-outline-variant text-center text-xs font-semibold text-on-surface"
                                    >
                                        Edit
                                    </Link>
                                    {col.isActive ? (
                                        <button
                                            type="button"
                                            onClick={() => setDeactivateTarget(col)}
                                            className="flex-1 py-2 rounded-sm border border-red-200 text-[#991B1B] text-xs font-semibold cursor-pointer"
                                        >
                                            Deactivate
                                        </button>
                                    ) : (
                                        <button
                                            type="button"
                                            onClick={() => handleReactivate(col)}
                                            className="flex-1 py-2 rounded-sm border border-emerald-200 text-emerald-800 text-xs font-semibold cursor-pointer"
                                        >
                                            Activate
                                        </button>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                </>
            )}

            {/* Soft-Deactivate Confirmation Modal */}
            {deactivateTarget && (
                <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
                    <div
                        onClick={() => setDeactivateTarget(null)}
                        className="fixed inset-0 bg-charcoal/50 backdrop-blur-xs"
                    />
                    <div className="relative z-10 max-w-md w-full bg-surface-container-lowest border border-outline-variant rounded-sm p-6 space-y-4 shadow-xl">
                        <h3 className="font-headline text-xl font-semibold text-on-surface">
                            Deactivate Collection &ldquo;{deactivateTarget.name}&rdquo;?
                        </h3>
                        <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
                            This soft-deactivates the collection so it is hidden from public
                            storefront filters without deleting the record or breaking existing
                            product references. You can reactivate it anytime.
                        </p>
                        <div className="flex items-center justify-end gap-3 pt-2">
                            <button
                                type="button"
                                onClick={() => setDeactivateTarget(null)}
                                className="px-4 py-2 rounded-sm border border-outline-variant text-xs font-semibold uppercase tracking-wider cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                disabled={togglingId === deactivateTarget._id}
                                onClick={handleDeactivateConfirm}
                                className="px-4 py-2 rounded-sm bg-[#991B1B] text-white text-xs font-semibold uppercase tracking-wider cursor-pointer disabled:opacity-50"
                            >
                                {togglingId === deactivateTarget._id
                                    ? "Deactivating..."
                                    : "Confirm Deactivate"}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
