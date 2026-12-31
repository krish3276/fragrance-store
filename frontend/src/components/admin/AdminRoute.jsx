import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { ShieldAlert } from "lucide-react";
import { useAuth } from "../../context/AuthContext";

/**
 * Protects all /admin/* routes.
 * Waits for AuthContext profile hydration before deciding, so page refreshes
 * keep authenticated admins signed in while blocking unauthenticated or customer accounts.
 */
export default function AdminRoute({ children }) {
    const location = useLocation();
    const navigate = useNavigate();
    const { user, loading, logout } = useAuth();

    if (loading) {
        return (
            <div className="min-h-screen bg-surface flex flex-col items-center justify-center gap-3 px-6">
                <div className="w-7 h-7 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                <p className="text-xs uppercase tracking-[0.18em] text-on-surface-variant font-medium">
                    Verifying Admin Session
                </p>
            </div>
        );
    }

    if (!user) {
        return <Navigate to="/admin/login" state={{ from: location }} replace />;
    }

    if (user.role !== "admin") {
        return (
            <div className="min-h-screen bg-surface flex items-center justify-center px-5 py-12">
                <div className="max-w-md w-full bg-surface-container-lowest border border-outline-variant rounded-sm p-8 text-center">
                    <ShieldAlert className="w-9 h-9 text-[#991B1B] mx-auto mb-3" />
                    <p className="font-label text-[10px] font-semibold uppercase tracking-[0.2em] text-primary-text mb-1">
                        Restricted Area
                    </p>
                    <h1 className="font-headline text-2xl font-semibold text-on-surface mb-2">
                        Administrator Access Required
                    </h1>
                    <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed mb-6">
                        You are currently signed in as <strong>{user.email}</strong> ({user.role}).
                        Customer accounts cannot access the Aurelia management console.
                    </p>
                    <div className="flex flex-col sm:flex-row gap-3">
                        <Link
                            to="/"
                            className="flex-1 py-2.5 px-4 rounded-sm border border-outline-variant text-xs font-semibold uppercase tracking-[0.12em] text-on-surface hover:border-charcoal transition-colors"
                        >
                            Return to Store
                        </Link>
                        <button
                            type="button"
                            onClick={async () => {
                                await logout();
                                navigate("/admin/login", { replace: true });
                            }}
                            className="flex-1 py-2.5 px-4 rounded-sm bg-charcoal text-on-charcoal text-xs font-semibold uppercase tracking-[0.12em] hover:bg-primary hover:text-on-primary transition-colors cursor-pointer"
                        >
                            Switch Account
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    return children;
}
