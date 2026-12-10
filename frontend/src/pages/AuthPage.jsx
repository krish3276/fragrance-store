import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, Eye, EyeOff, Lock, Mail, Phone, User } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import authEditorialImg from "../assets/auth-editorial.jpg";

export default function AuthPage({ initialMode = "login" }) {
    const location = useLocation();
    const navigate = useNavigate();
    const { user, login, signup } = useAuth();

    const [mode, setMode] = useState(
        location.pathname === "/signup" ? "register" : initialMode
    );
    const [showPassword, setShowPassword] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [errorMessage, setErrorMessage] = useState("");

    const [form, setForm] = useState({
        name: "",
        email: "",
        phone: "",
        password: ""
    });

    useEffect(() => {
        if (location.pathname === "/signup") {
            setMode("register");
        } else if (location.pathname === "/login") {
            setMode("login");
        }
        setErrorMessage("");
    }, [location.pathname]);

    useEffect(() => {
        if (user) {
            navigate(user.role === "admin" ? "/admin" : "/", { replace: true });
        }
    }, [user, navigate]);

    const isRegister = mode === "register";

    const switchMode = (nextMode) => {
        setMode(nextMode);
        setErrorMessage("");
        navigate(nextMode === "register" ? "/signup" : "/login", { replace: true });
    };

    const handleChange = (e) => {
        const { name, value } = e.target;
        setForm((prev) => ({ ...prev, [name]: value }));
        if (errorMessage) setErrorMessage("");
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setErrorMessage("");

        const trimmedEmail = form.email.trim();
        if (!trimmedEmail || !form.password) {
            setErrorMessage("Please enter your email address and password.");
            return;
        }

        if (isRegister && !form.name.trim()) {
            setErrorMessage("Please enter your full name to create an account.");
            return;
        }

        if (form.password.length < 6) {
            setErrorMessage("Password must be at least 6 characters.");
            return;
        }

        setSubmitting(true);
        try {
            if (isRegister) {
                await signup({
                    name: form.name.trim(),
                    email: trimmedEmail,
                    password: form.password,
                    ...(form.phone.trim() ? { phone: form.phone.trim() } : {})
                });
            } else {
                await login({
                    email: trimmedEmail,
                    password: form.password
                });
            }
        } catch (err) {
            const apiMsg =
                err.response?.data?.errors?.[0]?.message ||
                err.response?.data?.message ||
                "Unable to complete request. Please try again.";
            setErrorMessage(apiMsg);
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="min-h-screen lg:h-screen lg:overflow-hidden grid grid-cols-1 lg:grid-cols-12 bg-surface text-on-surface">
            {/* Left: Modern Framed Editorial Campaign Panel */}
            <aside className="lg:col-span-6 p-3 sm:p-5 lg:p-6 lg:pr-0 flex">
                <div className="relative w-full min-h-[300px] lg:h-[calc(100vh-3rem)] rounded-2xl overflow-hidden bg-charcoal shadow-[0_24px_60px_-24px_rgba(27,27,27,0.45)] flex flex-col justify-between">
                    <img
                        src={authEditorialImg}
                        alt="Aurelia crystal extrait de parfum flacon"
                        className="absolute inset-0 w-full h-full object-cover object-center"
                    />

                    {/* Subtle top & bottom gradient scrims only — keeps center crystal bottle crisp */}
                    <div className="absolute inset-0 bg-gradient-to-b from-charcoal/55 via-transparent to-charcoal/85" />

                    {/* Top Brand Header */}
                    <div className="relative z-10 p-7 sm:p-10 flex items-center justify-between">
                        <Link to="/" className="inline-flex flex-col w-fit group">
                            <span className="font-display text-2xl sm:text-3xl font-semibold text-gold-on-dark tracking-[0.26em] uppercase">
                                AURELIA
                            </span>
                            <span className="font-label text-[9px] tracking-[0.38em] text-on-charcoal/75 uppercase mt-1">
                                Maison de Parfum
                            </span>
                        </Link>
                    </div>

                    {/* Bottom Minimalist Editorial Caption */}
                    <div className="relative z-10 p-7 sm:p-10">
                        <div className="max-w-sm backdrop-blur-md bg-charcoal/45 border border-on-charcoal/15 rounded-xl p-6 flex flex-col gap-2">
                            <span className="font-label text-[10px] font-semibold uppercase tracking-[0.24em] text-gold-on-dark">
                                The Private Atelier
                            </span>
                            <h2 className="font-headline text-3xl sm:text-[36px] leading-[1.12] font-medium text-on-charcoal">
                                The art of <em className="italic font-normal text-gold-on-dark">lasting</em> presence.
                            </h2>
                            <p className="font-body text-xs sm:text-[13px] leading-relaxed text-on-charcoal/80">
                                {isRegister
                                    ? "Curate your personal fragrance wardrobe and unlock private reserve editions."
                                    : "Return to your saved scents, curated wardrobe, and order history."}
                            </p>
                        </div>
                    </div>
                </div>
            </aside>

            {/* Right: Clean Modern Auth Form */}
            <main className="lg:col-span-6 flex items-center justify-center px-5 py-6 sm:p-8 lg:p-10 bg-surface">
                <div className="w-full max-w-[440px] bg-surface-container-lowest border border-outline-variant/70 rounded-2xl p-6 sm:p-7 shadow-[0_16px_48px_-24px_rgba(27,27,27,0.14)] flex flex-col gap-4">
                    {/* Segmented Pill Tabs */}
                    <div className="grid grid-cols-2 p-1 rounded-lg bg-surface-container-low border border-outline-variant/50" role="tablist">
                        <button
                            type="button"
                            role="tab"
                            aria-selected={!isRegister}
                            onClick={() => switchMode("login")}
                            className={`py-2 rounded-md font-label text-xs font-semibold uppercase tracking-[0.08em] transition-all cursor-pointer ${
                                !isRegister
                                    ? "bg-surface-container-lowest text-on-surface shadow-sm"
                                    : "text-on-surface-variant hover:text-on-surface"
                            }`}
                        >
                            Sign In
                        </button>
                        <button
                            type="button"
                            role="tab"
                            aria-selected={isRegister}
                            onClick={() => switchMode("register")}
                            className={`py-2 rounded-md font-label text-xs font-semibold uppercase tracking-[0.08em] transition-all cursor-pointer ${
                                isRegister
                                    ? "bg-surface-container-lowest text-on-surface shadow-sm"
                                    : "text-on-surface-variant hover:text-on-surface"
                            }`}
                        >
                            Create Account
                        </button>
                    </div>

                    {/* Heading */}
                    <div className="flex flex-col gap-1">
                        <h1 className="font-headline text-2xl sm:text-[32px] leading-tight font-semibold text-on-surface">
                            {isRegister ? "Create your account" : "Welcome back"}
                        </h1>
                        <p className="font-body text-xs sm:text-[13px] leading-relaxed text-on-surface-variant">
                            {isRegister
                                ? "Enter your details to begin with Aurelia."
                                : "Sign in with your email and password to continue."}
                        </p>
                    </div>

                    {/* Error Alert */}
                    {errorMessage && (
                        <div
                            role="alert"
                            className="px-3.5 py-2.5 rounded-lg bg-[#FEE2E2] border border-[#FCA5A5] text-[#991B1B] text-xs font-medium"
                        >
                            {errorMessage}
                        </div>
                    )}

                    {/* Form */}
                    <form onSubmit={handleSubmit} className="flex flex-col gap-3.5" noValidate>
                        {isRegister && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <label className="flex flex-col gap-1">
                                    <span className="font-label text-xs font-medium tracking-[0.03em] text-on-surface">
                                        Full Name
                                    </span>
                                    <div className="relative">
                                        <User className="w-4 h-4 text-outline absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                        <input
                                            type="text"
                                            name="name"
                                            autoComplete="name"
                                            value={form.name}
                                            onChange={handleChange}
                                            placeholder="Ananya Sharma"
                                            className="w-full pl-10 pr-3 py-2.5 rounded-lg border border-outline-variant bg-surface/60 font-body text-sm text-on-surface placeholder:text-outline/70 focus:outline-none focus:bg-surface-container-lowest focus:border-champagne-gold focus:ring-1 focus:ring-champagne-gold transition-all"
                                        />
                                    </div>
                                </label>

                                <label className="flex flex-col gap-1">
                                    <div className="flex items-center justify-between">
                                        <span className="font-label text-xs font-medium tracking-[0.03em] text-on-surface">
                                            Phone
                                        </span>
                                        <span className="text-[11px] text-on-surface-variant">Optional</span>
                                    </div>
                                    <div className="relative">
                                        <Phone className="w-4 h-4 text-outline absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                        <input
                                            type="tel"
                                            name="phone"
                                            autoComplete="tel"
                                            value={form.phone}
                                            onChange={handleChange}
                                            placeholder="+91 98765 43210"
                                            className="w-full pl-10 pr-3 py-2.5 rounded-lg border border-outline-variant bg-surface/60 font-body text-sm text-on-surface placeholder:text-outline/70 focus:outline-none focus:bg-surface-container-lowest focus:border-champagne-gold focus:ring-1 focus:ring-champagne-gold transition-all"
                                        />
                                    </div>
                                </label>
                            </div>
                        )}

                        <label className="flex flex-col gap-1">
                            <span className="font-label text-xs font-medium tracking-[0.03em] text-on-surface">
                                Email Address
                            </span>
                            <div className="relative">
                                <Mail className="w-4 h-4 text-outline absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                <input
                                    type="email"
                                    name="email"
                                    autoComplete="email"
                                    value={form.email}
                                    onChange={handleChange}
                                    placeholder="you@example.com"
                                    className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-outline-variant bg-surface/60 font-body text-sm text-on-surface placeholder:text-outline/70 focus:outline-none focus:bg-surface-container-lowest focus:border-champagne-gold focus:ring-1 focus:ring-champagne-gold transition-all"
                                />
                            </div>
                        </label>

                        <label className="flex flex-col gap-1">
                            <div className="flex items-center justify-between">
                                <span className="font-label text-xs font-medium tracking-[0.03em] text-on-surface">
                                    Password
                                </span>
                                {!isRegister && (
                                    <Link
                                        to="/forgot-password"
                                        className="text-xs font-medium text-primary-text hover:text-on-surface underline underline-offset-2 transition-colors"
                                    >
                                        Forgot password?
                                    </Link>
                                )}
                            </div>
                            <div className="relative">
                                <Lock className="w-4 h-4 text-outline absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                <input
                                    type={showPassword ? "text" : "password"}
                                    name="password"
                                    autoComplete={isRegister ? "new-password" : "current-password"}
                                    value={form.password}
                                    onChange={handleChange}
                                    placeholder={isRegister ? "Minimum 6 characters" : "Enter your password"}
                                    className="w-full pl-10 pr-11 py-2.5 rounded-lg border border-outline-variant bg-surface/60 font-body text-sm text-on-surface placeholder:text-outline/70 focus:outline-none focus:bg-surface-container-lowest focus:border-champagne-gold focus:ring-1 focus:ring-champagne-gold transition-all"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword((prev) => !prev)}
                                    aria-label={showPassword ? "Hide password" : "Show password"}
                                    className="absolute right-3 top-1/2 -translate-y-1/2 text-outline hover:text-on-surface p-1 cursor-pointer"
                                >
                                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                </button>
                            </div>
                        </label>

                        <button
                            type="submit"
                            disabled={submitting}
                            className="mt-1 w-full py-3 px-5 rounded-lg bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-60 disabled:cursor-not-allowed font-label text-xs font-semibold uppercase tracking-[0.1em] flex items-center justify-center gap-2 shadow-sm transition-all duration-150 cursor-pointer"
                        >
                            <span>
                                {submitting
                                    ? isRegister
                                        ? "Creating Account..."
                                        : "Signing In..."
                                    : isRegister
                                      ? "Create Account"
                                      : "Sign In"}
                            </span>
                            {!submitting && <ArrowRight className="w-4 h-4" />}
                        </button>
                    </form>

                    {/* Footer Switch Link */}
                    <div className="pt-3 border-t border-outline-variant/60 text-center text-xs text-on-surface-variant">
                        {isRegister ? (
                            <>
                                Already have an Aurelia account?{" "}
                                <button
                                    type="button"
                                    onClick={() => switchMode("login")}
                                    className="font-semibold text-on-surface underline underline-offset-2 hover:text-primary-text cursor-pointer"
                                >
                                    Sign in
                                </button>
                            </>
                        ) : (
                            <>
                                New to Aurelia?{" "}
                                <button
                                    type="button"
                                    onClick={() => switchMode("register")}
                                    className="font-semibold text-on-surface underline underline-offset-2 hover:text-primary-text cursor-pointer"
                                >
                                    Create an account
                                </button>
                            </>
                        )}
                    </div>
                </div>
            </main>
        </div>
    );
}
