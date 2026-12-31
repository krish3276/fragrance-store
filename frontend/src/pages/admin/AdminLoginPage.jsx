import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { Eye, EyeOff, Lock, Mail, ShieldCheck } from "lucide-react";
import { useAuth } from "../../context/AuthContext";

export default function AdminLoginPage() {
    const navigate = useNavigate();
    const location = useLocation();
    const { user, loading, login, logout } = useAuth();

    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [errorMessage, setErrorMessage] = useState("");

    if (loading) {
        return (
            <div className="min-h-screen bg-surface flex items-center justify-center px-6">
                <div className="w-7 h-7 border-2 border-primary border-t-transparent rounded-full animate-spin" />
            </div>
        );
    }

    if (user && user.role === "admin") {
        const target = location.state?.from?.pathname || "/admin/dashboard";
        return <Navigate to={target} replace />;
    }

    const handleSubmit = async (e) => {
        e.preventDefault();
        setErrorMessage("");

        const trimmedEmail = email.trim().toLowerCase();
        if (!trimmedEmail || !password) {
            setErrorMessage("Please enter your administrator email and password.");
            return;
        }

        setSubmitting(true);
        try {
            const loggedInUser = await login({ email: trimmedEmail, password });
            if (loggedInUser?.role !== "admin") {
                await logout();
                setErrorMessage(
                    "Access denied. Administrator privileges are required for this portal."
                );
                return;
            }
            const target = location.state?.from?.pathname || "/admin/dashboard";
            navigate(target, { replace: true });
        } catch (error) {
            setErrorMessage(
                error.response?.data?.message || "Invalid administrator credentials."
            );
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="min-h-screen bg-surface flex flex-col items-center justify-center px-5 py-12">
            <div className="w-full max-w-md bg-surface-container-lowest border border-outline-variant rounded-sm p-7 sm:p-9">
                <div className="pb-6 mb-6 border-b border-outline-variant/60 flex items-center justify-between">
                    <div>
                        <span className="font-display text-2xl font-semibold tracking-[0.18em] text-on-surface block leading-none">
                            AURELIA
                        </span>
                        <span className="font-label text-[10px] uppercase tracking-[0.22em] text-primary-text mt-1 block">
                            Management Console
                        </span>
                    </div>
                    <ShieldCheck className="w-6 h-6 text-primary-text" />
                </div>

                {user && user.role !== "admin" && (
                    <div className="mb-5 p-4 rounded-sm bg-surface-container-low border border-outline-variant text-xs text-on-surface-variant space-y-2.5">
                        <p>
                            Currently signed in as customer <strong>{user.email}</strong>. Sign out
                            to authenticate with an administrator account.
                        </p>
                        <button
                            type="button"
                            onClick={logout}
                            className="px-3.5 py-1.5 rounded-sm bg-charcoal text-on-charcoal text-[11px] font-semibold uppercase tracking-wider cursor-pointer"
                        >
                            Sign Out Customer Session
                        </button>
                    </div>
                )}

                <div className="mb-6">
                    <h1 className="font-headline text-2xl sm:text-3xl font-semibold text-on-surface">
                        Administrator Sign In
                    </h1>
                    <p className="text-xs text-on-surface-variant mt-1">
                        Authorized personnel only. All actions are verified server-side.
                    </p>
                </div>

                {errorMessage && (
                    <div
                        role="alert"
                        className="mb-5 px-3.5 py-2.5 rounded-sm bg-[#FEE2E2] border border-[#FCA5A5] text-[#991B1B] text-xs font-medium"
                    >
                        {errorMessage}
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                    <div>
                        <label className="block font-label text-xs font-medium text-on-surface mb-1.5">
                            Admin Email
                        </label>
                        <div className="relative">
                            <Mail className="w-4 h-4 text-outline absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                                type="email"
                                autoComplete="email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                placeholder="admin@aurelia.in"
                                className="w-full pl-10 pr-4 py-2.5 rounded-sm bg-surface border border-outline-variant text-sm text-on-surface focus:outline-none focus:border-charcoal"
                            />
                        </div>
                    </div>

                    <div>
                        <label className="block font-label text-xs font-medium text-on-surface mb-1.5">
                            Password
                        </label>
                        <div className="relative">
                            <Lock className="w-4 h-4 text-outline absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                                type={showPassword ? "text" : "password"}
                                autoComplete="current-password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                placeholder="Enter password"
                                className="w-full pl-10 pr-10 py-2.5 rounded-sm bg-surface border border-outline-variant text-sm text-on-surface focus:outline-none focus:border-charcoal"
                            />
                            <button
                                type="button"
                                onClick={() => setShowPassword((prev) => !prev)}
                                aria-label={showPassword ? "Hide password" : "Show password"}
                                className="absolute right-3 top-1/2 -translate-y-1/2 text-outline hover:text-on-surface cursor-pointer"
                            >
                                {showPassword ? (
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
                        className="w-full py-3 rounded-sm bg-charcoal text-on-charcoal hover:bg-primary hover:text-on-primary disabled:opacity-60 font-label text-xs font-semibold uppercase tracking-[0.14em] transition-colors cursor-pointer"
                    >
                        {submitting ? "Verifying..." : "Sign In to Console"}
                    </button>
                </form>

                <div className="mt-6 pt-5 border-t border-outline-variant/60 text-center">
                    <Link
                        to="/"
                        className="text-xs font-medium text-on-surface-variant hover:text-on-surface transition-colors"
                    >
                        ← Back to Aurelia Storefront
                    </Link>
                </div>
            </div>
        </div>
    );
}
