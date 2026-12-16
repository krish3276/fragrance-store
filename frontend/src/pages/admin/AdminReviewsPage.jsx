import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
    AlertTriangle,
    BadgeCheck,
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    Eye,
    EyeOff,
    MessageSquareQuote,
    RefreshCw,
    Star,
    Trash2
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

function StarRating({ rating }) {
    const val = Math.max(0, Math.min(5, Number(rating) || 0));
    return (
        <div className="inline-flex items-center gap-0.5" aria-label={`${val} out of 5 stars`}>
            {[1, 2, 3, 4, 5].map((n) => (
                <Star
                    key={n}
                    className={`w-3.5 h-3.5 ${
                        n <= val
                            ? "fill-[#9A7B3E] text-[#9A7B3E]"
                            : "text-outline-variant"
                    }`}
                />
            ))}
        </div>
    );
}

export default function AdminReviewsPage() {
    const navigate = useNavigate();
    const { logout } = useAuth();
    const [searchParams, setSearchParams] = useSearchParams();

    const [reviews, setReviews] = useState([]);
    const [meta, setMeta] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const [approvalFilter, setApprovalFilter] = useState("");
    const [page, setPage] = useState(1);

    const productIdFilter = searchParams.get("productId") || "";

    const [confirmAction, setConfirmAction] = useState(null);
    const [actionLoadingId, setActionLoadingId] = useState("");
    const [feedback, setFeedback] = useState({ type: "", text: "" });

    const fetchReviews = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const params = new URLSearchParams({
                page: String(page),
                limit: "20"
            });
            if (approvalFilter !== "") params.set("isApproved", approvalFilter);
            if (productIdFilter) params.set("productId", productIdFilter);

            const res = await API.get(`/admin/reviews?${params.toString()}`);
            setReviews(res.data?.data?.reviews || []);
            setMeta(res.data?.meta || { page: 1, limit: 20, total: 0, totalPages: 1 });
        } catch (err) {
            if (err.response?.status === 401) {
                logout();
                navigate("/admin/login", { replace: true });
                return;
            }
            setError(err.response?.data?.message || "Failed to load reviews.");
        } finally {
            setLoading(false);
        }
    }, [page, approvalFilter, productIdFilter, logout, navigate]);

    useEffect(() => {
        fetchReviews();
    }, [fetchReviews]);

    const handleClearFilters = () => {
        setApprovalFilter("");
        setPage(1);
        if (productIdFilter) {
            setSearchParams({});
        }
    };

    const handleConfirmAction = async () => {
        if (!confirmAction || actionLoadingId) return;
        const { type, review } = confirmAction;
        setActionLoadingId(review._id);
        setFeedback({ type: "", text: "" });

        try {
            if (type === "toggleApproval") {
                const nextApproved = !review.isApproved;
                const res = await API.patch(`/admin/reviews/${review._id}/approval`, {
                    isApproved: nextApproved
                });
                setFeedback({
                    type: "success",
                    text:
                        res.data?.message ||
                        `Review ${nextApproved ? "approved and visible" : "hidden from storefront"}.`
                });
            } else if (type === "delete") {
                const res = await API.delete(`/admin/reviews/${review._id}`);
                setFeedback({
                    type: "success",
                    text: res.data?.message || "Review deleted permanently."
                });
            }
            setConfirmAction(null);
            await fetchReviews();
        } catch (err) {
            if (err.response?.status === 401) {
                logout();
                navigate("/admin/login", { replace: true });
                return;
            }
            setFeedback({
                type: "error",
                text: err.response?.data?.message || "Review moderation action failed."
            });
            setConfirmAction(null);
        } finally {
            setActionLoadingId("");
        }
    };

    const hasActiveFilters = Boolean(approvalFilter !== "" || productIdFilter);

    return (
        <div className="space-y-5">
            {/* Filter bar */}
            <div className="bg-surface-container-lowest border border-outline-variant rounded-sm p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3">
                    <select
                        aria-label="Filter by moderation status"
                        value={approvalFilter}
                        onChange={(e) => {
                            setApprovalFilter(e.target.value);
                            setPage(1);
                        }}
                        className="px-3 py-2 rounded-sm bg-surface border border-outline-variant text-sm focus:outline-none focus:border-charcoal"
                    >
                        <option value="">All Reviews</option>
                        <option value="true">Approved (Visible)</option>
                        <option value="false">Hidden</option>
                    </select>

                    {hasActiveFilters && (
                        <button
                            type="button"
                            onClick={handleClearFilters}
                            className="px-3 py-2 rounded-sm border border-outline-variant hover:border-charcoal text-xs font-semibold uppercase tracking-wider cursor-pointer"
                        >
                            Clear Filters
                        </button>
                    )}

                    <span className="text-xs text-on-surface-variant">
                        Showing <strong className="text-on-surface">{reviews.length}</strong> of{" "}
                        <strong className="text-on-surface">{meta.total}</strong> reviews
                    </span>
                </div>

                <button
                    type="button"
                    onClick={fetchReviews}
                    disabled={loading}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-outline-variant hover:border-charcoal text-xs font-semibold uppercase tracking-wider cursor-pointer disabled:opacity-50"
                >
                    <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
                    <span>Refresh</span>
                </button>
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

            {/* List / Skeleton / Error / Empty */}
            {loading ? (
                <div className="space-y-3">
                    {[0, 1, 2, 3].map((i) => (
                        <div
                            key={i}
                            className="h-28 bg-surface-container-lowest border border-outline-variant rounded-sm animate-pulse"
                        />
                    ))}
                </div>
            ) : error ? (
                <div className="bg-surface-container-lowest border border-red-200 rounded-sm p-8 text-center space-y-3">
                    <AlertTriangle className="w-8 h-8 text-[#991B1B] mx-auto" />
                    <h2 className="font-headline text-xl font-semibold text-on-surface">
                        Could Not Load Reviews
                    </h2>
                    <p className="text-sm text-on-surface-variant">{error}</p>
                    <button
                        type="button"
                        onClick={fetchReviews}
                        className="px-5 py-2 rounded-sm bg-charcoal text-on-charcoal hover:bg-primary text-xs font-semibold uppercase tracking-wider cursor-pointer"
                    >
                        Retry
                    </button>
                </div>
            ) : reviews.length === 0 ? (
                <div className="bg-surface-container-lowest border border-outline-variant rounded-sm p-10 text-center space-y-3">
                    <MessageSquareQuote className="w-9 h-9 text-on-surface-variant mx-auto" />
                    <h2 className="font-headline text-xl font-semibold text-on-surface">
                        No Reviews Found
                    </h2>
                    <p className="text-sm text-on-surface-variant">
                        {hasActiveFilters
                            ? "No reviews match the selected filter."
                            : "Customer reviews will appear here once submitted."}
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
                <div className="space-y-3">
                    {reviews.map((rev) => {
                        const busy = actionLoadingId === rev._id;
                        return (
                            <article
                                key={rev._id}
                                className="bg-surface-container-lowest border border-outline-variant rounded-sm p-5 flex flex-col lg:flex-row lg:items-start justify-between gap-4"
                            >
                                <div className="space-y-2 min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-2.5">
                                        <StarRating rating={rev.rating} />
                                        <span
                                            className={`px-2 py-0.5 rounded-[2px] border text-[10px] font-semibold uppercase tracking-wider ${
                                                rev.isApproved
                                                    ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                                    : "bg-stone-100 text-stone-700 border-stone-300"
                                            }`}
                                        >
                                            {rev.isApproved ? "Approved" : "Hidden"}
                                        </span>
                                        {rev.isVerifiedPurchase && (
                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[2px] bg-amber-50 border border-amber-200 text-amber-900 text-[10px] font-semibold uppercase tracking-wider">
                                                <BadgeCheck className="w-3 h-3" />
                                                <span>Verified Purchase</span>
                                            </span>
                                        )}
                                        <span className="text-xs text-on-surface-variant">
                                            {formatDate(rev.createdAt)}
                                        </span>
                                    </div>

                                    <div className="text-xs text-on-surface-variant flex flex-wrap items-center gap-x-2 gap-y-1">
                                        <span>
                                            By{" "}
                                            <strong className="text-on-surface">
                                                {rev.user?.name || "Customer"}
                                            </strong>{" "}
                                            {rev.user?.email ? `(${rev.user.email})` : ""}
                                        </span>
                                        <span>•</span>
                                        <span>
                                            Product:{" "}
                                            {rev.product?.slug ? (
                                                <Link
                                                    to={`/product/${rev.product.slug}`}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="font-semibold text-primary-text hover:underline"
                                                >
                                                    {rev.product.name}
                                                </Link>
                                            ) : (
                                                <strong className="text-on-surface">
                                                    {rev.product?.name || "Unavailable Product"}
                                                </strong>
                                            )}
                                        </span>
                                    </div>

                                    <p className="text-sm text-on-surface leading-relaxed">
                                        {rev.comment}
                                    </p>
                                </div>

                                <div className="flex flex-wrap items-center gap-2 shrink-0">
                                    <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() =>
                                            setConfirmAction({ type: "toggleApproval", review: rev })
                                        }
                                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border text-xs font-semibold cursor-pointer disabled:opacity-50 ${
                                            rev.isApproved
                                                ? "border-outline-variant hover:border-charcoal text-on-surface"
                                                : "border-emerald-200 text-emerald-800 hover:bg-emerald-50"
                                        }`}
                                    >
                                        {rev.isApproved ? (
                                            <>
                                                <EyeOff className="w-3.5 h-3.5" />
                                                <span>Hide</span>
                                            </>
                                        ) : (
                                            <>
                                                <Eye className="w-3.5 h-3.5" />
                                                <span>Approve</span>
                                            </>
                                        )}
                                    </button>
                                    <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() =>
                                            setConfirmAction({ type: "delete", review: rev })
                                        }
                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-red-200 text-[#991B1B] hover:bg-red-50 text-xs font-semibold cursor-pointer disabled:opacity-50"
                                    >
                                        <Trash2 className="w-3.5 h-3.5" />
                                        <span>Delete</span>
                                    </button>
                                </div>
                            </article>
                        );
                    })}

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
                </div>
            )}

            {/* Confirmation Modal */}
            {confirmAction && (
                <div className="fixed inset-0 z-50 bg-charcoal/55 flex items-center justify-center p-4">
                    <div className="bg-surface-container-lowest border border-outline-variant rounded-sm max-w-md w-full p-6 space-y-4 shadow-xl">
                        <h3 className="font-headline text-xl font-semibold text-on-surface">
                            {confirmAction.type === "delete"
                                ? "Delete Review Permanently?"
                                : confirmAction.review.isApproved
                                  ? "Hide Review?"
                                  : "Approve Review?"}
                        </h3>
                        <p className="text-sm text-on-surface-variant leading-relaxed">
                            {confirmAction.type === "delete" ? (
                                <>
                                    This will permanently remove the review by{" "}
                                    <strong>{confirmAction.review.user?.name || "this customer"}</strong>.
                                    This action cannot be undone.
                                </>
                            ) : confirmAction.review.isApproved ? (
                                <>
                                    Hiding this review removes it from public product pages without
                                    deleting the record.
                                </>
                            ) : (
                                <>
                                    Approving this review makes it publicly visible on{" "}
                                    <strong>{confirmAction.review.product?.name || "the product"}</strong>.
                                </>
                            )}
                        </p>
                        <div className="flex items-center justify-end gap-3 pt-2">
                            <button
                                type="button"
                                disabled={Boolean(actionLoadingId)}
                                onClick={() => setConfirmAction(null)}
                                className="px-4 py-2 rounded-sm border border-outline-variant text-xs font-semibold uppercase tracking-wider cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                disabled={Boolean(actionLoadingId)}
                                onClick={handleConfirmAction}
                                className={`px-4 py-2 rounded-sm text-xs font-semibold uppercase tracking-wider text-white cursor-pointer disabled:opacity-50 ${
                                    confirmAction.type === "delete"
                                        ? "bg-[#991B1B] hover:bg-red-900"
                                        : "bg-charcoal hover:bg-primary"
                                }`}
                            >
                                {actionLoadingId
                                    ? "Working..."
                                    : confirmAction.type === "delete"
                                      ? "Delete Review"
                                      : confirmAction.review.isApproved
                                        ? "Confirm Hide"
                                        : "Confirm Approve"}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
