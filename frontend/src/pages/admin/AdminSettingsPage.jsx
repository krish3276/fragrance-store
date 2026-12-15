import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, CheckCircle2, RefreshCw } from "lucide-react";
import API from "../../api/api";
import { useAuth } from "../../context/AuthContext";

const paiseToRupees = (paise) => {
    if (paise == null) return "0";
    return String((Number(paise) / 100).toFixed(2).replace(/\.00$/, ""));
};

export default function AdminSettingsPage() {
    const navigate = useNavigate();
    const { logout } = useAuth();

    const [form, setForm] = useState({
        defaultShippingRupees: "49",
        freeShippingThresholdRupees: "999",
        codEnabled: true,
        storeName: "",
        supportEmail: "",
        supportPhone: "",
        storeAddress: ""
    });

    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState("");
    const [saving, setSaving] = useState(false);
    const [feedback, setFeedback] = useState({ type: "", text: "" });
    const [fieldErrors, setFieldErrors] = useState({});
    const [isDirty, setIsDirty] = useState(false);

    const fetchSettings = useCallback(async () => {
        setLoading(true);
        setLoadError("");
        try {
            const res = await API.get("/admin/settings");
            const s = res.data?.data?.settings;
            if (s) {
                setForm({
                    defaultShippingRupees: paiseToRupees(s.defaultShippingCharge ?? 4900),
                    freeShippingThresholdRupees: paiseToRupees(s.freeShippingThreshold ?? 99900),
                    codEnabled: s.codEnabled !== undefined ? Boolean(s.codEnabled) : true,
                    storeName: s.storeName || "",
                    supportEmail: s.supportEmail || "",
                    supportPhone: s.supportPhone || "",
                    storeAddress: s.storeAddress || ""
                });
            }
            setIsDirty(false);
        } catch (err) {
            if (err.response?.status === 401) {
                logout();
                navigate("/admin/login", { replace: true });
                return;
            }
            setLoadError(err.response?.data?.message || "Failed to load store settings.");
        } finally {
            setLoading(false);
        }
    }, [logout, navigate]);

    useEffect(() => {
        fetchSettings();
    }, [fetchSettings]);

    useEffect(() => {
        if (!isDirty) return;
        const onBeforeUnload = (e) => {
            e.preventDefault();
            e.returnValue = "";
        };
        window.addEventListener("beforeunload", onBeforeUnload);
        return () => window.removeEventListener("beforeunload", onBeforeUnload);
    }, [isDirty]);

    const handleChange = (key, value) => {
        setIsDirty(true);
        setForm((prev) => ({ ...prev, [key]: value }));
    };

    const validate = () => {
        const errors = {};
        const shipNum = Number(form.defaultShippingRupees);
        if (form.defaultShippingRupees === "" || Number.isNaN(shipNum) || shipNum < 0) {
            errors.defaultShippingRupees = "Default shipping charge must be 0 or greater.";
        }

        const threshNum = Number(form.freeShippingThresholdRupees);
        if (form.freeShippingThresholdRupees === "" || Number.isNaN(threshNum) || threshNum < 0) {
            errors.freeShippingThresholdRupees = "Free-shipping threshold must be 0 or greater.";
        }

        if (!form.storeName.trim()) {
            errors.storeName = "Store name is required.";
        }

        if (
            form.supportEmail.trim() &&
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.supportEmail.trim())
        ) {
            errors.supportEmail = "Please enter a valid support email address.";
        }

        if (
            form.supportPhone.trim() &&
            !/^[+\d\s()-]{7,20}$/.test(form.supportPhone.trim())
        ) {
            errors.supportPhone = "Please enter a valid support phone number.";
        }

        setFieldErrors(errors);
        return Object.keys(errors).length === 0;
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (saving || !validate()) return;

        setSaving(true);
        setFeedback({ type: "", text: "" });
        try {
            const payload = {
                defaultShippingCharge: Math.round(Number(form.defaultShippingRupees) * 100),
                freeShippingThreshold: Math.round(Number(form.freeShippingThresholdRupees) * 100),
                codEnabled: Boolean(form.codEnabled),
                storeName: form.storeName.trim(),
                supportEmail: form.supportEmail.trim().toLowerCase(),
                supportPhone: form.supportPhone.trim(),
                storeAddress: form.storeAddress.trim()
            };

            const res = await API.put("/admin/settings", payload);
            const saved = res.data?.data?.settings;
            if (saved) {
                setForm({
                    defaultShippingRupees: paiseToRupees(saved.defaultShippingCharge),
                    freeShippingThresholdRupees: paiseToRupees(saved.freeShippingThreshold),
                    codEnabled: Boolean(saved.codEnabled),
                    storeName: saved.storeName || "",
                    supportEmail: saved.supportEmail || "",
                    supportPhone: saved.supportPhone || "",
                    storeAddress: saved.storeAddress || ""
                });
            }
            setIsDirty(false);
            setFeedback({
                type: "success",
                text: "Store settings saved. Shipping and COD rules are live."
            });
        } catch (err) {
            setFeedback({
                type: "error",
                text: err.response?.data?.message || "Failed to save store settings."
            });
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <div className="max-w-4xl space-y-4">
                <div className="h-44 bg-surface-container-lowest border border-outline-variant/70 rounded-sm animate-pulse" />
                <div className="h-44 bg-surface-container-lowest border border-outline-variant/70 rounded-sm animate-pulse" />
            </div>
        );
    }

    if (loadError) {
        return (
            <div className="max-w-lg bg-surface-container-lowest border border-outline-variant rounded-sm p-8 text-center">
                <AlertTriangle className="w-8 h-8 text-[#991B1B] mx-auto mb-2" />
                <p className="text-xs sm:text-sm text-on-surface-variant mb-4">{loadError}</p>
                <button
                    type="button"
                    onClick={fetchSettings}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-sm bg-charcoal text-on-charcoal text-xs font-semibold uppercase tracking-wider cursor-pointer"
                >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Retry</span>
                </button>
            </div>
        );
    }

    return (
        <form onSubmit={handleSubmit} className="space-y-6 max-w-4xl" noValidate>
            {feedback.text && (
                <div
                    role="alert"
                    className={`px-4 py-3 rounded-sm text-xs font-medium flex items-center gap-2 ${
                        feedback.type === "success"
                            ? "bg-emerald-50 border border-emerald-200 text-emerald-800"
                            : "bg-[#FEE2E2] border border-[#FCA5A5] text-[#991B1B]"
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

            {/* Shipping & Payment Policy */}
            <section className="bg-surface-container-lowest border border-outline-variant/80 rounded-sm p-5 sm:p-6 space-y-4">
                <div className="pb-3 border-b border-outline-variant/60">
                    <h2 className="font-headline text-xl font-semibold text-on-surface">
                        Shipping &amp; Payment Configuration
                    </h2>
                    <p className="text-xs text-on-surface-variant">
                        Entered in INR (₹) and stored in integer paise for backend checkout calculation
                    </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                        <label className="block text-xs font-semibold text-on-surface mb-1">
                            Default Shipping Charge (₹ INR) *
                        </label>
                        <input
                            type="number"
                            min="0"
                            step="1"
                            value={form.defaultShippingRupees}
                            onChange={(e) => handleChange("defaultShippingRupees", e.target.value)}
                            className="w-full px-3.5 py-2.5 rounded-sm bg-surface border border-outline-variant text-sm tabular-nums focus:outline-none focus:border-charcoal"
                        />
                        {fieldErrors.defaultShippingRupees && (
                            <p className="text-[11px] text-[#991B1B] mt-1">
                                {fieldErrors.defaultShippingRupees}
                            </p>
                        )}
                    </div>

                    <div>
                        <label className="block text-xs font-semibold text-on-surface mb-1">
                            Free Shipping Threshold (₹ INR) *
                        </label>
                        <input
                            type="number"
                            min="0"
                            step="1"
                            value={form.freeShippingThresholdRupees}
                            onChange={(e) =>
                                handleChange("freeShippingThresholdRupees", e.target.value)
                            }
                            className="w-full px-3.5 py-2.5 rounded-sm bg-surface border border-outline-variant text-sm tabular-nums focus:outline-none focus:border-charcoal"
                        />
                        {fieldErrors.freeShippingThresholdRupees && (
                            <p className="text-[11px] text-[#991B1B] mt-1">
                                {fieldErrors.freeShippingThresholdRupees}
                            </p>
                        )}
                    </div>
                </div>

                <div className="pt-2">
                    <label className="inline-flex items-center gap-3 cursor-pointer">
                        <input
                            type="checkbox"
                            checked={form.codEnabled}
                            onChange={(e) => handleChange("codEnabled", e.target.checked)}
                            className="w-4 h-4 accent-[#1B1B1B]"
                        />
                        <div>
                            <span className="text-xs font-semibold text-on-surface block">
                                Enable Cash on Delivery (COD)
                            </span>
                            <span className="text-[11px] text-on-surface-variant">
                                When disabled, customers can only complete checkout via Razorpay.
                            </span>
                        </div>
                    </label>
                </div>
            </section>

            {/* Brand & Support Details */}
            <section className="bg-surface-container-lowest border border-outline-variant/80 rounded-sm p-5 sm:p-6 space-y-4">
                <div className="pb-3 border-b border-outline-variant/60">
                    <h2 className="font-headline text-xl font-semibold text-on-surface">
                        Store Identity &amp; Support
                    </h2>
                    <p className="text-xs text-on-surface-variant">
                        Displayed on Contact / Concierge pages and storefront metadata
                    </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                        <label className="block text-xs font-semibold text-on-surface mb-1">
                            Store Name *
                        </label>
                        <input
                            type="text"
                            value={form.storeName}
                            onChange={(e) => handleChange("storeName", e.target.value)}
                            className="w-full px-3.5 py-2.5 rounded-sm bg-surface border border-outline-variant text-sm focus:outline-none focus:border-charcoal"
                        />
                        {fieldErrors.storeName && (
                            <p className="text-[11px] text-[#991B1B] mt-1">
                                {fieldErrors.storeName}
                            </p>
                        )}
                    </div>

                    <div>
                        <label className="block text-xs font-semibold text-on-surface mb-1">
                            Support Email
                        </label>
                        <input
                            type="email"
                            value={form.supportEmail}
                            onChange={(e) => handleChange("supportEmail", e.target.value)}
                            placeholder="concierge@aurelia.in"
                            className="w-full px-3.5 py-2.5 rounded-sm bg-surface border border-outline-variant text-sm focus:outline-none focus:border-charcoal"
                        />
                        {fieldErrors.supportEmail && (
                            <p className="text-[11px] text-[#991B1B] mt-1">
                                {fieldErrors.supportEmail}
                            </p>
                        )}
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                        <label className="block text-xs font-semibold text-on-surface mb-1">
                            Support Phone
                        </label>
                        <input
                            type="text"
                            value={form.supportPhone}
                            onChange={(e) => handleChange("supportPhone", e.target.value)}
                            placeholder="+91 98765 43210"
                            className="w-full px-3.5 py-2.5 rounded-sm bg-surface border border-outline-variant text-sm focus:outline-none focus:border-charcoal"
                        />
                        {fieldErrors.supportPhone && (
                            <p className="text-[11px] text-[#991B1B] mt-1">
                                {fieldErrors.supportPhone}
                            </p>
                        )}
                    </div>

                    <div>
                        <label className="block text-xs font-semibold text-on-surface mb-1">
                            Store / Flagship Address
                        </label>
                        <input
                            type="text"
                            value={form.storeAddress}
                            onChange={(e) => handleChange("storeAddress", e.target.value)}
                            placeholder="Kala Ghoda, Fort, Mumbai, Maharashtra 400001"
                            className="w-full px-3.5 py-2.5 rounded-sm bg-surface border border-outline-variant text-sm focus:outline-none focus:border-charcoal"
                        />
                    </div>
                </div>
            </section>

            <div className="flex flex-wrap items-center justify-between gap-4">
                <span className="text-xs text-on-surface-variant">
                    {isDirty ? "You have unsaved settings changes." : "All settings up to date."}
                </span>
                <button
                    type="submit"
                    disabled={saving}
                    className="px-6 py-2.5 rounded-sm bg-charcoal text-on-charcoal hover:bg-primary hover:text-on-primary disabled:opacity-55 text-xs font-semibold uppercase tracking-[0.14em] transition-colors cursor-pointer"
                >
                    {saving ? "Saving Settings..." : "Save Store Settings"}
                </button>
            </div>
        </form>
    );
}
