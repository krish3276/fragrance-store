import { useEffect, useState } from "react";

const toLocalDateTimeInput = (isoValue) => {
    if (!isoValue) return "";
    const d = new Date(isoValue);
    if (Number.isNaN(d.getTime())) return "";
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
        d.getHours()
    )}:${pad(d.getMinutes())}`;
};

const paiseToRupeesInput = (paise) => {
    if (paise == null) return "";
    return String((Number(paise) / 100).toFixed(2).replace(/\.00$/, ""));
};

export default function CouponForm({
    mode = "create",
    initialCoupon = null,
    onSubmit,
    onCancel,
    submitting = false,
    serverError = ""
}) {
    const isEdit = mode === "edit";

    const [code, setCode] = useState(initialCoupon?.code || "");
    const [discountType, setDiscountType] = useState(
        initialCoupon?.discountType || "percentage"
    );
    const [discountValueInput, setDiscountValueInput] = useState(() => {
        if (!initialCoupon) return "";
        return initialCoupon.discountType === "fixed"
            ? paiseToRupeesInput(initialCoupon.discountValue)
            : String(initialCoupon.discountValue ?? "");
    });
    const [minimumOrderRupees, setMinimumOrderRupees] = useState(() =>
        initialCoupon ? paiseToRupeesInput(initialCoupon.minimumOrderAmount ?? 0) : "0"
    );
    const [maxDiscountRupees, setMaxDiscountRupees] = useState(() =>
        initialCoupon?.maxDiscount != null ? paiseToRupeesInput(initialCoupon.maxDiscount) : ""
    );
    const [usageLimit, setUsageLimit] = useState(() =>
        initialCoupon?.usageLimit != null ? String(initialCoupon.usageLimit) : ""
    );
    const [perUserLimit, setPerUserLimit] = useState(() =>
        initialCoupon
            ? initialCoupon.perUserLimit != null
                ? String(initialCoupon.perUserLimit)
                : ""
            : "1"
    );
    const [startDate, setStartDate] = useState(() =>
        initialCoupon?.startDate ? toLocalDateTimeInput(initialCoupon.startDate) : ""
    );
    const [expiryDate, setExpiryDate] = useState(() =>
        initialCoupon?.expiryDate ? toLocalDateTimeInput(initialCoupon.expiryDate) : ""
    );
    const [isActive, setIsActive] = useState(
        initialCoupon?.isActive !== undefined ? Boolean(initialCoupon.isActive) : true
    );

    const [fieldErrors, setFieldErrors] = useState({});
    const [isDirty, setIsDirty] = useState(false);

    useEffect(() => {
        if (!isDirty) return;
        const handleBeforeUnload = (e) => {
            e.preventDefault();
            e.returnValue = "";
        };
        window.addEventListener("beforeunload", handleBeforeUnload);
        return () => window.removeEventListener("beforeunload", handleBeforeUnload);
    }, [isDirty]);

    const validate = () => {
        const errors = {};
        if (!code.trim()) errors.code = "Coupon code is required.";

        const valNum = Number(discountValueInput);
        if (discountValueInput === "" || Number.isNaN(valNum) || valNum <= 0) {
            errors.discountValue = "Discount value must be greater than 0.";
        } else if (discountType === "percentage" && valNum > 100) {
            errors.discountValue = "Percentage discount cannot exceed 100%.";
        }

        const minOrderNum = Number(minimumOrderRupees || 0);
        if (Number.isNaN(minOrderNum) || minOrderNum < 0) {
            errors.minimumOrderAmount = "Minimum order amount must be 0 or greater.";
        }

        if (maxDiscountRupees !== "") {
            const maxNum = Number(maxDiscountRupees);
            if (Number.isNaN(maxNum) || maxNum < 0) {
                errors.maxDiscount = "Maximum discount must be 0 or greater.";
            }
        }

        if (usageLimit !== "") {
            const uNum = Number(usageLimit);
            if (!Number.isInteger(uNum) || uNum < 1) {
                errors.usageLimit = "Usage limit must be a whole number >= 1.";
            }
        }

        if (perUserLimit !== "") {
            const puNum = Number(perUserLimit);
            if (!Number.isInteger(puNum) || puNum < 1) {
                errors.perUserLimit = "Per-user limit must be a whole number >= 1.";
            }
        }

        if (!startDate) errors.startDate = "Start date is required.";
        if (!expiryDate) errors.expiryDate = "Expiry date is required.";
        if (startDate && expiryDate && new Date(expiryDate) <= new Date(startDate)) {
            errors.expiryDate = "Expiry date must be after start date.";
        }

        setFieldErrors(errors);
        return Object.keys(errors).length === 0;
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!validate()) return;

        const discountValue =
            discountType === "fixed"
                ? Math.round(Number(discountValueInput) * 100)
                : Number(discountValueInput);

        const payload = {
            code: code.trim().toUpperCase(),
            discountType,
            discountValue,
            minimumOrderAmount: Math.round(Number(minimumOrderRupees || 0) * 100),
            maxDiscount:
                maxDiscountRupees === "" ? null : Math.round(Number(maxDiscountRupees) * 100),
            usageLimit: usageLimit === "" ? null : Number(usageLimit),
            perUserLimit: perUserLimit === "" ? null : Number(perUserLimit),
            startDate: new Date(startDate).toISOString(),
            expiryDate: new Date(expiryDate).toISOString(),
            isActive
        };

        setIsDirty(false);
        await onSubmit(payload);
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-6 max-w-4xl" noValidate>
            {serverError && (
                <div
                    role="alert"
                    className="px-4 py-3 rounded-sm bg-[#FEE2E2] border border-[#FCA5A5] text-[#991B1B] text-xs font-medium"
                >
                    {serverError}
                </div>
            )}

            {/* Section 1: Basic Information */}
            <section className="bg-surface-container-lowest border border-outline-variant/80 rounded-sm p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-outline-variant/60">
                    <div>
                        <h2 className="font-headline text-xl font-semibold text-on-surface">
                            Basic Information
                        </h2>
                        <p className="text-xs text-on-surface-variant">
                            Coupon code and discount calculation type
                        </p>
                    </div>
                    {isEdit && (
                        <span className="px-2.5 py-1 rounded-sm bg-surface-container-low border border-outline-variant text-xs font-medium text-on-surface-variant tabular-nums">
                            System Used Count: <strong>{initialCoupon?.usedCount ?? 0}</strong>
                        </span>
                    )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                        <label className="block text-xs font-semibold text-on-surface mb-1">
                            Coupon Code *
                        </label>
                        <input
                            type="text"
                            value={code}
                            onChange={(e) => {
                                setIsDirty(true);
                                setCode(e.target.value.toUpperCase());
                            }}
                            placeholder="WELCOME10"
                            className="w-full px-3.5 py-2.5 rounded-sm bg-surface border border-outline-variant text-sm font-mono uppercase focus:outline-none focus:border-charcoal"
                        />
                        {fieldErrors.code && (
                            <p className="text-[11px] text-[#991B1B] mt-1">{fieldErrors.code}</p>
                        )}
                    </div>

                    <div>
                        <label className="block text-xs font-semibold text-on-surface mb-1">
                            Discount Type *
                        </label>
                        <select
                            value={discountType}
                            onChange={(e) => {
                                setIsDirty(true);
                                setDiscountType(e.target.value);
                            }}
                            className="w-full px-3.5 py-2.5 rounded-sm bg-surface border border-outline-variant text-sm focus:outline-none focus:border-charcoal"
                        >
                            <option value="percentage">Percentage (%)</option>
                            <option value="fixed">Fixed Amount (₹ INR)</option>
                        </select>
                    </div>

                    <div>
                        <label className="block text-xs font-semibold text-on-surface mb-1">
                            {discountType === "percentage"
                                ? "Discount Percentage (%) *"
                                : "Discount Amount (₹ INR) *"}
                        </label>
                        <input
                            type="number"
                            step={discountType === "percentage" ? "0.1" : "0.01"}
                            min="0"
                            value={discountValueInput}
                            onChange={(e) => {
                                setIsDirty(true);
                                setDiscountValueInput(e.target.value);
                            }}
                            placeholder={discountType === "percentage" ? "10" : "200"}
                            className="w-full px-3.5 py-2.5 rounded-sm bg-surface border border-outline-variant text-sm tabular-nums focus:outline-none focus:border-charcoal"
                        />
                        {fieldErrors.discountValue && (
                            <p className="text-[11px] text-[#991B1B] mt-1">
                                {fieldErrors.discountValue}
                            </p>
                        )}
                    </div>
                </div>
            </section>

            {/* Section 2: Discount & Usage Rules */}
            <section className="bg-surface-container-lowest border border-outline-variant/80 rounded-sm p-5 sm:p-6 space-y-4">
                <div className="pb-3 border-b border-outline-variant/60">
                    <h2 className="font-headline text-xl font-semibold text-on-surface">
                        Discount &amp; Usage Rules
                    </h2>
                    <p className="text-xs text-on-surface-variant">
                        INR thresholds (converted to paise) and global/per-user usage caps
                    </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div>
                        <label className="block text-xs font-semibold text-on-surface mb-1">
                            Min Order Amount (₹)
                        </label>
                        <input
                            type="number"
                            min="0"
                            step="1"
                            value={minimumOrderRupees}
                            onChange={(e) => {
                                setIsDirty(true);
                                setMinimumOrderRupees(e.target.value);
                            }}
                            placeholder="999"
                            className="w-full px-3.5 py-2.5 rounded-sm bg-surface border border-outline-variant text-sm tabular-nums focus:outline-none focus:border-charcoal"
                        />
                        {fieldErrors.minimumOrderAmount && (
                            <p className="text-[11px] text-[#991B1B] mt-1">
                                {fieldErrors.minimumOrderAmount}
                            </p>
                        )}
                    </div>

                    <div>
                        <label className="block text-xs font-semibold text-on-surface mb-1">
                            Max Discount (₹, Optional)
                        </label>
                        <input
                            type="number"
                            min="0"
                            step="1"
                            value={maxDiscountRupees}
                            onChange={(e) => {
                                setIsDirty(true);
                                setMaxDiscountRupees(e.target.value);
                            }}
                            placeholder="No cap"
                            className="w-full px-3.5 py-2.5 rounded-sm bg-surface border border-outline-variant text-sm tabular-nums focus:outline-none focus:border-charcoal"
                        />
                        {fieldErrors.maxDiscount && (
                            <p className="text-[11px] text-[#991B1B] mt-1">
                                {fieldErrors.maxDiscount}
                            </p>
                        )}
                    </div>

                    <div>
                        <label className="block text-xs font-semibold text-on-surface mb-1">
                            Global Usage Limit
                        </label>
                        <input
                            type="number"
                            min="1"
                            step="1"
                            value={usageLimit}
                            onChange={(e) => {
                                setIsDirty(true);
                                setUsageLimit(e.target.value);
                            }}
                            placeholder="Unlimited"
                            className="w-full px-3.5 py-2.5 rounded-sm bg-surface border border-outline-variant text-sm tabular-nums focus:outline-none focus:border-charcoal"
                        />
                        {fieldErrors.usageLimit && (
                            <p className="text-[11px] text-[#991B1B] mt-1">
                                {fieldErrors.usageLimit}
                            </p>
                        )}
                    </div>

                    <div>
                        <label className="block text-xs font-semibold text-on-surface mb-1">
                            Per-User Limit
                        </label>
                        <input
                            type="number"
                            min="1"
                            step="1"
                            value={perUserLimit}
                            onChange={(e) => {
                                setIsDirty(true);
                                setPerUserLimit(e.target.value);
                            }}
                            placeholder="Unlimited"
                            className="w-full px-3.5 py-2.5 rounded-sm bg-surface border border-outline-variant text-sm tabular-nums focus:outline-none focus:border-charcoal"
                        />
                        {fieldErrors.perUserLimit && (
                            <p className="text-[11px] text-[#991B1B] mt-1">
                                {fieldErrors.perUserLimit}
                            </p>
                        )}
                    </div>
                </div>
            </section>

            {/* Section 3: Validity */}
            <section className="bg-surface-container-lowest border border-outline-variant/80 rounded-sm p-5 sm:p-6 space-y-4">
                <div className="pb-3 border-b border-outline-variant/60">
                    <h2 className="font-headline text-xl font-semibold text-on-surface">
                        Validity Window
                    </h2>
                    <p className="text-xs text-on-surface-variant">
                        Start date, expiry date, and active status
                    </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                        <label className="block text-xs font-semibold text-on-surface mb-1">
                            Start Date &amp; Time *
                        </label>
                        <input
                            type="datetime-local"
                            value={startDate}
                            onChange={(e) => {
                                setIsDirty(true);
                                setStartDate(e.target.value);
                            }}
                            className="w-full px-3.5 py-2.5 rounded-sm bg-surface border border-outline-variant text-sm focus:outline-none focus:border-charcoal"
                        />
                        {fieldErrors.startDate && (
                            <p className="text-[11px] text-[#991B1B] mt-1">
                                {fieldErrors.startDate}
                            </p>
                        )}
                    </div>

                    <div>
                        <label className="block text-xs font-semibold text-on-surface mb-1">
                            Expiry Date &amp; Time *
                        </label>
                        <input
                            type="datetime-local"
                            value={expiryDate}
                            onChange={(e) => {
                                setIsDirty(true);
                                setExpiryDate(e.target.value);
                            }}
                            className="w-full px-3.5 py-2.5 rounded-sm bg-surface border border-outline-variant text-sm focus:outline-none focus:border-charcoal"
                        />
                        {fieldErrors.expiryDate && (
                            <p className="text-[11px] text-[#991B1B] mt-1">
                                {fieldErrors.expiryDate}
                            </p>
                        )}
                    </div>
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-medium text-on-surface cursor-pointer pt-1">
                    <input
                        type="checkbox"
                        checked={isActive}
                        onChange={(e) => {
                            setIsDirty(true);
                            setIsActive(e.target.checked);
                        }}
                        className="w-4 h-4 accent-[#1B1B1B]"
                    />
                    <span>Coupon Active (Available for Checkout Validation)</span>
                </label>
            </section>

            {/* Form Actions */}
            <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                <span className="text-xs text-on-surface-variant">
                    {isDirty ? "You have unsaved changes." : "Ready to save."}
                </span>
                <div className="flex items-center gap-3">
                    <button
                        type="button"
                        onClick={onCancel}
                        className="px-5 py-2.5 rounded-sm border border-outline-variant bg-surface-container-lowest text-xs font-semibold uppercase tracking-wider text-on-surface hover:border-charcoal cursor-pointer"
                    >
                        Cancel
                    </button>
                    <button
                        type="submit"
                        disabled={submitting}
                        className="px-6 py-2.5 rounded-sm bg-charcoal text-on-charcoal hover:bg-primary hover:text-on-primary disabled:opacity-55 text-xs font-semibold uppercase tracking-[0.14em] transition-colors cursor-pointer"
                    >
                        {submitting
                            ? isEdit
                                ? "Saving..."
                                : "Creating..."
                            : isEdit
                              ? "Save Coupon"
                              : "Create Coupon"}
                    </button>
                </div>
            </div>
        </form>
    );
}
