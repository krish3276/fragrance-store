import { useEffect, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import {
    ExternalLink,
    LogOut,
    Menu,
    PanelLeftClose,
    PanelLeftOpen,
    X
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { ADMIN_NAV_ITEMS } from "./adminNavConfig";

export default function AdminLayout({ children }) {
    const location = useLocation();
    const navigate = useNavigate();
    const { user, logout } = useAuth();

    const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
    const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

    useEffect(() => {
        setMobileDrawerOpen(false);
    }, [location.pathname]);

    const activeItem =
        ADMIN_NAV_ITEMS.find((item) => location.pathname.startsWith(item.path)) ||
        ADMIN_NAV_ITEMS[0];

    const handleLogout = async () => {
        await logout();
        navigate("/admin/login", { replace: true });
    };

    const initials = (user?.name || "A")
        .split(" ")
        .map((part) => part[0])
        .slice(0, 2)
        .join("")
        .toUpperCase();

    const renderNavList = (isCollapsed = false) => (
        <nav aria-label="Admin navigation" className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
            {ADMIN_NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                    <NavLink
                        key={item.path}
                        to={item.path}
                        title={isCollapsed ? item.label : undefined}
                        className={({ isActive }) =>
                            `flex items-center gap-3 px-3 py-2.5 rounded-sm text-xs font-medium tracking-wide transition-colors ${
                                isActive
                                    ? "bg-charcoal text-on-charcoal"
                                    : "text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface"
                            } ${isCollapsed ? "justify-center" : ""}`
                        }
                    >
                        {({ isActive }) => (
                            <>
                                <Icon
                                    className={`w-4 h-4 shrink-0 ${
                                        isActive ? "text-gold-on-dark" : "text-primary-text"
                                    }`}
                                />
                                {!isCollapsed && <span className="truncate">{item.label}</span>}
                            </>
                        )}
                    </NavLink>
                );
            })}
        </nav>
    );

    const renderSidebarFooter = (isCollapsed = false) => (
        <div className="p-3 border-t border-outline-variant/70 space-y-1">
            <Link
                to="/"
                title={isCollapsed ? "View Storefront" : undefined}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-sm text-xs font-medium text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface transition-colors ${
                    isCollapsed ? "justify-center" : ""
                }`}
            >
                <ExternalLink className="w-4 h-4 shrink-0 text-primary-text" />
                {!isCollapsed && <span>View Storefront</span>}
            </Link>
            <button
                type="button"
                onClick={handleLogout}
                title={isCollapsed ? "Sign Out" : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-sm text-xs font-medium text-[#991B1B] hover:bg-[#FEE2E2]/60 transition-colors cursor-pointer ${
                    isCollapsed ? "justify-center" : ""
                }`}
            >
                <LogOut className="w-4 h-4 shrink-0" />
                {!isCollapsed && <span>Sign Out</span>}
            </button>
        </div>
    );

    return (
        <div className="min-h-screen bg-surface text-on-surface flex">
            {/* Desktop Sidebar */}
            <aside
                className={`hidden lg:flex flex-col shrink-0 bg-surface-container-lowest border-r border-outline-variant/80 sticky top-0 h-screen transition-[width] duration-200 ${
                    sidebarCollapsed ? "w-[72px]" : "w-64"
                }`}
            >
                <div
                    className={`h-16 px-4 border-b border-outline-variant/70 flex items-center ${
                        sidebarCollapsed ? "justify-center" : "justify-between"
                    }`}
                >
                    {!sidebarCollapsed && (
                        <Link to="/admin/dashboard" className="flex flex-col">
                            <span className="font-display text-lg font-semibold tracking-[0.18em] text-on-surface leading-none">
                                AURELIA
                            </span>
                            <span className="font-label text-[9px] uppercase tracking-[0.22em] text-primary-text mt-1">
                                Admin Console
                            </span>
                        </Link>
                    )}
                    <button
                        type="button"
                        onClick={() => setSidebarCollapsed((prev) => !prev)}
                        aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                        className="p-1.5 rounded-sm text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low transition-colors cursor-pointer"
                    >
                        {sidebarCollapsed ? (
                            <PanelLeftOpen className="w-4 h-4" />
                        ) : (
                            <PanelLeftClose className="w-4 h-4" />
                        )}
                    </button>
                </div>

                {renderNavList(sidebarCollapsed)}
                {renderSidebarFooter(sidebarCollapsed)}
            </aside>

            {/* Mobile Slide-Over Drawer */}
            {mobileDrawerOpen && (
                <div className="fixed inset-0 z-50 lg:hidden flex">
                    <div
                        onClick={() => setMobileDrawerOpen(false)}
                        className="fixed inset-0 bg-charcoal/50 backdrop-blur-xs"
                    />
                    <aside className="relative z-10 w-72 max-w-[85vw] bg-surface-container-lowest h-full flex flex-col border-r border-outline-variant shadow-xl">
                        <div className="h-16 px-4 border-b border-outline-variant/70 flex items-center justify-between">
                            <Link to="/admin/dashboard" className="flex flex-col">
                                <span className="font-display text-lg font-semibold tracking-[0.18em] text-on-surface leading-none">
                                    AURELIA
                                </span>
                                <span className="font-label text-[9px] uppercase tracking-[0.22em] text-primary-text mt-1">
                                    Admin Console
                                </span>
                            </Link>
                            <button
                                type="button"
                                onClick={() => setMobileDrawerOpen(false)}
                                aria-label="Close navigation menu"
                                className="p-1.5 rounded-sm text-on-surface-variant hover:text-on-surface cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {renderNavList(false)}
                        {renderSidebarFooter(false)}
                    </aside>
                </div>
            )}

            {/* Main Content Shell */}
            <div className="flex-1 min-w-0 flex flex-col">
                <header className="h-16 bg-surface-container-lowest border-b border-outline-variant/80 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
                    <div className="flex items-center gap-3 min-w-0">
                        <button
                            type="button"
                            onClick={() => setMobileDrawerOpen(true)}
                            aria-label="Open navigation menu"
                            className="lg:hidden p-2 -ml-1 rounded-sm border border-outline-variant text-on-surface hover:bg-surface-container-low cursor-pointer"
                        >
                            <Menu className="w-4 h-4" />
                        </button>
                        <div className="min-w-0">
                            <h1 className="font-headline text-xl sm:text-2xl font-semibold text-on-surface truncate leading-tight">
                                {activeItem.label}
                            </h1>
                            <p className="hidden sm:block text-[11px] text-on-surface-variant truncate">
                                {activeItem.subtitle}
                            </p>
                        </div>
                    </div>

                    {/* Admin Profile & Logout */}
                    <div className="flex items-center gap-3 sm:gap-4 shrink-0">
                        <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-full bg-charcoal text-gold-on-dark flex items-center justify-center text-[11px] font-semibold tracking-wider shrink-0">
                                {initials}
                            </div>
                            <div className="hidden md:flex flex-col text-left leading-tight">
                                <span className="text-xs font-semibold text-on-surface">
                                    {user?.name || "Administrator"}
                                </span>
                                <span className="text-[10px] text-on-surface-variant">
                                    {user?.email}
                                </span>
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={handleLogout}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-outline-variant text-[11px] font-semibold uppercase tracking-wider text-on-surface hover:border-charcoal hover:bg-surface-container-low transition-colors cursor-pointer"
                        >
                            <LogOut className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Logout</span>
                        </button>
                    </div>
                </header>

                <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
            </div>
        </div>
    );
}
