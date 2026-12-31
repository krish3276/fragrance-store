import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, CheckCircle2, Eye, EyeOff, Lock } from "lucide-react";
import API from "../api/api";

export default function ResetPasswordPage() {
    const { token } = useParams();
    const navigate = useNavigate();

    const [newPassword, setNewPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [showNew, setShowNew] = useState(false);
    const [showConfirm, setShowConfirm] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [errorMessage, setErrorMessage] = useState("");
    const [successMessage, setSuccessMessage] = useState("");

    useEffect(() => {
        if (!successMessage) return undefined;
        const timer = setTimeout(() => {
            navigate("/login", { replace: true });
        }, 2200);
        return () => clearTimeout(timer);
    }, [successMessage, navigate]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setErrorMessage("");
        setSuccessMessage("");

        if (!token) {
            setErrorMessage("Reset token is missing from the URL.");
            return;
        }

        if (newPassword.length < 6) {
            setErrorMessage("New password must be at least 6 characters.");
            return;
        }

        if (newPassword !== confirmPassword) {
            setErrorMessage("Passwords do not match.");
            return;
        }

        setSubmitting(true);
        try {
            const res = await API.post(`/auth/reset-password/${encodeURIComponent(token)}`, {
                newPassword
            });
            setSuccessMessage(
                res.data?.message ||
                    "Password has been reset successfully. Please log in with your new password."
            );
        } catch (error) {
            setErrorMessage(
                error.response?.data?.message ||
                    "This reset link is invalid or has expired. Please request a new one."
            );
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="min-h-screen bg-surface flex items-center justify-center px-5 py-12">
            <div className="w-full max-w-md bg-surface-container-lowest border border-outline-variant/70 rounded-2xl p-7 sm:p-9 shadow-[0_24px_60px_-24px_rgba(23,21,19,0.12)]">
                <div className="mb-7">
                    <Link
                        to="/login"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.1em] text-on-surface-variant hover:text-primary transition-colors"
                    >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>Back to Sign In</span>
                    </Link>
                </div>

                <div className="mb-6">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-primary mb-1.5">
                        Aurelia Maison de Parfum
                    </p>
                    <h1 className="font-headline text-3xl text-on-surface leading-tight">
                        Set a new password
                    </h1>
                    <p className="text-xs sm:text-[13px] text-on-surface-variant leading-relaxed mt-2">
                        Choose a strong password of at least 6 characters to secure your account.
                    </p>
                </div>

                {errorMessage && (
                    <div
                        role="alert"
                        className="mb-5 px-4 py-3 rounded-xl bg-[#FEE2E2] border border-[#FCA5A5] text-[#991B1B] text-xs font-medium space-y-2"
                    >
                        <p>{errorMessage}</p>
                        <Link
                            to="/forgot-password"
                            className="inline-block underline font-semibold text-[#7F1D1D]"
                        >
                            Request a new reset link
                        </Link>
                    </div>
                )}

                {successMessage ? (
                    <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-5 text-emerald-900 space-y-3">
                        <div className="flex items-start gap-2.5">
                            <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                            <div className="text-xs leading-relaxed">
                                <p className="font-semibold text-sm mb-1">Password updated</p>
                                <p>{successMessage}</p>
                            </div>
                        </div>
                        <Link
                            to="/login"
                            className="inline-flex items-center justify-center w-full mt-2 px-5 py-3 rounded-xl bg-charcoal text-on-charcoal text-xs font-semibold uppercase tracking-[0.14em] hover:bg-charcoal/90 transition-colors"
                        >
                            Sign In Now
                        </Link>
                    </div>
                ) : (
                    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                        <div>
                            <label className="block font-label text-xs font-medium tracking-[0.03em] text-on-surface mb-1.5">
                                New Password
                            </label>
                            <div className="relative">
                                <Lock className="w-4 h-4 text-outline absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                <input
                                    type={showNew ? "text" : "password"}
                                    autoComplete="new-password"
                                    value={newPassword}
                                    onChange={(e) => setNewPassword(e.target.value)}
                                    placeholder="Minimum 6 characters"
                                    className="w-full pl-10 pr-11 py-3 rounded-xl bg-surface border border-outline-variant text-sm text-on-surface focus:outline-none focus:border-primary"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowNew((prev) => !prev)}
                                    aria-label="Toggle password visibility"
                                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-outline hover:text-on-surface cursor-pointer"
                                >
                                    {showNew ? (
                                        <EyeOff className="w-4 h-4" />
                                    ) : (
                                        <Eye className="w-4 h-4" />
                                    )}
                                </button>
                            </div>
                        </div>

                        <div>
                            <label className="block font-label text-xs font-medium tracking-[0.03em] text-on-surface mb-1.5">
                                Confirm New Password
                            </label>
                            <div className="relative">
                                <Lock className="w-4 h-4 text-outline absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                <input
                                    type={showConfirm ? "text" : "password"}
                                    autoComplete="new-password"
                                    value={confirmPassword}
                                    onChange={(e) => setConfirmPassword(e.target.value)}
                                    placeholder="Re-enter new password"
                                    className="w-full pl-10 pr-11 py-3 rounded-xl bg-surface border border-outline-variant text-sm text-on-surface focus:outline-none focus:border-primary"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowConfirm((prev) => !prev)}
                                    aria-label="Toggle confirm password visibility"
                                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-outline hover:text-on-surface cursor-pointer"
                                >
                                    {showConfirm ? (
                                        <EyeOff className="w-4 h-4" />
                                    ) : (
                                        <Eye className="w-4 h-4" />
                                    )}
                                </button>
                            </div>
                        </div>

                        <button
                            type="submit"
                            disabled={submitting}
                            className="w-full py-3.5 rounded-xl bg-charcoal text-on-charcoal text-xs font-semibold uppercase tracking-[0.14em] hover:bg-charcoal/90 disabled:opacity-60 transition-colors cursor-pointer"
                        >
                            {submitting ? "Updating Password..." : "Reset Password"}
                        </button>
                    </form>
                )}
            </div>
        </div>
    );
}
