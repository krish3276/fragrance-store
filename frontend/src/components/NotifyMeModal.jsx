import { useEffect, useState } from "react";
import { Bell, CheckCircle2, X } from "lucide-react";
import API from "../api/api";
import { useAuth } from "../context/AuthContext";

export default function NotifyMeModal({ open, product, variant, onClose }) {
    const { user } = useAuth();
    const [email, setEmail] = useState(user?.email || "");
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    useEffect(() => {
        if (open) {
            setEmail((prev) => prev || user?.email || "");
            setError("");
            setSuccess("");
        }
    }, [open, user?.email, product?._id, variant?._id]);

    if (!open || !product || !variant) return null;

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (submitting) return;
        const trimmed = email.trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
            setError("Please enter a valid email address.");
            return;
        }

        setSubmitting(true);
        setError("");
        try {
            const res = await API.post(`/products/${product._id}/notify`, {
                variantId: variant._id,
                email: trimmed
            });
            setSuccess(
                res.data?.message ||
                    `We'll notify ${trimmed} as soon as ${product.name} (${variant.size}) is back in stock.`
            );
        } catch (err) {
            setError(err.response?.data?.message || "Could not register notification.");
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div
            className="fixed inset-0 z-50 bg-charcoal/55 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="notify-me-title"
        >
            <div className="bg-surface-container-lowest border border-outline-variant rounded-sm max-w-md w-full p-6 space-y-4 shadow-xl relative">
                <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close notify me dialog"
                    className="absolute top-4 right-4 text-on-surface-variant hover:text-on-surface cursor-pointer"
                >
                    <X className="w-4 h-4" />
                </button>

                <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-full bg-champagne-gold/15 border border-champagne-gold/40 flex items-center justify-center text-primary-text shrink-0">
                        <Bell className="w-4 h-4" />
                    </div>
                    <div>
                        <span className="font-label text-[10px] font-semibold uppercase tracking-[0.2em] text-primary-text block">
                            Restock Alert
                        </span>
                        <h3 id="notify-me-title" className="font-headline text-xl font-semibold text-on-surface">
                            Notify Me When Available
                        </h3>
                    </div>
                </div>

                <p className="text-xs text-on-surface-variant leading-relaxed">
                    Enter your email to receive a one-time alert when{" "}
                    <strong className="text-on-surface">
                        {product.name} ({variant.size})
                    </strong>{" "}
                    is back in stock.
                </p>

                {success ? (
                    <div className="space-y-4">
                        <div className="p-3.5 rounded-sm bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-start gap-2">
                            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                            <span>{success}</span>
                        </div>
                        <button
                            type="button"
                            onClick={onClose}
                            className="w-full py-2.5 rounded-sm bg-charcoal text-on-charcoal hover:bg-primary font-label text-xs font-semibold uppercase tracking-[0.14em] cursor-pointer"
                        >
                            Done
                        </button>
                    </div>
                ) : (
                    <form onSubmit={handleSubmit} className="space-y-3">
                        <div>
                            <label className="block text-xs font-semibold text-on-surface mb-1">
                                Email Address
                            </label>
                            <input
                                type="email"
                                required
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                placeholder="you@example.com"
                                className="w-full px-3.5 py-2.5 rounded-sm bg-surface border border-outline-variant text-sm focus:outline-none focus:border-charcoal"
                            />
                        </div>

                        {error && <p className="text-xs text-[#991B1B]">{error}</p>}

                        <div className="flex items-center justify-end gap-2.5 pt-1">
                            <button
                                type="button"
                                onClick={onClose}
                                className="px-4 py-2 rounded-sm border border-outline-variant text-xs font-semibold uppercase tracking-wider cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={submitting}
                                className="px-5 py-2 rounded-sm bg-charcoal text-on-charcoal hover:bg-primary hover:text-on-primary disabled:opacity-50 font-label text-xs font-semibold uppercase tracking-[0.14em] cursor-pointer"
                            >
                                {submitting ? "Saving..." : "Notify Me"}
                            </button>
                        </div>
                    </form>
                )}
            </div>
        </div>
    );
}
