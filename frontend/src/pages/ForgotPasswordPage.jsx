import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, CheckCircle2, Mail } from "lucide-react";
import API from "../api/api";

export default function ForgotPasswordPage() {
    const [email, setEmail] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [errorMessage, setErrorMessage] = useState("");
    const [submittedMessage, setSubmittedMessage] = useState("");

    const handleSubmit = async (e) => {
        e.preventDefault();
        setErrorMessage("");
        setSubmittedMessage("");

        const trimmedEmail = email.trim().toLowerCase();
        if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
            setErrorMessage("Please enter a valid email address.");
            return;
        }

        setSubmitting(true);
        try {
            const res = await API.post("/auth/forgot-password", { email: trimmedEmail });
            setSubmittedMessage(
                res.data?.message ||
                    "If an account with that email exists, a password reset link has been sent."
            );
        } catch (error) {
            setErrorMessage(
                error.response?.data?.message ||
                    "Unable to process your request right now. Please try again."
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
                        Reset your password
                    </h1>
                    <p className="text-xs sm:text-[13px] text-on-surface-variant leading-relaxed mt-2">
                        Enter the email address associated with your account and we will send you a
                        secure link valid for 15 minutes.
                    </p>
                </div>

                {errorMessage && (
                    <div
                        role="alert"
                        className="mb-5 px-4 py-3 rounded-xl bg-[#FEE2E2] border border-[#FCA5A5] text-[#991B1B] text-xs font-medium"
                    >
                        {errorMessage}
                    </div>
                )}

                {submittedMessage ? (
                    <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-5 text-emerald-900 space-y-3">
                        <div className="flex items-start gap-2.5">
                            <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                            <div className="text-xs leading-relaxed">
                                <p className="font-semibold text-sm mb-1">Check your inbox</p>
                                <p>{submittedMessage}</p>
                            </div>
                        </div>
                        <Link
                            to="/login"
                            className="inline-flex items-center justify-center w-full mt-2 px-5 py-3 rounded-xl bg-charcoal text-on-charcoal text-xs font-semibold uppercase tracking-[0.14em] hover:bg-charcoal/90 transition-colors"
                        >
                            Return to Sign In
                        </Link>
                    </div>
                ) : (
                    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                        <div>
                            <label className="block font-label text-xs font-medium tracking-[0.03em] text-on-surface mb-1.5">
                                Email Address
                            </label>
                            <div className="relative">
                                <Mail className="w-4 h-4 text-outline absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                <input
                                    type="email"
                                    autoComplete="email"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    placeholder="you@example.com"
                                    className="w-full pl-10 pr-4 py-3 rounded-xl bg-surface border border-outline-variant text-sm text-on-surface focus:outline-none focus:border-primary"
                                />
                            </div>
                        </div>

                        <button
                            type="submit"
                            disabled={submitting}
                            className="w-full py-3.5 rounded-xl bg-charcoal text-on-charcoal text-xs font-semibold uppercase tracking-[0.14em] hover:bg-charcoal/90 disabled:opacity-60 transition-colors cursor-pointer"
                        >
                            {submitting ? "Sending Reset Link..." : "Send Reset Link"}
                        </button>
                    </form>
                )}
            </div>
        </div>
    );
}
