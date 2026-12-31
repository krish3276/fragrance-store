import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
    ChevronDown,
    Heart,
    LayoutDashboard,
    LogOut,
    Menu,
    Package,
    Search,
    ShoppingBag,
    Sparkles,
    User,
    X
} from "lucide-react";
import API from "../api/api";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import { useWishlist } from "../context/WishlistContext";

const FRAGRANCES_AUDIENCE = [
    {
        title: "Men's Reserve",
        subtitle: "Smoky oud, cedarwood & vetiver",
        to: "/shop?gender=Men"
    },
    {
        title: "Women's Atelier",
        subtitle: "Damask rose, mogra & warm vanilla",
        to: "/shop?gender=Women"
    },
    {
        title: "Unisex Editions",
        subtitle: "Saffron, bergamot & Mysore sandalwood",
        to: "/shop?gender=Unisex"
    },
    {
        title: "All Perfumes",
        subtitle: "Explore every Eau de Parfum & Extrait",
        to: "/shop"
    }
];

const FRAGRANCES_FORMATS = [
    {
        title: "Eau de Parfum",
        subtitle: "50ml & 100ml signature everyday sprays",
        tag: "POPULAR",
        to: "/shop?category=eau-de-parfum"
    },
    {
        title: "Extrait de Parfum",
        subtitle: "Rich high-concentration perfume sprays",
        to: "/shop?category=extrait-de-parfum"
    },
    {
        title: "Discovery & Gift Sets",
        subtitle: "Curated sample vials & gifting coffrets",
        to: "/shop?category=gift-sets"
    }
];

const OLFACTORY_NOTES = [
    { title: "Woody", to: "/shop?fragranceFamily=Woody" },
    { title: "Floral", to: "/shop?fragranceFamily=Floral" },
    { title: "Oriental", to: "/shop?fragranceFamily=Oriental" },
    { title: "Fresh", to: "/shop?fragranceFamily=Fresh" },
    { title: "Musk", to: "/shop?fragranceFamily=Musk" },
    { title: "Gourmand", to: "/shop?fragranceFamily=Gourmand" }
];

const COLLECTIONS_GRID = [
    {
        title: "Royal Collection",
        tag: "LUXURY",
        subtitle: "Aged Assam oud & Kashmiri saffron blends",
        to: "/shop?collection=royal-collection"
    },
    {
        title: "Signature Line",
        tag: "CORE",
        subtitle: "Our timeless everyday Aurelia signatures",
        to: "/shop?collection=signature"
    },
    {
        title: "Small-Batch Reserve",
        tag: "LIMITED",
        subtitle: "Numbered seasonal macerations",
        to: "/shop?collection=reserve"
    },
    {
        title: "Botanical Collection",
        tag: "ARTISANAL",
        subtitle: "Botanical and floral-inspired Indian blends",
        to: "/shop?collection=botanical"
    },
    {
        title: "Luxury Oud Reserve",
        tag: "OUD",
        subtitle: "Rare wild Assam agarwood & saffron creations",
        to: "/shop?collection=luxury-oud"
    }
];

const GIFT_SETS_GRID = [
    {
        title: "Atelier Discovery Set",
        tag: "BESTSELLER",
        subtitle: "5 × 2ml & 5 × 5ml curated spray coffrets",
        to: "/product/atelier-discovery-set"
    },
    {
        title: "All Gift Sets",
        subtitle: "Curated perfume boxes for every occasion",
        to: "/shop?category=gift-sets"
    },
    {
        title: "Wedding & Bespoke Gifting",
        subtitle: "Custom trousseau orders & concierge help",
        to: "/contact?topic=bespoke-gifting"
    }
];

export default function Navbar({ onOpenCart }) {
    const navigate = useNavigate();
    const location = useLocation();
    const { user, logout } = useAuth();
    const { itemCount } = useCart();
    const { wishlistCount } = useWishlist();

    const [announcement, setAnnouncement] = useState(null);
    const [scrolled, setScrolled] = useState(false);
    const [activeMenu, setActiveMenu] = useState(null); // "fragrances" | "collections" | "gifts" | null
    const [mobileOpen, setMobileOpen] = useState(false);
    const [mobileSection, setMobileSection] = useState("fragrances");
    const [searchOpen, setSearchOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState("");
    const [accountMenuOpen, setAccountMenuOpen] = useState(false);

    const headerRef = useRef(null);
    const accountMenuRef = useRef(null);
    const searchInputRef = useRef(null);

    useEffect(() => {
        const onScroll = () => setScrolled(window.scrollY > 20);
        window.addEventListener("scroll", onScroll, { passive: true });
        return () => window.removeEventListener("scroll", onScroll);
    }, []);

    useEffect(() => {
        let mounted = true;
        API.get("/content")
            .then((res) => {
                if (!mounted) return;
                const bar = res.data?.data?.content?.announcementBar;
                if (bar?.enabled && bar?.text?.trim()) {
                    setAnnouncement(bar);
                } else {
                    setAnnouncement(null);
                }
            })
            .catch(() => {
                if (mounted) setAnnouncement(null);
            });
        return () => {
            mounted = false;
        };
    }, []);

    useEffect(() => {
        setActiveMenu(null);
        setMobileOpen(false);
    }, [location.pathname, location.search]);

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
            if (headerRef.current && !headerRef.current.contains(e.target)) {
                setActiveMenu(null);
            }
        };
        const handleEscape = (e) => {
            if (e.key === "Escape") {
                setActiveMenu(null);
                setAccountMenuOpen(false);
                setSearchOpen(false);
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        document.addEventListener("keydown", handleEscape);
        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
            document.removeEventListener("keydown", handleEscape);
        };
    }, []);

    const closeAllMenus = () => {
        setActiveMenu(null);
        setMobileOpen(false);
        setAccountMenuOpen(false);
    };

    const toggleDesktopMenu = (key) => {
        setActiveMenu((prev) => (prev === key ? null : key));
    };

    const handleSearchSubmit = (e) => {
        e.preventDefault();
        const trimmed = searchQuery.trim();
        setSearchOpen(false);
        setMobileOpen(false);
        navigate(trimmed ? `/shop?search=${encodeURIComponent(trimmed)}` : "/shop");
    };

    const handleLogout = async () => {
        closeAllMenus();
        await logout();
        navigate("/");
    };

    return (
        <header
            ref={headerRef}
            onMouseLeave={() => setActiveMenu(null)}
            className="sticky top-0 z-40 w-full"
        >
            {/* Top Announcement Strip — only rendered when enabled and non-empty */}
            {announcement?.enabled && announcement?.text?.trim() ? (
                <div className="bg-[#171513] text-[#C9A968] py-2 px-4 text-center border-b border-[#9A7B3E]/25">
                    {announcement.link?.trim() ? (
                        /^https?:\/\//i.test(announcement.link.trim()) ? (
                            <a
                                href={announcement.link.trim()}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-label text-[10px] sm:text-[11px] tracking-[0.2em] uppercase hover:text-[#FAF8F5] transition-colors inline-flex items-center gap-2 flex-wrap justify-center"
                            >
                                <span>{announcement.text.trim()}</span>
                                {announcement.linkText?.trim() && (
                                    <span className="underline underline-offset-4 text-[#FAF8F5]">
                                        {announcement.linkText.trim()}
                                    </span>
                                )}
                            </a>
                        ) : (
                            <Link
                                to={announcement.link.trim()}
                                className="font-label text-[10px] sm:text-[11px] tracking-[0.2em] uppercase hover:text-[#FAF8F5] transition-colors inline-flex items-center gap-2 flex-wrap justify-center"
                            >
                                <span>{announcement.text.trim()}</span>
                                {announcement.linkText?.trim() && (
                                    <span className="underline underline-offset-4 text-[#FAF8F5]">
                                        {announcement.linkText.trim()}
                                    </span>
                                )}
                            </Link>
                        )
                    ) : (
                        <p className="font-label text-[10px] sm:text-[11px] tracking-[0.2em] uppercase">
                            {announcement.text.trim()}
                        </p>
                    )}
                </div>
            ) : null}

            {/* Main 3-Zone Header */}
            <div
                className={`relative transition-all duration-300 border-b border-[#E8E2D7] ${
                    scrolled
                        ? "bg-[#FAF8F5]/95 backdrop-blur-md shadow-[0_12px_32px_-20px_rgba(23,21,19,0.24)]"
                        : "bg-[#FAF8F5]"
                }`}
            >
                <div className="max-w-[1360px] mx-auto px-4 sm:px-6 h-[74px] grid grid-cols-3 lg:grid-cols-[1fr_auto_1fr] items-center gap-3 lg:gap-4">
                    {/* Left: 4 Luxury Navigation Items */}
                    <div className="flex items-center min-w-0">
                        <button
                            type="button"
                            onClick={() => setMobileOpen(true)}
                            aria-label="Open navigation menu"
                            className="lg:hidden p-2 -ml-2 text-[#171513] hover:text-[#9A7B3E] transition-colors cursor-pointer"
                        >
                            <Menu className="w-5 h-5" />
                        </button>

                        <nav className="hidden lg:flex items-center gap-2.5 xl:gap-3.5" aria-label="Primary">
                            {[
                                { key: "fragrances", label: "FRAGRANCES" },
                                { key: "collections", label: "COLLECTIONS" },
                                { key: "gifts", label: "GIFT SETS" }
                            ].map((item) => {
                                const isOpen = activeMenu === item.key;
                                return (
                                    <button
                                        key={item.key}
                                        type="button"
                                        aria-expanded={isOpen}
                                        onMouseEnter={() => setActiveMenu(item.key)}
                                        onClick={() => toggleDesktopMenu(item.key)}
                                        className={`relative py-5 inline-flex items-center gap-0.5 font-label text-[10px] xl:text-[10.5px] font-semibold uppercase tracking-[0.05em] xl:tracking-[0.1em] transition-colors whitespace-nowrap cursor-pointer ${
                                            isOpen
                                                ? "text-[#9A7B3E] after:absolute after:left-0 after:right-0 after:bottom-3.5 after:h-[1.5px] after:bg-[#9A7B3E]"
                                                : "text-[#171513] hover:text-[#9A7B3E]"
                                        }`}
                                    >
                                        <span>{item.label}</span>
                                        <ChevronDown
                                            className={`w-3 h-3 transition-transform duration-200 ${
                                                isOpen ? "rotate-180" : ""
                                            }`}
                                        />
                                    </button>
                                );
                            })}

                            <Link
                                to="/scent-exchange"
                                aria-current={location.pathname === "/scent-exchange" ? "page" : undefined}
                                onMouseEnter={() => setActiveMenu(null)}
                                onClick={closeAllMenus}
                                className={`group relative inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm border bg-[#171513] text-[#C9A968] font-label text-[10px] xl:text-[10.5px] font-semibold uppercase tracking-[0.06em] xl:tracking-[0.09em] transition-all whitespace-nowrap shrink-0 hover:bg-[#F2EEE4] hover:text-[#171513] hover:border-[#9A7B3E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A968] focus-visible:ring-offset-2 ${
                                    location.pathname === "/scent-exchange"
                                        ? "border-[#C9A968] shadow-[0_0_0_1px_rgba(201,169,104,0.35)]"
                                        : "border-[#C9A968]/55"
                                }`}
                            >
                                {/* <span className="w-1.5 h-1.5 rounded-full bg-[#C9A968] group-hover:bg-[#9A7B3E] animate-pulse shrink-0" /> */}
                                <Sparkles className="w-3 h-3 text-[#C9A968] group-hover:text-[#9A7B3E] shrink-0 transition-colors" />
                                <span>SCENT EXCHANGE</span>
                            </Link>
                        </nav>
                    </div>

                    {/* Center Brand Lockup */}
                    <div className="flex justify-center shrink-0">
                        <Link
                            to="/"
                            onClick={closeAllMenus}
                            className="inline-flex flex-col items-center group"
                        >
                            <span className="font-display text-xl sm:text-2xl xl:text-[28px] font-semibold tracking-[0.2em] xl:tracking-[0.26em] text-[#171513] uppercase leading-none group-hover:text-[#9A7B3E] transition-colors">
                                AURELIA
                            </span>
                            <span className="font-label text-[8px] tracking-[0.32em] xl:tracking-[0.38em] text-[#171513]/70 uppercase mt-1">
                                MAISON DE PARFUM
                            </span>
                        </Link>
                    </div>

                    {/* Right Utility Icons */}
                    <div className="flex items-center justify-end gap-2 sm:gap-3.5 min-w-0">
                        <button
                            type="button"
                            onClick={() => {
                                setActiveMenu(null);
                                setSearchOpen((prev) => !prev);
                            }}
                            aria-label="Search fragrances"
                            className="p-2 rounded-full text-[#171513] hover:text-[#9A7B3E] hover:bg-[#E8E2D7]/45 transition-colors cursor-pointer"
                        >
                            {searchOpen ? <X className="w-[18px] h-[18px]" /> : <Search className="w-[18px] h-[18px]" />}
                        </button>

                        <Link
                            to="/wishlist"
                            onClick={closeAllMenus}
                            aria-label="Wishlist"
                            className="relative p-2 rounded-full text-[#171513] hover:text-[#9A7B3E] hover:bg-[#E8E2D7]/45 transition-colors"
                        >
                            <Heart className="w-[18px] h-[18px]" />
                            {wishlistCount > 0 && (
                                <span className="absolute top-0.5 right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#9A7B3E] text-[#FAF8F5] text-[10px] font-semibold flex items-center justify-center leading-none tabular-nums">
                                    {wishlistCount}
                                </span>
                            )}
                        </Link>

                        {user ? (
                            <div className="relative hidden sm:block" ref={accountMenuRef}>
                                <button
                                    type="button"
                                    onClick={() => setAccountMenuOpen((prev) => !prev)}
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[#171513] hover:bg-[#E8E2D7]/45 transition-colors cursor-pointer"
                                >
                                    <User className="w-4 h-4 text-[#9A7B3E]" />
                                    <span className="font-label text-[11px] font-semibold uppercase tracking-[0.12em] max-w-[96px] truncate">
                                        {user.name?.split(" ")[0] || "Account"}
                                    </span>
                                    <ChevronDown className="w-3.5 h-3.5 text-[#171513]/70" />
                                </button>

                                <AnimatePresence>
                                    {accountMenuOpen && (
                                        <motion.div
                                            initial={{ opacity: 0, y: 8, scale: 0.98 }}
                                            animate={{ opacity: 1, y: 0, scale: 1 }}
                                            exit={{ opacity: 0, y: 6, scale: 0.98 }}
                                            transition={{ duration: 0.16 }}
                                            className="absolute right-0 mt-2 w-56 bg-[#FAF8F5] border border-[#E8E2D7] rounded-xl shadow-[0_20px_48px_-16px_rgba(23,21,19,0.22)] py-2 z-50"
                                        >
                                            <div className="px-4 py-2.5 border-b border-[#E8E2D7]">
                                                <p className="text-xs font-semibold text-[#171513] truncate">
                                                    {user.name}
                                                </p>
                                                <p className="text-[11px] text-[#171513]/65 truncate">
                                                    {user.email}
                                                </p>
                                            </div>
                                            <Link
                                                to="/account"
                                                onClick={closeAllMenus}
                                                className="flex items-center gap-2.5 px-4 py-2.5 text-xs text-[#171513] hover:bg-[#E8E2D7]/40 transition-colors"
                                            >
                                                <User className="w-3.5 h-3.5 text-[#9A7B3E]" />
                                                <span>My Profile &amp; Addresses</span>
                                            </Link>
                                            <Link
                                                to="/orders"
                                                onClick={closeAllMenus}
                                                className="flex items-center gap-2.5 px-4 py-2.5 text-xs text-[#171513] hover:bg-[#E8E2D7]/40 transition-colors"
                                            >
                                                <Package className="w-3.5 h-3.5 text-[#9A7B3E]" />
                                                <span>My Orders</span>
                                            </Link>
                                            {user.role === "admin" && (
                                                <Link
                                                    to="/admin"
                                                    onClick={closeAllMenus}
                                                    className="flex items-center gap-2.5 px-4 py-2.5 text-xs font-semibold text-[#9A7B3E] hover:bg-[#E8E2D7]/40 transition-colors"
                                                >
                                                    <LayoutDashboard className="w-3.5 h-3.5" />
                                                    <span>Admin Dashboard</span>
                                                </Link>
                                            )}
                                            <button
                                                type="button"
                                                onClick={handleLogout}
                                                className="w-full flex items-center gap-2.5 px-4 py-2.5 text-xs text-[#991B1B] hover:bg-[#FEE2E2]/60 transition-colors cursor-pointer border-t border-[#E8E2D7] mt-1"
                                            >
                                                <LogOut className="w-3.5 h-3.5" />
                                                <span>Sign Out</span>
                                            </button>
                                        </motion.div>
                                    )}
                                </AnimatePresence>
                            </div>
                        ) : (
                            <Link
                                to="/login"
                                onClick={closeAllMenus}
                                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full font-label text-[11px] font-semibold uppercase tracking-[0.14em] text-[#171513] hover:bg-[#E8E2D7]/45 hover:text-[#9A7B3E] transition-colors"
                            >
                                <User className="w-4 h-4" />
                                <span>Sign In</span>
                            </Link>
                        )}

                        <button
                            type="button"
                            onClick={() => {
                                closeAllMenus();
                                onOpenCart?.();
                            }}
                            aria-label="Open shopping bag"
                            className="relative inline-flex items-center gap-1.5 p-2 rounded-full text-[#171513] hover:text-[#9A7B3E] hover:bg-[#E8E2D7]/45 transition-colors cursor-pointer"
                        >
                            <ShoppingBag className="w-[18px] h-[18px]" />
                            {itemCount > 0 && (
                                <motion.span
                                    key={itemCount}
                                    initial={{ scale: 0.7 }}
                                    animate={{ scale: 1 }}
                                    className="absolute top-0.5 right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#171513] text-[#C9A968] text-[10px] font-semibold flex items-center justify-center leading-none tabular-nums"
                                >
                                    {itemCount}
                                </motion.span>
                            )}
                        </button>
                    </div>
                </div>

                {/* Desktop Mega-Menus */}
                <AnimatePresence>
                    {activeMenu === "fragrances" && (
                        <motion.div
                            key="mega-fragrances"
                            initial={{ opacity: 0, y: -6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -6 }}
                            transition={{ duration: 0.18, ease: "easeOut" }}
                            className="hidden lg:block absolute left-0 right-0 top-full bg-[#FAF8F5] border-b border-[#E8E2D7] shadow-[0_24px_60px_-24px_rgba(23,21,19,0.28)] z-50"
                        >
                            <div className="max-w-7xl mx-auto px-8 py-8 grid grid-cols-12 gap-7">
                                {/* Column 1: By Audience */}
                                <div className="col-span-3 flex flex-col gap-3">
                                    <h3 className="font-label text-[10px] font-semibold uppercase tracking-[0.2em] text-[#9A7B3E] pb-2 border-b border-[#E8E2D7]">
                                        By Audience
                                    </h3>
                                    <div className="flex flex-col gap-1.5">
                                        {FRAGRANCES_AUDIENCE.map((item) => (
                                            <Link
                                                key={item.title}
                                                to={item.to}
                                                onClick={closeAllMenus}
                                                className="group p-2 -mx-2 rounded-md hover:bg-[#E8E2D7]/40 transition-colors"
                                            >
                                                <p className="font-headline text-lg font-semibold text-[#171513] group-hover:text-[#9A7B3E] transition-colors">
                                                    {item.title}
                                                </p>
                                                <p className="text-[11px] text-[#171513]/70">{item.subtitle}</p>
                                            </Link>
                                        ))}
                                    </div>
                                </div>

                                {/* Column 2: Perfume Sprays & Formats */}
                                <div className="col-span-3 flex flex-col gap-3">
                                    <h3 className="font-label text-[10px] font-semibold uppercase tracking-[0.2em] text-[#9A7B3E] pb-2 border-b border-[#E8E2D7]">
                                        Perfume Sprays &amp; Formats
                                    </h3>
                                    <div className="flex flex-col gap-1.5">
                                        {FRAGRANCES_FORMATS.map((item) => (
                                            <Link
                                                key={item.title}
                                                to={item.to}
                                                onClick={closeAllMenus}
                                                className="group p-2 -mx-2 rounded-md hover:bg-[#E8E2D7]/40 transition-colors"
                                            >
                                                <div className="flex items-center gap-2">
                                                    <p className="font-headline text-lg font-semibold text-[#171513] group-hover:text-[#9A7B3E] transition-colors">
                                                        {item.title}
                                                    </p>
                                                    {item.tag && (
                                                        <span className="px-1.5 py-0.5 rounded-sm bg-[#9A7B3E]/15 text-[#9A7B3E] font-label text-[9px] font-semibold uppercase tracking-wider">
                                                            {item.tag}
                                                        </span>
                                                    )}
                                                </div>
                                                <p className="text-[11px] text-[#171513]/70">{item.subtitle}</p>
                                            </Link>
                                        ))}
                                    </div>
                                </div>

                                {/* Column 3: Olfactory Notes */}
                                <div className="col-span-2 flex flex-col gap-3">
                                    <h3 className="font-label text-[10px] font-semibold uppercase tracking-[0.2em] text-[#9A7B3E] pb-2 border-b border-[#E8E2D7]">
                                        Olfactory Notes
                                    </h3>
                                    <div className="flex flex-col gap-1">
                                        {OLFACTORY_NOTES.map((note) => (
                                            <Link
                                                key={note.title}
                                                to={note.to}
                                                onClick={closeAllMenus}
                                                className="py-1.5 text-xs font-medium text-[#171513]/85 hover:text-[#9A7B3E] transition-colors"
                                            >
                                                {note.title}
                                            </Link>
                                        ))}
                                    </div>
                                </div>

                                {/* Column 4: Featured Dark Card */}
                                <div className="col-span-4 bg-[#161412] text-[#FAF8F5] rounded-xl p-6 flex flex-col justify-between border border-[#C9A968]/30">
                                    <div>
                                        <span className="inline-flex items-center gap-1.5 font-label text-[10px] font-semibold uppercase tracking-[0.22em] text-[#C9A968]">
                                            <Sparkles className="w-3 h-3" /> DISCOVERY EXPERIENCE
                                        </span>
                                        <h4 className="font-headline text-2xl font-semibold text-[#FAF8F5] mt-2">
                                            The Atelier Discovery Set
                                        </h4>
                                        <p className="text-xs text-[#FAF8F5]/75 leading-relaxed mt-2">
                                            Five 5ml luxury spray vials curated to help you find your signature sillage.
                                        </p>
                                    </div>
                                    <Link
                                        to="/product/atelier-discovery-set"
                                        onClick={closeAllMenus}
                                        className="mt-6 inline-flex items-center gap-1.5 font-label text-[11px] font-semibold uppercase tracking-[0.16em] text-[#C9A968] hover:text-[#FAF8F5] transition-colors"
                                    >
                                        EXPLORE DISCOVERY SET →
                                    </Link>
                                </div>
                            </div>
                        </motion.div>
                    )}

                    {activeMenu === "collections" && (
                        <motion.div
                            key="mega-collections"
                            initial={{ opacity: 0, y: -6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -6 }}
                            transition={{ duration: 0.18, ease: "easeOut" }}
                            className="hidden lg:block absolute left-0 right-0 top-full bg-[#FAF8F5] border-b border-[#E8E2D7] shadow-[0_24px_60px_-24px_rgba(23,21,19,0.28)] z-50"
                        >
                            <div className="max-w-7xl mx-auto px-8 py-8 grid grid-cols-12 gap-8">
                                {/* Left 2x2 Grid */}
                                <div className="col-span-7 grid grid-cols-2 gap-4">
                                    {COLLECTIONS_GRID.map((col) => (
                                        <Link
                                            key={col.title}
                                            to={col.to}
                                            onClick={closeAllMenus}
                                            className="group p-4 rounded-lg border border-[#E8E2D7] bg-white/50 hover:border-[#9A7B3E] hover:bg-[#E8E2D7]/30 transition-all flex flex-col gap-1.5"
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="font-headline text-xl font-semibold text-[#171513] group-hover:text-[#9A7B3E] transition-colors">
                                                    {col.title}
                                                </span>
                                                <span className="px-2 py-0.5 rounded-sm bg-[#9A7B3E]/12 text-[#9A7B3E] font-label text-[9px] font-semibold uppercase tracking-[0.14em]">
                                                    {col.tag}
                                                </span>
                                            </div>
                                            <p className="text-xs text-[#171513]/70">{col.subtitle}</p>
                                        </Link>
                                    ))}
                                </div>

                                {/* Right Featured Dark Card */}
                                <div className="col-span-5 bg-[#161412] text-[#FAF8F5] rounded-xl p-6 flex flex-col justify-between border border-[#C9A968]/30">
                                    <div>
                                        <span className="inline-flex items-center gap-1.5 font-label text-[10px] font-semibold uppercase tracking-[0.22em] text-[#C9A968]">
                                            <Sparkles className="w-3 h-3" /> LIMITED RELEASE
                                        </span>
                                        <h4 className="font-headline text-2xl font-semibold text-[#FAF8F5] mt-2">
                                            Midnight Amber Reserve
                                        </h4>
                                        <p className="text-xs text-[#FAF8F5]/75 leading-relaxed mt-2">
                                            Macerated for 90 days in oak casks with saffron and aged Mysore sandalwood.
                                        </p>
                                    </div>
                                    <Link
                                        to="/product/midnight-amber"
                                        onClick={closeAllMenus}
                                        className="mt-6 inline-flex items-center gap-1.5 font-label text-[11px] font-semibold uppercase tracking-[0.16em] text-[#C9A968] hover:text-[#FAF8F5] transition-colors"
                                    >
                                        DISCOVER MIDNIGHT AMBER →
                                    </Link>
                                </div>
                            </div>
                        </motion.div>
                    )}

                    {activeMenu === "gifts" && (
                        <motion.div
                            key="mega-gifts"
                            initial={{ opacity: 0, y: -6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -6 }}
                            transition={{ duration: 0.18, ease: "easeOut" }}
                            className="hidden lg:block absolute left-0 right-0 top-full bg-[#FAF8F5] border-b border-[#E8E2D7] shadow-[0_24px_60px_-24px_rgba(23,21,19,0.28)] z-50"
                        >
                            <div className="max-w-7xl mx-auto px-8 py-8 grid grid-cols-4 gap-5">
                                {GIFT_SETS_GRID.map((gift) => (
                                    <Link
                                        key={gift.title}
                                        to={gift.to}
                                        onClick={closeAllMenus}
                                        className="group p-5 rounded-lg border border-[#E8E2D7] bg-white/50 hover:border-[#9A7B3E] hover:bg-[#E8E2D7]/30 transition-all flex flex-col justify-between gap-3"
                                    >
                                        <div className="flex flex-col gap-2">
                                            <div className="flex items-start justify-between gap-2">
                                                <span className="font-headline text-xl font-semibold text-[#171513] group-hover:text-[#9A7B3E] transition-colors">
                                                    {gift.title}
                                                </span>
                                                {gift.tag && (
                                                    <span className="px-2 py-0.5 rounded-sm bg-[#9A7B3E] text-[#FAF8F5] font-label text-[9px] font-semibold uppercase tracking-wider shrink-0">
                                                        {gift.tag}
                                                    </span>
                                                )}
                                            </div>
                                            <p className="text-xs text-[#171513]/70 leading-relaxed">
                                                {gift.subtitle}
                                            </p>
                                        </div>
                                        <span className="font-label text-[10px] font-semibold uppercase tracking-[0.16em] text-[#9A7B3E]">
                                            Explore →
                                        </span>
                                    </Link>
                                ))}
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>

                {/* Expandable Search Bar */}
                <AnimatePresence>
                    {searchOpen && (
                        <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: "auto", opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.2 }}
                            className="overflow-hidden border-t border-[#E8E2D7] bg-[#FAF8F5]"
                        >
                            <form
                                onSubmit={handleSearchSubmit}
                                className="max-w-2xl mx-auto px-4 sm:px-6 py-3.5 flex items-center gap-3"
                            >
                                <Search className="w-4 h-4 text-[#171513]/50 shrink-0" />
                                <input
                                    ref={searchInputRef}
                                    type="text"
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    placeholder="Search by fragrance, note (e.g. Oud, Saffron, Mogra), or collection..."
                                    className="w-full bg-transparent text-sm text-[#171513] placeholder:text-[#171513]/45 focus:outline-none"
                                />
                                <button
                                    type="submit"
                                    className="px-4 py-1.5 rounded-sm bg-[#171513] text-[#FAF8F5] font-label text-[11px] font-semibold uppercase tracking-[0.14em] hover:bg-[#9A7B3E] transition-colors cursor-pointer"
                                >
                                    Search
                                </button>
                            </form>
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>

            {/* Mobile Collapsible Navigation Drawer */}
            <AnimatePresence>
                {mobileOpen && (
                    <div className="fixed inset-0 z-50 lg:hidden flex">
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            onClick={() => setMobileOpen(false)}
                            className="fixed inset-0 bg-[#171513]/55 backdrop-blur-xs"
                        />
                        <motion.div
                            initial={{ x: "-100%" }}
                            animate={{ x: 0 }}
                            exit={{ x: "-100%" }}
                            transition={{ type: "spring", stiffness: 320, damping: 32 }}
                            className="relative z-10 w-80 max-w-[85vw] bg-[#FAF8F5] text-[#171513] h-full overflow-y-auto flex flex-col justify-between p-6 shadow-2xl border-r border-[#E8E2D7]"
                        >
                            <div className="flex flex-col gap-5">
                                <div className="flex items-center justify-between pb-4 border-b border-[#E8E2D7]">
                                    <span className="font-display text-2xl font-semibold tracking-[0.24em] text-[#171513] uppercase">
                                        AURELIA
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => setMobileOpen(false)}
                                        aria-label="Close navigation menu"
                                        className="p-1.5 text-[#171513]/70 hover:text-[#171513] cursor-pointer"
                                    >
                                        <X className="w-5 h-5" />
                                    </button>
                                </div>

                                <nav className="flex flex-col" aria-label="Mobile Navigation">
                                    {/* Collapsible Fragrances */}
                                    <div className="border-b border-[#E8E2D7]">
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setMobileSection((prev) => (prev === "fragrances" ? null : "fragrances"))
                                            }
                                            className="w-full py-3.5 flex items-center justify-between font-label text-xs font-semibold uppercase tracking-[0.16em] text-[#171513] cursor-pointer"
                                        >
                                            <span>Fragrances</span>
                                            <ChevronDown
                                                className={`w-4 h-4 transition-transform ${
                                                    mobileSection === "fragrances" ? "rotate-180 text-[#9A7B3E]" : ""
                                                }`}
                                            />
                                        </button>
                                        {mobileSection === "fragrances" && (
                                            <div className="pb-3 pl-2 flex flex-col gap-2">
                                                {[...FRAGRANCES_AUDIENCE, ...FRAGRANCES_FORMATS].map((item) => (
                                                    <Link
                                                        key={item.title}
                                                        to={item.to}
                                                        onClick={closeAllMenus}
                                                        className="py-1 text-xs text-[#171513]/80 hover:text-[#9A7B3E]"
                                                    >
                                                        {item.title}
                                                    </Link>
                                                ))}
                                                <Link
                                                    to="/product/atelier-discovery-set"
                                                    onClick={closeAllMenus}
                                                    className="py-1 text-xs font-semibold text-[#9A7B3E]"
                                                >
                                                    The Atelier Discovery Set →
                                                </Link>
                                            </div>
                                        )}
                                    </div>

                                    {/* Collapsible Collections */}
                                    <div className="border-b border-[#E8E2D7]">
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setMobileSection((prev) => (prev === "collections" ? null : "collections"))
                                            }
                                            className="w-full py-3.5 flex items-center justify-between font-label text-xs font-semibold uppercase tracking-[0.16em] text-[#171513] cursor-pointer"
                                        >
                                            <span>Collections</span>
                                            <ChevronDown
                                                className={`w-4 h-4 transition-transform ${
                                                    mobileSection === "collections" ? "rotate-180 text-[#9A7B3E]" : ""
                                                }`}
                                            />
                                        </button>
                                        {mobileSection === "collections" && (
                                            <div className="pb-3 pl-2 flex flex-col gap-2">
                                                {COLLECTIONS_GRID.map((col) => (
                                                    <Link
                                                        key={col.title}
                                                        to={col.to}
                                                        onClick={closeAllMenus}
                                                        className="py-1 text-xs text-[#171513]/80 hover:text-[#9A7B3E]"
                                                    >
                                                        {col.title}
                                                    </Link>
                                                ))}
                                                <Link
                                                    to="/product/midnight-amber"
                                                    onClick={closeAllMenus}
                                                    className="py-1 text-xs font-semibold text-[#9A7B3E]"
                                                >
                                                    Midnight Amber Reserve →
                                                </Link>
                                            </div>
                                        )}
                                    </div>

                                    {/* Collapsible Gift Sets */}
                                    <div className="border-b border-[#E8E2D7]">
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setMobileSection((prev) => (prev === "gifts" ? null : "gifts"))
                                            }
                                            className="w-full py-3.5 flex items-center justify-between font-label text-xs font-semibold uppercase tracking-[0.16em] text-[#171513] cursor-pointer"
                                        >
                                            <span>Gift Sets</span>
                                            <ChevronDown
                                                className={`w-4 h-4 transition-transform ${
                                                    mobileSection === "gifts" ? "rotate-180 text-[#9A7B3E]" : ""
                                                }`}
                                            />
                                        </button>
                                        {mobileSection === "gifts" && (
                                            <div className="pb-3 pl-2 flex flex-col gap-2">
                                                {GIFT_SETS_GRID.map((gift) => (
                                                    <Link
                                                        key={gift.title}
                                                        to={gift.to}
                                                        onClick={closeAllMenus}
                                                        className="py-1 text-xs text-[#171513]/80 hover:text-[#9A7B3E]"
                                                    >
                                                        {gift.title}
                                                    </Link>
                                                ))}
                                            </div>
                                        )}
                                    </div>

                                    {/* Highlighted Link: Scent Exchange */}
                                    <Link
                                        to="/scent-exchange"
                                        onClick={closeAllMenus}
                                        className="my-2 px-3 py-3 rounded-sm border border-[#9A7B3E]/45 bg-[#9A7B3E]/12 font-label text-xs font-semibold uppercase tracking-[0.16em] text-[#7A5D24] hover:bg-[#171513] hover:text-[#C9A968] flex items-center justify-between transition-colors"
                                    >
                                        <span className="inline-flex items-center gap-2">
                                            <Sparkles className="w-3.5 h-3.5 text-[#9A7B3E]" />
                                            <span>Scent Exchange</span>
                                        </span>
                                        <span className="text-[9px] px-1.5 py-0.5 rounded-[2px] bg-[#171513] text-[#C9A968] tracking-wider">
                                            SOON
                                        </span>
                                    </Link>
                                </nav>
                            </div>

                            <div className="pt-5 mt-6 border-t border-[#E8E2D7] flex flex-col gap-2.5">
                                {user ? (
                                    <>
                                        <div className="pb-1">
                                            <p className="text-xs font-semibold text-[#171513]">{user.name}</p>
                                            <p className="text-[11px] text-[#171513]/65">{user.email}</p>
                                        </div>
                                        <Link
                                            to="/account"
                                            onClick={closeAllMenus}
                                            className="w-full py-2.5 px-3 rounded-sm border border-[#E8E2D7] text-center font-label text-xs font-semibold uppercase tracking-[0.12em] text-[#171513]"
                                        >
                                            My Account
                                        </Link>
                                        <Link
                                            to="/orders"
                                            onClick={closeAllMenus}
                                            className="w-full py-2.5 px-3 rounded-sm border border-[#E8E2D7] text-center font-label text-xs font-semibold uppercase tracking-[0.12em] text-[#171513]"
                                        >
                                            My Orders
                                        </Link>
                                        {user.role === "admin" && (
                                            <Link
                                                to="/admin"
                                                onClick={closeAllMenus}
                                                className="w-full py-2.5 px-3 rounded-sm bg-[#161412] text-[#C9A968] text-center font-label text-xs font-semibold uppercase tracking-[0.12em]"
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
                                            onClick={closeAllMenus}
                                            className="w-full py-3 rounded-sm bg-[#9A7B3E] text-[#FAF8F5] text-center font-label text-xs font-semibold uppercase tracking-[0.14em]"
                                        >
                                            Sign In
                                        </Link>
                                        <Link
                                            to="/signup"
                                            onClick={closeAllMenus}
                                            className="w-full py-3 rounded-sm border border-[#171513] text-[#171513] text-center font-label text-xs font-semibold uppercase tracking-[0.14em]"
                                        >
                                            Create Account
                                        </Link>
                                    </>
                                )}
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </header>
    );
}
