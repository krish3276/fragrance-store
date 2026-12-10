import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import {
    ChevronDown,
    Heart,
    LayoutDashboard,
    LogOut,
    Menu,
    Package,
    Search,
    ShoppingBag,
    User,
    X
} from "lucide-react";
import API from "../api/api";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import { useWishlist } from "../context/WishlistContext";

const NAV_LINKS = [
    { label: "Shop All", to: "/shop" },
    { label: "Men", to: "/shop?gender=Men" },
    { label: "Women", to: "/shop?gender=Women" },
    { label: "Unisex", to: "/shop?gender=Unisex" },
    { label: "Collections", to: "/collections" }
];

export default function Navbar() {
    const navigate = useNavigate();
    const { user, logout } = useAuth();
    const { itemCount } = useCart();
    const { wishlistCount } = useWishlist();

    const [announcement, setAnnouncement] = useState(null);
    const [mobileOpen, setMobileOpen] = useState(false);
    const [searchOpen, setSearchOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState("");
    const [accountMenuOpen, setAccountMenuOpen] = useState(false);

    const accountMenuRef = useRef(null);
    const searchInputRef = useRef(null);

    useEffect(() => {
        let mounted = true;
        API.get("/content")
            .then((res) => {
                if (mounted) {
                    const bar = res.data?.data?.content?.announcementBar;
                    if (bar?.enabled && bar?.text) {
                        setAnnouncement(bar);
                    }
                }
            })
            .catch(() => {});
        return () => {
            mounted = false;
        };
    }, []);

    useEffect(() => {
        if (searchOpen && searchInputRef.current) {
            searchInputRef.current.focus();
        }
    }, [searchOpen]);

    useEffect(() => {
        const handleClickOutside = (e) => {
            if (accountMenuRef.current && !accountMenuRef.current.contains(e.target)) {
                setAccountMenuOpen(false);
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    const handleSearchSubmit = (e) => {
        e.preventDefault();
        const trimmed = searchQuery.trim();
        setSearchOpen(false);
        setMobileOpen(false);
        navigate(trimmed ? `/shop?search=${encodeURIComponent(trimmed)}` : "/shop");
    };

    const handleLogout = () => {
        setAccountMenuOpen(false);
        setMobileOpen(false);
        logout();
        navigate("/");
    };

    return (
        <header className="sticky top-0 z-40 w-full">
            {/* Classic Top Announcement Strip */}
            <div className="bg-charcoal text-on-charcoal px-4 py-2 text-center border-b border-gold-on-dark/20">
                {announcement ? (
                    <Link
                        to={announcement.link || "/shop"}
                        className="font-label text-[11px] tracking-[0.18em] uppercase text-gold-on-dark hover:text-on-charcoal transition-colors"
                    >
                        {announcement.text}
                    </Link>
                ) : (
                    <p className="font-label text-[11px] tracking-[0.18em] uppercase text-gold-on-dark">
                        Complimentary Delivery Across India on Orders Above ₹999
                    </p>
                )}
            </div>

            {/* Main 3-Zone Classic Navigation Bar */}
            <div className="bg-surface/95 backdrop-blur-md border-b border-outline-variant/70">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-[72px] grid grid-cols-3 lg:grid-cols-12 items-center gap-4">
                    {/* Left: Mobile Menu Button + Desktop Nav Links */}
                    <div className="lg:col-span-5 flex items-center gap-6">
                        <button
                            type="button"
                            onClick={() => setMobileOpen(true)}
                            aria-label="Open navigation menu"
                            className="lg:hidden p-2 -ml-2 text-on-surface hover:text-primary-text transition-colors cursor-pointer"
                        >
                            <Menu className="w-5 h-5" />
                        </button>

                        <nav className="hidden lg:flex items-center gap-6" aria-label="Primary">
                            {NAV_LINKS.map((item) => (
                                <NavLink
                                    key={item.label}
                                    to={item.to}
                                    className={({ isActive }) =>
                                        `relative py-1 font-label text-[11px] font-semibold uppercase tracking-[0.16em] transition-colors whitespace-nowrap ${
                                            isActive
                                                ? "text-on-surface after:absolute after:left-0 after:right-0 after:-bottom-0.5 after:h-[1.5px] after:bg-champagne-gold"
                                                : "text-on-surface-variant hover:text-on-surface"
                                        }`
                                    }
                                >
                                    {item.label}
                                </NavLink>
                            ))}
                        </nav>
                    </div>

                    {/* Center: Iconic Serif Brand Wordmark */}
                    <div className="lg:col-span-2 flex justify-center">
                        <Link to="/" className="inline-flex flex-col items-center group">
                            <span className="font-display text-2xl sm:text-[28px] font-semibold tracking-[0.26em] text-on-surface uppercase leading-none group-hover:text-primary-text transition-colors">
                                AURELIA
                            </span>
                            <span className="font-label text-[8px] tracking-[0.38em] text-on-surface-variant uppercase mt-1">
                                Maison de Parfum
                            </span>
                        </Link>
                    </div>

                    {/* Right: Utility Icons & Account */}
                    <div className="lg:col-span-5 flex items-center justify-end gap-2 sm:gap-4">
                        {/* Search Trigger */}
                        <button
                            type="button"
                            onClick={() => setSearchOpen((prev) => !prev)}
                            aria-label="Search fragrances"
                            className="p-2 text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer"
                        >
                            {searchOpen ? <X className="w-[18px] h-[18px]" /> : <Search className="w-[18px] h-[18px]" />}
                        </button>

                        {/* Wishlist */}
                        <Link
                            to="/wishlist"
                            aria-label="Wishlist"
                            className="relative p-2 text-on-surface-variant hover:text-on-surface transition-colors"
                        >
                            <Heart className="w-[18px] h-[18px]" />
                            {wishlistCount > 0 && (
                                <span className="absolute top-1 right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-champagne-gold text-on-primary text-[10px] font-semibold flex items-center justify-center leading-none">
                                    {wishlistCount}
                                </span>
                            )}
                        </Link>

                        {/* Account Dropdown / Sign In */}
                        {user ? (
                            <div className="relative hidden sm:block" ref={accountMenuRef}>
                                <button
                                    type="button"
                                    onClick={() => setAccountMenuOpen((prev) => !prev)}
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm text-on-surface hover:bg-surface-container-low transition-colors cursor-pointer"
                                >
                                    <User className="w-4 h-4 text-primary-text" />
                                    <span className="font-label text-[11px] font-semibold uppercase tracking-[0.12em] max-w-[100px] truncate">
                                        {user.name?.split(" ")[0] || "Account"}
                                    </span>
                                    <ChevronDown className="w-3.5 h-3.5 text-on-surface-variant" />
                                </button>

                                {accountMenuOpen && (
                                    <div className="absolute right-0 mt-2 w-52 bg-surface-container-lowest border border-outline-variant rounded-lg shadow-[0_16px_40px_-16px_rgba(27,27,27,0.2)] py-1.5 z-50">
                                        <div className="px-4 py-2 border-b border-outline-variant/60">
                                            <p className="text-xs font-semibold text-on-surface truncate">
                                                {user.name}
                                            </p>
                                            <p className="text-[11px] text-on-surface-variant truncate">
                                                {user.email}
                                            </p>
                                        </div>

                                        <Link
                                            to="/account"
                                            onClick={() => setAccountMenuOpen(false)}
                                            className="flex items-center gap-2.5 px-4 py-2 text-xs text-on-surface hover:bg-surface-container-low transition-colors"
                                        >
                                            <User className="w-3.5 h-3.5 text-on-surface-variant" />
                                            <span>My Profile</span>
                                        </Link>

                                        <Link
                                            to="/orders"
                                            onClick={() => setAccountMenuOpen(false)}
                                            className="flex items-center gap-2.5 px-4 py-2 text-xs text-on-surface hover:bg-surface-container-low transition-colors"
                                        >
                                            <Package className="w-3.5 h-3.5 text-on-surface-variant" />
                                            <span>My Orders</span>
                                        </Link>

                                        {user.role === "admin" && (
                                            <Link
                                                to="/admin"
                                                onClick={() => setAccountMenuOpen(false)}
                                                className="flex items-center gap-2.5 px-4 py-2 text-xs font-medium text-primary-text hover:bg-surface-container-low transition-colors"
                                            >
                                                <LayoutDashboard className="w-3.5 h-3.5" />
                                                <span>Admin Dashboard</span>
                                            </Link>
                                        )}

                                        <button
                                            type="button"
                                            onClick={handleLogout}
                                            className="w-full flex items-center gap-2.5 px-4 py-2 text-xs text-[#991B1B] hover:bg-[#FEE2E2]/60 transition-colors cursor-pointer border-t border-outline-variant/60 mt-1"
                                        >
                                            <LogOut className="w-3.5 h-3.5" />
                                            <span>Sign Out</span>
                                        </button>
                                    </div>
                                )}
                            </div>
                        ) : (
                            <Link
                                to="/login"
                                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 font-label text-[11px] font-semibold uppercase tracking-[0.14em] text-on-surface hover:text-primary-text transition-colors"
                            >
                                <User className="w-4 h-4" />
                                <span>Sign In</span>
                            </Link>
                        )}

                        {/* Shopping Bag */}
                        <Link
                            to="/cart"
                            aria-label="Shopping Bag"
                            className="relative inline-flex items-center gap-1.5 p-2 text-on-surface hover:text-primary-text transition-colors"
                        >
                            <ShoppingBag className="w-[18px] h-[18px]" />
                            {itemCount > 0 && (
                                <span className="absolute top-1 right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-charcoal text-gold-on-dark text-[10px] font-semibold flex items-center justify-center leading-none">
                                    {itemCount}
                                </span>
                            )}
                        </Link>
                    </div>
                </div>

                {/* Expandable Classic Search Bar */}
                {searchOpen && (
                    <div className="border-t border-outline-variant/60 bg-surface-container-lowest px-4 sm:px-6 lg:px-8 py-3.5">
                        <form
                            onSubmit={handleSearchSubmit}
                            className="max-w-2xl mx-auto flex items-center gap-3"
                        >
                            <Search className="w-4 h-4 text-outline shrink-0" />
                            <input
                                ref={searchInputRef}
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="Search by fragrance, note (e.g. Oud, Saffron), or collection..."
                                className="w-full bg-transparent text-sm text-on-surface placeholder:text-outline focus:outline-none"
                            />
                            <button
                                type="submit"
                                className="px-4 py-1.5 rounded-sm bg-charcoal text-on-charcoal font-label text-[11px] font-semibold uppercase tracking-[0.14em] hover:bg-primary hover:text-on-primary transition-colors cursor-pointer"
                            >
                                Search
                            </button>
                        </form>
                    </div>
                )}
            </div>

            {/* Mobile Slide-Over Drawer */}
            {mobileOpen && (
                <div className="fixed inset-0 z-50 lg:hidden flex">
                    <div
                        className="fixed inset-0 bg-charcoal/50 backdrop-blur-xs"
                        onClick={() => setMobileOpen(false)}
                    />
                    <div className="relative z-10 w-80 max-w-[85vw] bg-surface h-full flex flex-col justify-between p-6 shadow-2xl border-r border-outline-variant">
                        <div className="flex flex-col gap-6">
                            <div className="flex items-center justify-between pb-4 border-b border-outline-variant">
                                <span className="font-display text-2xl font-semibold tracking-[0.24em] text-on-surface uppercase">
                                    AURELIA
                                </span>
                                <button
                                    type="button"
                                    onClick={() => setMobileOpen(false)}
                                    aria-label="Close navigation menu"
                                    className="p-1.5 text-on-surface-variant hover:text-on-surface cursor-pointer"
                                >
                                    <X className="w-5 h-5" />
                                </button>
                            </div>

                            <nav className="flex flex-col gap-1" aria-label="Mobile Navigation">
                                {NAV_LINKS.map((item) => (
                                    <Link
                                        key={item.label}
                                        to={item.to}
                                        onClick={() => setMobileOpen(false)}
                                        className="py-3 px-2 font-label text-xs font-semibold uppercase tracking-[0.16em] text-on-surface hover:text-primary-text border-b border-outline-variant/40 transition-colors"
                                    >
                                        {item.label}
                                    </Link>
                                ))}
                                <Link
                                    to="/contact"
                                    onClick={() => setMobileOpen(false)}
                                    className="py-3 px-2 font-label text-xs font-semibold uppercase tracking-[0.16em] text-on-surface-variant hover:text-on-surface transition-colors"
                                >
                                    Contact Concierge
                                </Link>
                            </nav>
                        </div>

                        <div className="pt-4 border-t border-outline-variant flex flex-col gap-2.5">
                            {user ? (
                                <>
                                    <div className="px-2 pb-1">
                                        <p className="text-xs font-semibold text-on-surface">{user.name}</p>
                                        <p className="text-[11px] text-on-surface-variant">{user.email}</p>
                                    </div>
                                    <Link
                                        to="/orders"
                                        onClick={() => setMobileOpen(false)}
                                        className="w-full py-2.5 px-3 rounded-sm border border-outline-variant text-center font-label text-xs font-semibold uppercase tracking-[0.12em] text-on-surface"
                                    >
                                        My Orders
                                    </Link>
                                    {user.role === "admin" && (
                                        <Link
                                            to="/admin"
                                            onClick={() => setMobileOpen(false)}
                                            className="w-full py-2.5 px-3 rounded-sm bg-charcoal text-gold-on-dark text-center font-label text-xs font-semibold uppercase tracking-[0.12em]"
                                        >
                                            Admin Dashboard
                                        </Link>
                                    )}
                                    <button
                                        type="button"
                                        onClick={handleLogout}
                                        className="w-full py-2.5 px-3 rounded-sm bg-[#FEE2E2] text-[#991B1B] font-label text-xs font-semibold uppercase tracking-[0.12em] cursor-pointer"
                                    >
                                        Sign Out
                                    </button>
                                </>
                            ) : (
                                <>
                                    <Link
                                        to="/login"
                                        onClick={() => setMobileOpen(false)}
                                        className="w-full py-3 rounded-sm bg-primary text-on-primary text-center font-label text-xs font-semibold uppercase tracking-[0.14em]"
                                    >
                                        Sign In
                                    </Link>
                                    <Link
                                        to="/signup"
                                        onClick={() => setMobileOpen(false)}
                                        className="w-full py-3 rounded-sm border border-charcoal text-on-surface text-center font-label text-xs font-semibold uppercase tracking-[0.14em]"
                                    >
                                        Create Account
                                    </Link>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </header>
    );
}
