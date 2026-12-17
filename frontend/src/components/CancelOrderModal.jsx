import { useEffect, useState } from "react";
import { AlertTriangle, X } from "lucide-react";

const CANCELLATION_REASONS = [
    "Changed my mind",
    "Ordered by mistake",
    "Want to change delivery address",
    "Want to modify items or bottle size"
];

export default function CancelOrderModal({
    open,
    orderNumber,
    submitting,
    error,
    onClose,
    onConfirm
}) {
    const [selectedReason, setSelectedReason] = useState(CANCELLATION_REASONS[0]);
    const [customReason, setCustomReason] = useState("");

    useEffect(() => {
        if (open) {
            setSelectedReason(CANCELLATION_REASONS[0]);
            setCustomReason("");
        }
    }, [open, orderNumber]);

    useEffect(() => {
        if (!open) return;
        const onKeyDown = (e) => {
            if (e.key === "Escape" && !submitting) onClose();
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [open, submitting, onClose]);

    if (!open) return null;

    const handleSubmit = (e) => {
        e.preventDefault();
        if (submitting) return;
        const finalReason =
            selectedReason === "Other"
                ? customReason.trim() || "Cancelled by customer"
                : selectedReason;
        onConfirm(finalReason);
    };

    return (
        <div
            className="fixed inset-0 z-50 bg-[#171615]/60 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cancel-order-title"
        >
            <div className="bg-[#FAF8F5] border border-outline-variant rounded-sm max-w-md w-full p-6 space-y-4 shadow-xl relative">
                <button
                    type="button"
                    disabled={submitting}
                    onClick={onClose}
                    aria-label="Close cancellation dialog"
                    className="absolute top-4 right-4 text-on-surface-variant hover:text-on-surface disabled:opacity-40 cursor-pointer"
                >
                    <X className="w-4 h-4" />
                </button>

                <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-full bg-[#FEE2E2] text-[#991B1B] flex items-center justify-center shrink-0">
                        <AlertTriangle className="w-4 h-4" />
                    </div>
                    <div>
                        <h3
                            id="cancel-order-title"
                            className="font-headline text-xl font-semibold text-on-surface"
                        >
                            Cancel Order {orderNumber}?
                        </h3>
                        <p className="text-xs text-on-surface-variant mt-1 leading-relaxed">
                            Order cancellation is final and cannot be undone. If you paid online, a
                            refund will be initiated automatically to your original payment method.
                        </p>
                    </div>
                </div>

                <form onSubmit={handleSubmit} className="space-y-3">
                    <div>
                        <label className="block text-xs font-semibold text-on-surface mb-1.5">
                            Reason for Cancellation
                        </label>
                        <select
                            value={selectedReason}
                            onChange={(e) => setSelectedReason(e.target.value)}
                            disabled={submitting}
                            className="w-full px-3 py-2.5 rounded-sm bg-surface-container-lowest border border-outline-variant text-sm focus:outline-none focus:border-charcoal"
                        >
                            {CANCELLATION_REASONS.map((r) => (
                                <option key={r} value={r}>
                                    {r}
                                </option>
                            ))}
                            <option value="Other">Other</option>
                        </select>
                    </div>

                    {selectedReason === "Other" && (
                        <div>
                            <label className="block text-xs font-semibold text-on-surface mb-1">
                                Additional Details (optional)
                            </label>
                            <textarea
                                rows={2}
                                value={customReason}
                                onChange={(e) => setCustomReason(e.target.value)}
                                disabled={submitting}
                                placeholder="Share why you'd like to cancel..."
                                className="w-full px-3 py-2 rounded-sm bg-surface-container-lowest border border-outline-variant text-sm focus:outline-none focus:border-charcoal"
                            />
                        </div>
                    )}

                    {error && (
                        <div className="px-3 py-2 rounded-sm bg-[#FEE2E2] border border-[#FCA5A5] text-[#991B1B] text-xs">
                            {error}
                        </div>
                    )}

                    <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-2">
                        <button
                            type="button"
                            disabled={submitting}
                            onClick={onClose}
                            className="px-4 py-2.5 rounded-sm border border-outline-variant text-xs font-semibold uppercase tracking-wider text-on-surface hover:border-charcoal cursor-pointer disabled:opacity-40"
                        >
                            Keep Order
                        </button>
                        <button
                            type="submit"
                            disabled={submitting}
                            className="px-5 py-2.5 rounded-sm bg-[#991B1B] hover:bg-red-900 text-white text-xs font-semibold uppercase tracking-wider cursor-pointer disabled:opacity-50"
                        >
                            {submitting ? "Cancelling..." : "Confirm Cancellation"}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
