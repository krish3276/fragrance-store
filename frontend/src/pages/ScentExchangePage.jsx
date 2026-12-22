import { useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, CheckCircle2, ShieldCheck, Sparkles, TrendingUp, Clock3 } from "lucide-react";
import API from "../api/api";

const EASE_LUXURY = [0.22, 1, 0.36, 1];

const CANDLES = [
    { x: 48, high: 158, low: 186, open: 178, close: 165, bull: true },
    { x: 84, high: 145, low: 175, open: 168, close: 152, bull: true },
    { x: 120, high: 148, low: 180, open: 155, close: 171, bull: false },
    { x: 156, high: 122, low: 162, open: 158, close: 132, bull: true },
    { x: 192, high: 112, low: 146, open: 136, close: 120, bull: true },
    { x: 228, high: 118, low: 154, open: 123, close: 144, bull: false },
    { x: 264, high: 96, low: 136, open: 132, close: 106, bull: true },
    { x: 300, high: 102, low: 138, open: 108, close: 126, bull: false },
    { x: 336, high: 78, low: 118, open: 114, close: 88, bull: true },
    { x: 372, high: 66, low: 104, open: 94, close: 74, bull: true },
    { x: 408, high: 52, low: 92, open: 80, close: 60, bull: true },
    { x: 444, high: 42, low: 82, open: 68, close: 48, bull: true }
];

const TREND_POINTS = [
    [48, 170],
    [84, 155],
    [120, 165],
    [156, 134],
    [192, 122],
    [228, 136],
    [264, 108],
    [300, 118],
    [336, 90],
    [372, 76],
    [408, 62],
    [444, 50]
];

const TREND_PATH = TREND_POINTS.map(([x, y], i) => `${i === 0 ? "M" : "L"} ${x} ${y}`).join(" ");
const AREA_PATH = `${TREND_PATH} L 444 205 L 48 205 Z`;

const INSIGHT_PILLARS = [
    {
        title: "DEMAND INTELLIGENCE",
        copy: "Learning from real customer activity, wishlist velocity, and seasonal collector interest."
    },
    {
        title: "TIME-BASED INSIGHTS",
        copy: "Understanding changing demand patterns across limited macerations and festive releases."
    },
    {
        title: "SMART PRICE EVOLUTION",
        copy: "A carefully controlled future pricing approach with transparent floor and ceiling guardrails."
    }
];

const GUARDRAILS = [
    {
        step: "01",
        icon: ShieldCheck,
        title: "Transparent Guardrails",
        copy: "Every fragrance will carry a published base floor and cap — never erratic spikes, only measured atelier equilibrium."
    },
    {
        step: "02",
        icon: TrendingUp,
        title: "Real Collector Pulse",
        copy: "Driven by genuine bottle demand, batch scarcity, and community interest across India's signature accords."
    },
    {
        step: "03",
        icon: Clock3,
        title: "Fixed Pricing Today",
        copy: "While Scent Exchange is in development, every Eau de Parfum and Extrait remains available at today's fixed prices."
    }
];

export default function ScentExchangePage() {
    const [email, setEmail] = useState("");
    const [waitlistState, setWaitlistState] = useState({ loading: false, success: "", error: "" });

    const handleWaitlist = async (e) => {
        e.preventDefault();
        if (waitlistState.loading || !email.trim()) return;
        setWaitlistState({ loading: true, success: "", error: "" });
        try {
            const res = await API.post("/newsletter/subscribe", { email: email.trim() });
            setWaitlistState({
                loading: false,
                success:
                    res.data?.message ||
                    "You're on the Scent Exchange early-access list. We'll notify you before launch.",
                error: ""
            });
            setEmail("");
        } catch (err) {
            setWaitlistState({
                loading: false,
                success: "",
                error: err.response?.data?.message || "Please enter a valid email address."
            });
        }
    };

    return (
        <div className="bg-surface text-on-surface">
            {/* 1. HERO HYPE SHOWCASE — DEEP CHARCOAL & ANTIQUE GOLD */}
            <section className="relative bg-[#171513] text-[#FAF8F5] overflow-hidden border-b border-[#9A7B3E]/30">
                {/* Subtle architectural grid backdrop */}
                <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 opacity-[0.07]"
                    style={{
                        backgroundImage:
                            "linear-gradient(to right, #C9A968 1px, transparent 1px), linear-gradient(to bottom, #C9A968 1px, transparent 1px)",
                        backgroundSize: "48px 48px"
                    }}
                />
                <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-24 right-1/4 w-[460px] h-[460px] rounded-full bg-[#9A7B3E]/12 blur-[120px]"
                />

                <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-16 lg:pb-24">
                    {/* Top editorial status strip */}
                    <div className="flex flex-wrap items-center justify-between gap-4 pb-10 mb-10 border-b border-[#FAF8F5]/10">
                        <span className="font-label text-[10px] sm:text-[11px] uppercase tracking-[0.22em] text-[#FAF8F5]/70">
                            Aurelia Maison de Parfum
                        </span>
                        <span className="font-headline text-sm sm:text-base tracking-[0.26em] uppercase text-[#C9A968]">
                            Scent Exchange
                        </span>
                        <span className="px-3 py-1 rounded-sm border border-[#C9A968]/50 bg-[#C9A968]/10 font-label text-[10px] font-semibold uppercase tracking-[0.2em] text-[#C9A968]">
                            Coming Soon
                        </span>
                    </div>

                    {/* Split Grid */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
                        {/* Left Column */}
                        <motion.div
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.75, ease: EASE_LUXURY }}
                            className="lg:col-span-5 flex flex-col items-start gap-5"
                        >
                            <span className="font-label text-[11px] font-semibold uppercase tracking-[0.24em] text-[#C9A968]">
                                The Future of Fragrance
                            </span>

                            <h1 className="font-display text-4xl sm:text-5xl lg:text-[56px] lg:leading-[1.06] font-semibold tracking-[-0.02em] text-[#FAF8F5]">
                                THE SCENT OF{" "}
                                <span className="text-[#C9A968] italic font-normal">WHAT&apos;S NEXT.</span>
                            </h1>

                            <p className="text-sm sm:text-base text-[#FAF8F5]/78 leading-relaxed max-w-md">
                                An entirely new fragrance experience is taking shape. Where evolving demand
                                meets intelligent pricing, and every fragrance has a story beyond its scent.
                            </p>

                            <div className="inline-flex items-center gap-2.5 px-4 py-2 rounded-sm border border-[#C9A968]/35 bg-[#FAF8F5]/[0.04]">
                                <span className="relative flex h-2 w-2">
                                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#C9A968] opacity-75" />
                                    <span className="relative inline-flex rounded-full h-2 w-2 bg-[#C9A968]" />
                                </span>
                                <span className="font-label text-[11px] font-semibold uppercase tracking-[0.18em] text-[#FAF8F5]/90">
                                    Dynamic Pricing — In Development
                                </span>
                            </div>

                            <p className="text-xs sm:text-sm text-[#FAF8F5]/65 leading-relaxed max-w-md">
                                Today, discover Aurelia at fixed prices. Tomorrow, experience a new dimension
                                of fragrance discovery.
                            </p>

                            <div className="flex flex-wrap items-center gap-3 pt-2">
                                <Link
                                    to="/shop"
                                    className="group inline-flex items-center gap-2.5 px-6 py-3.5 rounded-sm bg-[#C9A968] text-[#171513] hover:bg-[#FAF8F5] font-label text-xs font-semibold uppercase tracking-[0.16em] transition-colors"
                                >
                                    <span>Explore Current Collection</span>
                                    <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                                </Link>
                                <a
                                    href="#early-access"
                                    className="inline-flex items-center gap-2 px-5 py-3.5 rounded-sm border border-[#FAF8F5]/25 text-[#FAF8F5] hover:border-[#C9A968] hover:text-[#C9A968] font-label text-xs font-semibold uppercase tracking-[0.16em] transition-colors"
                                >
                                    <Sparkles className="w-3.5 h-3.5" />
                                    <span>Join Waitlist</span>
                                </a>
                            </div>
                        </motion.div>

                        {/* Right Column: Market Insights Card */}
                        <motion.div
                            initial={{ opacity: 0, y: 24 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.85, delay: 0.12, ease: EASE_LUXURY }}
                            className="lg:col-span-7"
                        >
                            <div className="rounded-sm border border-[#C9A968]/30 bg-[#1D1A17] shadow-[0_28px_70px_-24px_rgba(0,0,0,0.85)] overflow-hidden">
                                {/* Card Top Header */}
                                <div className="px-5 sm:px-6 py-4 border-b border-[#FAF8F5]/10 flex flex-wrap items-center justify-between gap-3">
                                    <div>
                                        <p className="font-label text-[11px] font-semibold uppercase tracking-[0.2em] text-[#C9A968]">
                                            Aurelia Market Insights
                                        </p>
                                        <p className="text-[11px] uppercase tracking-[0.14em] text-[#FAF8F5]/55 mt-0.5">
                                            The Future of Fragrance Demand
                                        </p>
                                    </div>
                                    <div className="flex items-center gap-4 text-[10px] font-label font-semibold uppercase tracking-[0.14em]">
                                        <span className="inline-flex items-center gap-1.5 text-emerald-400">
                                            <span>▲</span> Demand Flow
                                        </span>
                                        <span className="inline-flex items-center gap-1.5 text-rose-400">
                                            <span>▼</span> Equilibrium
                                        </span>
                                    </div>
                                </div>

                                {/* Animated SVG Chart Canvas */}
                                <div className="relative px-4 sm:px-6 pt-5 pb-3">
                                    <svg
                                        viewBox="0 0 492 225"
                                        className="w-full h-auto overflow-visible"
                                        role="img"
                                        aria-label="Conceptual future fragrance demand and equilibrium curve"
                                    >
                                        <defs>
                                            <linearGradient id="seGoldArea" x1="0" y1="0" x2="0" y2="1">
                                                <stop offset="0%" stopColor="#C9A968" stopOpacity="0.24" />
                                                <stop offset="100%" stopColor="#C9A968" stopOpacity="0.0" />
                                            </linearGradient>
                                            <filter id="seGoldGlow" x="-20%" y="-20%" width="140%" height="140%">
                                                <feGaussianBlur stdDeviation="3" result="blur" />
                                                <feMerge>
                                                    <feMergeNode in="blur" />
                                                    <feMergeNode in="SourceGraphic" />
                                                </feMerge>
                                            </filter>
                                        </defs>

                                        {/* Subtle horizontal & vertical chart grid */}
                                        {[50, 90, 130, 170, 205].map((y) => (
                                            <line
                                                key={y}
                                                x1="28"
                                                y1={y}
                                                x2="466"
                                                y2={y}
                                                stroke="#FAF8F5"
                                                strokeOpacity="0.06"
                                                strokeWidth="1"
                                            />
                                        ))}
                                        {[110, 235, 360].map((x) => (
                                            <line
                                                key={x}
                                                x1={x}
                                                y1="26"
                                                x2={x}
                                                y2="205"
                                                stroke="#FAF8F5"
                                                strokeOpacity="0.05"
                                                strokeWidth="1"
                                            />
                                        ))}

                                        {/* Subtle perfume flacon silhouette watermark */}
                                        <g opacity="0.1" stroke="#C9A968" fill="none" strokeWidth="1.2">
                                            <rect x="336" y="54" width="38" height="22" rx="2" />
                                            <rect x="344" y="76" width="22" height="12" />
                                            <rect x="315" y="88" width="80" height="98" rx="6" />
                                        </g>

                                        {/* Area fill under trend line */}
                                        <motion.path
                                            d={AREA_PATH}
                                            fill="url(#seGoldArea)"
                                            initial={{ opacity: 0 }}
                                            animate={{ opacity: 1 }}
                                            transition={{ duration: 2.5, delay: 1.5 }}
                                        />

                                        {/* Perfume Flacon Candlesticks */}
                                        {CANDLES.map((c, idx) => {
                                            const top = Math.min(c.open, c.close);
                                            const bodyH = Math.max(22, Math.abs(c.close - c.open) + 8);
                                            const bottom = top + bodyH;
                                            const color = c.bull ? "#34D399" : "#FB7185";
                                            const darkShade = c.bull ? "#059669" : "#E11D48";
                                            const capTop = top - 9;
                                            const collarTop = top - 4;
                                            const shoulderY = top + 4.5;
                                            const liquidTop = top + Math.round(bodyH * 0.36);
                                            const wickTop = Math.min(c.high - 4, capTop - 5);
                                            const wickBottom = Math.max(c.low + 4, bottom + 5);

                                            // Angled-shoulder luxury flacon silhouette (16px wide)
                                            const bottlePath = [
                                                `M ${c.x - 3} ${top}`,
                                                `L ${c.x + 3} ${top}`,
                                                `L ${c.x + 8} ${shoulderY}`,
                                                `L ${c.x + 8} ${bottom - 2}`,
                                                `Q ${c.x + 8} ${bottom} ${c.x + 6} ${bottom}`,
                                                `L ${c.x - 6} ${bottom}`,
                                                `Q ${c.x - 8} ${bottom} ${c.x - 8} ${bottom - 2}`,
                                                `L ${c.x - 8} ${shoulderY}`,
                                                "Z"
                                            ].join(" ");

                                            return (
                                                <motion.g
                                                    key={c.x}
                                                    initial={{ opacity: 0, scaleY: 0.4 }}
                                                    animate={{ opacity: 0.94, scaleY: 1 }}
                                                    transition={{ duration: 0.6, delay: 0.25 + idx * 0.36 }}
                                                >
                                                    {/* Upper & lower market wicks (outside the bottle) */}
                                                    <line
                                                        x1={c.x}
                                                        y1={wickTop}
                                                        x2={c.x}
                                                        y2={capTop}
                                                        stroke={color}
                                                        strokeOpacity="0.65"
                                                        strokeWidth="1.2"
                                                    />
                                                    <line
                                                        x1={c.x}
                                                        y1={bottom}
                                                        x2={c.x}
                                                        y2={wickBottom}
                                                        stroke={color}
                                                        strokeOpacity="0.65"
                                                        strokeWidth="1.2"
                                                    />

                                                    {/* Gold crown / cap */}
                                                    <rect
                                                        x={c.x - 3.5}
                                                        y={capTop}
                                                        width="7"
                                                        height="4.5"
                                                        rx="1"
                                                        fill="#D4AF37"
                                                    />
                                                    {/* Metallic collar */}
                                                    <rect
                                                        x={c.x - 2.5}
                                                        y={collarTop}
                                                        width="5"
                                                        height="4"
                                                        fill="#E5C87B"
                                                    />

                                                    {/* Glass flacon body */}
                                                    <path
                                                        d={bottlePath}
                                                        fill={color}
                                                        fillOpacity="0.14"
                                                        stroke={color}
                                                        strokeWidth="1.15"
                                                    />

                                                    {/* Fragrance liquid fill inside lower body */}
                                                    <rect
                                                        x={c.x - 6.6}
                                                        y={liquidTop}
                                                        width="13.2"
                                                        height={Math.max(4, bottom - liquidTop - 2.5)}
                                                        rx="1"
                                                        fill={color}
                                                        fillOpacity="0.68"
                                                    />

                                                    {/* Thick glass base */}
                                                    <rect
                                                        x={c.x - 6.6}
                                                        y={bottom - 2.2}
                                                        width="13.2"
                                                        height="1.6"
                                                        rx="0.6"
                                                        fill={darkShade}
                                                        fillOpacity="0.75"
                                                    />

                                                    {/* Left glass specular highlight */}
                                                    <line
                                                        x1={c.x - 5.2}
                                                        y1={shoulderY + 2}
                                                        x2={c.x - 5.2}
                                                        y2={bottom - 3.5}
                                                        stroke="#FAF8F5"
                                                        strokeOpacity="0.4"
                                                        strokeWidth="1"
                                                        strokeLinecap="round"
                                                    />

                                                    {/* Miniature front label plaque */}
                                                    <rect
                                                        x={c.x - 3.5}
                                                        y={top + bodyH * 0.42}
                                                        width="7"
                                                        height="5.5"
                                                        rx="0.6"
                                                        fill="#171513"
                                                        fillOpacity="0.78"
                                                        stroke="#C9A968"
                                                        strokeWidth="0.6"
                                                    />
                                                </motion.g>
                                            );
                                        })}

                                        {/* Glowing gold trend curve */}
                                        <motion.path
                                            d={TREND_PATH}
                                            fill="none"
                                            stroke="#C9A968"
                                            strokeWidth="2.4"
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                            filter="url(#seGoldGlow)"
                                            initial={{ pathLength: 0 }}
                                            animate={{ pathLength: 1 }}
                                            transition={{ duration: 5, ease: "easeInOut" }}
                                        />

                                        {/* Key milestone nodes */}
                                        {[
                                            [156, 134],
                                            [264, 108],
                                            [372, 76],
                                            [444, 50]
                                        ].map(([cx, cy], idx) => (
                                            <motion.circle
                                                key={`${cx}-${cy}`}
                                                cx={cx}
                                                cy={cy}
                                                r={idx === 3 ? 4.5 : 3.2}
                                                fill={idx === 1 ? "#34D399" : "#FAF8F5"}
                                                stroke="#C9A968"
                                                strokeWidth="1.8"
                                                initial={{ scale: 0, opacity: 0 }}
                                                animate={{ scale: 1, opacity: 1 }}
                                                transition={{ duration: 0.45, delay: 1.4 + idx * 1.1 }}
                                            />
                                        ))}

                                        {/* Axis phase labels */}
                                        <text
                                            x="48"
                                            y="220"
                                            fill="#FAF8F5"
                                            fillOpacity="0.55"
                                            fontSize="9"
                                            letterSpacing="1.6"
                                        >
                                            DISCOVERY
                                        </text>
                                        <text
                                            x="246"
                                            y="220"
                                            textAnchor="middle"
                                            fill="#FAF8F5"
                                            fillOpacity="0.55"
                                            fontSize="9"
                                            letterSpacing="1.6"
                                        >
                                            RHYTHM
                                        </text>
                                        <text
                                            x="444"
                                            y="220"
                                            textAnchor="end"
                                            fill="#C9A968"
                                            fillOpacity="0.9"
                                            fontSize="9"
                                            letterSpacing="1.6"
                                        >
                                            EVOLUTION
                                        </text>
                                    </svg>
                                </div>

                                {/* 3 Bottom Pillars inside Insights Card */}
                                <div className="grid grid-cols-1 sm:grid-cols-3 border-t border-[#FAF8F5]/10 divide-y sm:divide-y-0 sm:divide-x divide-[#FAF8F5]/10">
                                    {INSIGHT_PILLARS.map((pillar) => (
                                        <div key={pillar.title} className="p-4 sm:p-5 space-y-1.5">
                                            <h2 className="font-label text-[10px] font-semibold uppercase tracking-[0.16em] text-[#C9A968]">
                                                {pillar.title}
                                            </h2>
                                            <p className="text-xs text-[#FAF8F5]/72 leading-relaxed">
                                                {pillar.copy}
                                            </p>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </motion.div>
                    </div>
                </div>
            </section>

            {/* 2. HOW IT WILL WORK — WARM IVORY EDITORIAL STRIP */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20">
                <div className="max-w-2xl mb-10">
                    <span className="font-label text-[11px] font-semibold uppercase tracking-[0.22em] text-primary-text block mb-2">
                        Architectural Preview
                    </span>
                    <h2 className="font-headline text-3xl sm:text-4xl font-semibold text-on-surface">
                        Designed for Transparency &amp; Craft
                    </h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    {GUARDRAILS.map((item) => {
                        const Icon = item.icon;
                        return (
                            <article
                                key={item.step}
                                className="bg-surface-container-lowest border border-outline-variant rounded-sm p-6 space-y-3"
                            >
                                <div className="flex items-center justify-between">
                                    <span className="font-mono text-xs font-semibold text-primary-text">
                                        {item.step}
                                    </span>
                                    <Icon className="w-4 h-4 text-primary-text" />
                                </div>
                                <h3 className="font-headline text-xl font-semibold text-on-surface">
                                    {item.title}
                                </h3>
                                <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
                                    {item.copy}
                                </p>
                            </article>
                        );
                    })}
                </div>
            </section>

            {/* 3. EARLY ACCESS WAITLIST — DEEP EMERALD */}
            <section id="early-access" className="bg-secondary text-on-secondary py-14 lg:py-16">
                <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-4">
                    <span className="font-label text-[11px] font-semibold uppercase tracking-[0.22em] text-gold-on-dark">
                        Early Access
                    </span>
                    <h2 className="font-headline text-3xl sm:text-4xl font-semibold">
                        Be First to Experience Scent Exchange
                    </h2>
                    <p className="text-sm text-on-secondary/80 max-w-xl mx-auto leading-relaxed">
                        Join the private preview list to receive launch updates when live market insights and
                        controlled dynamic pricing open.
                    </p>

                    <form
                        onSubmit={handleWaitlist}
                        className="flex flex-col sm:flex-row gap-3 max-w-md mx-auto pt-2"
                    >
                        <input
                            type="email"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="Enter your email address"
                            aria-label="Early access email"
                            className="flex-1 px-4 py-3 rounded-sm bg-surface-container-lowest text-on-surface border border-champagne-gold/40 text-sm focus:outline-none focus:border-champagne-gold"
                        />
                        <button
                            type="submit"
                            disabled={waitlistState.loading}
                            className="px-6 py-3 rounded-sm bg-primary text-on-primary hover:bg-primary-hover disabled:opacity-60 font-label text-xs font-semibold uppercase tracking-[0.14em] cursor-pointer"
                        >
                            {waitlistState.loading ? "Joining..." : "Notify Me"}
                        </button>
                    </form>

                    {waitlistState.success && (
                        <p className="text-xs text-gold-on-dark inline-flex items-center gap-1.5 justify-center pt-1">
                            <CheckCircle2 className="w-4 h-4" />
                            <span>{waitlistState.success}</span>
                        </p>
                    )}
                    {waitlistState.error && (
                        <p className="text-xs text-rose-200 pt-1">{waitlistState.error}</p>
                    )}
                </div>
            </section>
        </div>
    );
}
