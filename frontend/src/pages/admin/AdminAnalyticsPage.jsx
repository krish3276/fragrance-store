import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
    AlertTriangle,
    BarChart3,
    Download,
    Flame,
    Heart,
    IndianRupee,
    RefreshCw,
    ShoppingBag,
    TrendingUp
} from "lucide-react";
import API, { formatPaise } from "../../api/api";
import { useAuth } from "../../context/AuthContext";

const RANGE_OPTIONS = [
    { days: 7, label: "7 Days" },
    { days: 30, label: "30 Days" },
    { days: 90, label: "90 Days" },
    { days: 365, label: "12 Months" }
];

const formatShortDate = (isoDate) => {
    if (!isoDate) return "";
    const d = new Date(`${isoDate}T00:00:00`);
    return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
};

const exportToCsv = (filename, headers, rows) => {
    const escapeCell = (val) => {
        const s = String(val ?? "");
        return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const csv = [headers.map(escapeCell).join(","), ...rows.map((r) => r.map(escapeCell).join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
};

function RevenueTrendChart({ points }) {
    const chartData = useMemo(() => {
        if (!points || points.length === 0) return null;
        const w = 620;
        const h = 190;
        const padX = 24;
        const padY = 20;
        const maxRev = Math.max(...points.map((p) => p.revenue), 1);

        const coords = points.map((p, idx) => {
            const x =
                points.length === 1
                    ? w / 2
                    : padX + (idx / (points.length - 1)) * (w - padX * 2);
            const y = h - padY - (p.revenue / maxRev) * (h - padY * 2);
            return { ...p, x, y };
        });

        const linePath = coords.map((c, i) => `${i === 0 ? "M" : "L"} ${c.x} ${c.y}`).join(" ");
        const areaPath =
            coords.length === 1
                ? ""
                : `${linePath} L ${coords[coords.length - 1].x} ${h - padY} L ${coords[0].x} ${h - padY} Z`;

        return { w, h, padX, padY, maxRev, coords, linePath, areaPath };
    }, [points]);

    if (!chartData) {
        return (
            <div className="h-52 flex flex-col items-center justify-center text-center text-xs text-on-surface-variant border border-dashed border-outline-variant rounded-sm">
                <TrendingUp className="w-6 h-6 text-primary-text mb-2 opacity-70" />
                <p>No active orders (COD + Paid) recorded in this period yet.</p>
            </div>
        );
    }

    const { w, h, padX, padY, maxRev, coords, linePath, areaPath } = chartData;
    const first = coords[0];
    const mid = coords[Math.floor(coords.length / 2)];
    const last = coords[coords.length - 1];

    return (
        <div className="space-y-2">
            <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-52 overflow-visible" role="img" aria-label="Revenue trend chart">
                <defs>
                    <linearGradient id="adminRevArea" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#9A7B3E" stopOpacity="0.28" />
                        <stop offset="100%" stopColor="#9A7B3E" stopOpacity="0.0" />
                    </linearGradient>
                </defs>

                {[0, 0.5, 1].map((frac) => {
                    const y = h - padY - frac * (h - padY * 2);
                    const val = Math.round(maxRev * frac);
                    return (
                        <g key={frac}>
                            <line
                                x1={padX}
                                y1={y}
                                x2={w - padX}
                                y2={y}
                                stroke="#E8E2D7"
                                strokeWidth="1"
                            />
                            <text x={padX} y={y - 4} fill="#6E675F" fontSize="10">
                                {formatPaise(val)}
                            </text>
                        </g>
                    );
                })}

                {areaPath && <path d={areaPath} fill="url(#adminRevArea)" />}
                {coords.length > 1 && (
                    <path
                        d={linePath}
                        fill="none"
                        stroke="#9A7B3E"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                )}
                {coords.map((c) => (
                    <circle
                        key={c.date}
                        cx={c.x}
                        cy={c.y}
                        r={coords.length <= 12 ? 3.5 : 2.5}
                        fill="#171513"
                        stroke="#C9A968"
                        strokeWidth="1.5"
                    >
                        <title>{`${formatShortDate(c.date)}: ${formatPaise(c.revenue)} (${c.orders} orders)`}</title>
                    </circle>
                ))}
            </svg>

            <div className="flex items-center justify-between text-[11px] text-on-surface-variant px-2">
                <span>{formatShortDate(first.date)}</span>
                {coords.length > 2 && <span>{formatShortDate(mid.date)}</span>}
                {coords.length > 1 && <span>{formatShortDate(last.date)}</span>}
            </div>
        </div>
    );
}

export default function AdminAnalyticsPage() {
    const navigate = useNavigate();
    const { logout } = useAuth();

    const [days, setDays] = useState(30);
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const fetchAnalytics = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const res = await API.get(`/admin/dashboard/analytics?days=${days}`);
            setData(res.data?.data || null);
        } catch (err) {
            if (err.response?.status === 401) {
                logout();
                navigate("/admin/login", { replace: true });
                return;
            }
            setError(err.response?.data?.message || "Failed to load analytics.");
        } finally {
            setLoading(false);
        }
    }, [days, logout, navigate]);

    useEffect(() => {
        fetchAnalytics();
    }, [fetchAnalytics]);

    if (loading) {
        return (
            <div className="space-y-5">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    {[0, 1, 2, 3].map((i) => (
                        <div key={i} className="h-24 bg-surface-container-lowest border border-outline-variant rounded-sm animate-pulse" />
                    ))}
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    <div className="lg:col-span-8 h-72 bg-surface-container-lowest border border-outline-variant rounded-sm animate-pulse" />
                    <div className="lg:col-span-4 h-72 bg-surface-container-lowest border border-outline-variant rounded-sm animate-pulse" />
                </div>
            </div>
        );
    }

    if (error || !data) {
        return (
            <div className="bg-surface-container-lowest border border-red-200 rounded-sm p-8 text-center space-y-3">
                <AlertTriangle className="w-8 h-8 text-[#991B1B] mx-auto" />
                <h2 className="font-headline text-xl font-semibold text-on-surface">
                    Could Not Load Analytics
                </h2>
                <p className="text-sm text-on-surface-variant">{error}</p>
                <button
                    type="button"
                    onClick={fetchAnalytics}
                    className="px-5 py-2 rounded-sm bg-charcoal text-on-charcoal text-xs font-semibold uppercase tracking-wider cursor-pointer"
                >
                    Retry
                </button>
            </div>
        );
    }

    const {
        summary,
        revenueTrend,
        paymentMethodSplit,
        topCities,
        customerSplit,
        hotProducts,
        couponPerformance,
        mostWishlisted
    } = data;

    const totalPaymentOrders = paymentMethodSplit.reduce((sum, p) => sum + p.orders, 0);
    const maxCityRevenue = Math.max(...topCities.map((c) => c.revenue), 1);

    const totalCustOrders =
        customerSplit.newCustomers.orders + customerSplit.repeatCustomers.orders;
    const repeatPct =
        totalCustOrders > 0
            ? Math.round((customerSplit.repeatCustomers.orders / totalCustOrders) * 100)
            : 0;
    const newPct = totalCustOrders > 0 ? 100 - repeatPct : 0;

    return (
        <div className="space-y-6">
            {/* Period Filter & Refresh */}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                    {RANGE_OPTIONS.map((opt) => (
                        <button
                            key={opt.days}
                            type="button"
                            onClick={() => setDays(opt.days)}
                            className={`px-3.5 py-1.5 rounded-sm border text-xs font-semibold transition-colors cursor-pointer ${
                                days === opt.days
                                    ? "bg-charcoal text-on-charcoal border-charcoal"
                                    : "bg-surface-container-lowest text-on-surface border-outline-variant hover:border-charcoal"
                            }`}
                        >
                            {opt.label}
                        </button>
                    ))}
                </div>

                <button
                    type="button"
                    onClick={fetchAnalytics}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm border border-outline-variant bg-surface-container-lowest hover:border-charcoal text-xs font-semibold uppercase tracking-wider cursor-pointer"
                >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Refresh</span>
                </button>
            </div>

            {/* KPI Summary Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                    {
                        label: `Placed Sales (${days}d)`,
                        value: formatPaise(summary.totalRevenue),
                        icon: IndianRupee
                    },
                    {
                        label: `Orders (${days}d)`,
                        value: summary.totalOrders,
                        icon: ShoppingBag
                    },
                    {
                        label: "Avg Order Value",
                        value: formatPaise(summary.avgOrderValue),
                        icon: BarChart3
                    },
                    {
                        label: "Units Sold",
                        value: summary.totalUnits,
                        icon: Flame
                    }
                ].map((kpi) => {
                    const Icon = kpi.icon;
                    return (
                        <div
                            key={kpi.label}
                            className="bg-surface-container-lowest border border-outline-variant rounded-sm p-5 space-y-2"
                        >
                            <div className="flex items-center justify-between">
                                <span className="font-label text-[10px] font-semibold uppercase tracking-[0.16em] text-on-surface-variant">
                                    {kpi.label}
                                </span>
                                <Icon className="w-4 h-4 text-primary-text" />
                            </div>
                            <p className="font-headline text-2xl sm:text-3xl font-semibold text-on-surface tabular-nums">
                                {kpi.value}
                            </p>
                        </div>
                    );
                })}
            </div>

            {/* Row 1: Revenue Trend + Payment Method Split */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <section className="lg:col-span-8 bg-surface-container-lowest border border-outline-variant rounded-sm p-6 space-y-4">
                    <div className="flex items-center justify-between">
                        <div>
                            <h2 className="font-headline text-xl font-semibold text-on-surface">
                                Revenue Trend
                            </h2>
                            <p className="text-xs text-on-surface-variant">
                                Daily non-cancelled order revenue over the last {days} days
                            </p>
                        </div>
                    </div>
                    <RevenueTrendChart points={revenueTrend} />
                </section>

                <section className="lg:col-span-4 bg-surface-container-lowest border border-outline-variant rounded-sm p-6 space-y-4">
                    <div>
                        <h2 className="font-headline text-xl font-semibold text-on-surface">
                            Payment Methods
                        </h2>
                        <p className="text-xs text-on-surface-variant">
                            Share of orders by payment method
                        </p>
                    </div>

                    {paymentMethodSplit.length === 0 ? (
                        <p className="text-xs text-on-surface-variant py-8 text-center">
                            No payment data in this period.
                        </p>
                    ) : (
                        <div className="space-y-4 pt-2">
                            {paymentMethodSplit.map((pm) => {
                                const pct =
                                    totalPaymentOrders > 0
                                        ? Math.round((pm.orders / totalPaymentOrders) * 100)
                                        : 0;
                                return (
                                    <div key={pm.method} className="space-y-1.5">
                                        <div className="flex justify-between text-xs">
                                            <span className="font-semibold text-on-surface">
                                                {pm.method === "COD" ? "Cash on Delivery (COD)" : pm.method}
                                            </span>
                                            <span className="tabular-nums text-on-surface-variant">
                                                {pct}% ({pm.orders}) · {formatPaise(pm.revenue)}
                                            </span>
                                        </div>
                                        <div className="h-2.5 rounded-full bg-surface-container-low overflow-hidden">
                                            <div
                                                className={`h-full rounded-full ${
                                                    pm.method === "COD" ? "bg-[#171513]" : "bg-[#9A7B3E]"
                                                }`}
                                                style={{ width: `${pct}%` }}
                                            />
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </section>
            </div>

            {/* Row 2: Top Cities + New vs Repeat Customer Split */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <section className="lg:col-span-6 bg-surface-container-lowest border border-outline-variant rounded-sm p-6 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                        <h2 className="font-headline text-xl font-semibold text-on-surface">
                            Top Cities
                        </h2>
                        {topCities.length > 0 && (
                            <button
                                type="button"
                                onClick={() =>
                                    exportToCsv(
                                        `aurelia-top-cities-${days}d.csv`,
                                        ["City", "Orders", "Revenue (INR)"],
                                        topCities.map((c) => [c.city, c.orders, (c.revenue / 100).toFixed(2)])
                                    )
                                }
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm border border-outline-variant hover:border-charcoal text-[10px] font-semibold uppercase tracking-wider cursor-pointer"
                            >
                                <Download className="w-3 h-3" />
                                <span>Export CSV</span>
                            </button>
                        )}
                    </div>

                    {topCities.length === 0 ? (
                        <p className="text-xs text-on-surface-variant py-6 text-center">
                            No city data in this period.
                        </p>
                    ) : (
                        <div className="space-y-3">
                            {topCities.map((city) => {
                                const widthPct = Math.max(8, Math.round((city.revenue / maxCityRevenue) * 100));
                                return (
                                    <div key={city.city} className="grid grid-cols-12 items-center gap-3 text-xs">
                                        <span className="col-span-4 font-medium text-on-surface truncate">
                                            {city.city}
                                        </span>
                                        <div className="col-span-5 h-2.5 rounded-full bg-surface-container-low overflow-hidden">
                                            <div
                                                className="h-full rounded-full bg-[#B89A52]"
                                                style={{ width: `${widthPct}%` }}
                                            />
                                        </div>
                                        <span className="col-span-3 text-right font-semibold tabular-nums">
                                            {formatPaise(city.revenue)}
                                        </span>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </section>

                <section className="lg:col-span-6 bg-surface-container-lowest border border-outline-variant rounded-sm p-6 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                        <h2 className="font-headline text-xl font-semibold text-on-surface">
                            Customer Split (New vs Repeat)
                        </h2>
                        {totalCustOrders > 0 && (
                            <button
                                type="button"
                                onClick={() =>
                                    exportToCsv(
                                        `aurelia-customer-split-${days}d.csv`,
                                        ["Segment", "Customers", "Orders", "Revenue (INR)"],
                                        [
                                            [
                                                "Repeat Customers",
                                                customerSplit.repeatCustomers.customers,
                                                customerSplit.repeatCustomers.orders,
                                                (customerSplit.repeatCustomers.revenue / 100).toFixed(2)
                                            ],
                                            [
                                                "New Customers",
                                                customerSplit.newCustomers.customers,
                                                customerSplit.newCustomers.orders,
                                                (customerSplit.newCustomers.revenue / 100).toFixed(2)
                                            ]
                                        ]
                                    )
                                }
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm border border-outline-variant hover:border-charcoal text-[10px] font-semibold uppercase tracking-wider cursor-pointer"
                            >
                                <Download className="w-3 h-3" />
                                <span>Export CSV</span>
                            </button>
                        )}
                    </div>

                    {totalCustOrders === 0 ? (
                        <p className="text-xs text-on-surface-variant py-6 text-center">
                            No customer orders in this period.
                        </p>
                    ) : (
                        <div className="flex flex-col sm:flex-row items-center gap-6 pt-1">
                            {/* CSS Donut */}
                            <div
                                className="relative w-32 h-32 rounded-full flex items-center justify-center shrink-0"
                                style={{
                                    background: `conic-gradient(#0F3D33 0% ${repeatPct}%, #B89A52 ${repeatPct}% 100%)`
                                }}
                            >
                                <div className="w-20 h-20 rounded-full bg-surface-container-lowest flex flex-col items-center justify-center text-center">
                                    <span className="font-headline text-xl font-semibold text-on-surface leading-none">
                                        {repeatPct}%
                                    </span>
                                    <span className="text-[10px] text-on-surface-variant mt-0.5">
                                        Repeat
                                    </span>
                                </div>
                            </div>

                            <div className="space-y-3 flex-1 w-full">
                                <div className="flex items-start gap-2.5">
                                    <span className="w-3 h-3 rounded-full bg-[#0F3D33] mt-1 shrink-0" />
                                    <div>
                                        <p className="text-sm font-semibold text-on-surface">
                                            Repeat Customers ({repeatPct}%)
                                        </p>
                                        <p className="text-xs text-on-surface-variant tabular-nums">
                                            {customerSplit.repeatCustomers.orders} orders ·{" "}
                                            {formatPaise(customerSplit.repeatCustomers.revenue)}
                                        </p>
                                    </div>
                                </div>
                                <div className="flex items-start gap-2.5">
                                    <span className="w-3 h-3 rounded-full bg-[#B89A52] mt-1 shrink-0" />
                                    <div>
                                        <p className="text-sm font-semibold text-on-surface">
                                            New Customers ({newPct}%)
                                        </p>
                                        <p className="text-xs text-on-surface-variant tabular-nums">
                                            {customerSplit.newCustomers.orders} orders ·{" "}
                                            {formatPaise(customerSplit.newCustomers.revenue)}
                                        </p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}
                </section>
            </div>

            {/* Row 3: Hot / Best-Selling Products + Coupon Performance */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <section className="lg:col-span-6 bg-surface-container-lowest border border-outline-variant rounded-sm p-6 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                            <Flame className="w-4 h-4 text-primary-text" />
                            <h2 className="font-headline text-xl font-semibold text-on-surface">
                                Hot &amp; Best-Selling Products
                            </h2>
                        </div>
                        {hotProducts.length > 0 && (
                            <button
                                type="button"
                                onClick={() =>
                                    exportToCsv(
                                        `aurelia-hot-products-${days}d.csv`,
                                        ["Product", "Size", "Units Sold", "Revenue (INR)"],
                                        hotProducts.map((p) => [
                                            p.productName,
                                            p.size,
                                            p.unitsSold,
                                            (p.revenue / 100).toFixed(2)
                                        ])
                                    )
                                }
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm border border-outline-variant hover:border-charcoal text-[10px] font-semibold uppercase tracking-wider cursor-pointer"
                            >
                                <Download className="w-3 h-3" />
                                <span>Export CSV</span>
                            </button>
                        )}
                    </div>

                    {hotProducts.length === 0 ? (
                        <p className="text-xs text-on-surface-variant py-6 text-center">
                            No product sales in this period.
                        </p>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse text-sm">
                                <thead>
                                    <tr className="border-b border-outline-variant text-[10px] font-label uppercase tracking-wider text-on-surface-variant">
                                        <th className="py-2 pr-3">Product</th>
                                        <th className="py-2 px-3 text-right">Units</th>
                                        <th className="py-2 pl-3 text-right">Revenue</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-outline-variant/60 text-xs sm:text-sm">
                                    {hotProducts.map((item, idx) => (
                                        <tr key={`${item.productName}-${item.size}-${idx}`}>
                                            <td className="py-2.5 pr-3 font-medium text-on-surface">
                                                {item.productName}{" "}
                                                <span className="text-xs text-on-surface-variant">
                                                    ({item.size})
                                                </span>
                                            </td>
                                            <td className="py-2.5 px-3 text-right tabular-nums">
                                                {item.unitsSold}
                                            </td>
                                            <td className="py-2.5 pl-3 text-right font-semibold tabular-nums">
                                                {formatPaise(item.revenue)}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>

                <section className="lg:col-span-6 bg-surface-container-lowest border border-outline-variant rounded-sm p-6 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                        <h2 className="font-headline text-xl font-semibold text-on-surface">
                            Coupon Performance
                        </h2>
                        {couponPerformance.length > 0 && (
                            <button
                                type="button"
                                onClick={() =>
                                    exportToCsv(
                                        `aurelia-coupons-${days}d.csv`,
                                        ["Code", "Uses", "Discount (INR)", "Revenue (INR)"],
                                        couponPerformance.map((c) => [
                                            c.code,
                                            c.uses,
                                            (c.totalDiscount / 100).toFixed(2),
                                            (c.revenue / 100).toFixed(2)
                                        ])
                                    )
                                }
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm border border-outline-variant hover:border-charcoal text-[10px] font-semibold uppercase tracking-wider cursor-pointer"
                            >
                                <Download className="w-3 h-3" />
                                <span>Export CSV</span>
                            </button>
                        )}
                    </div>

                    {couponPerformance.length === 0 ? (
                        <p className="text-xs text-on-surface-variant py-6 text-center">
                            No coupons redeemed in this period.
                        </p>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse text-sm">
                                <thead>
                                    <tr className="border-b border-outline-variant text-[10px] font-label uppercase tracking-wider text-on-surface-variant">
                                        <th className="py-2 pr-3">Code</th>
                                        <th className="py-2 px-3 text-right">Uses</th>
                                        <th className="py-2 px-3 text-right">Discount</th>
                                        <th className="py-2 pl-3 text-right">Revenue</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-outline-variant/60 text-xs sm:text-sm">
                                    {couponPerformance.map((c) => (
                                        <tr key={c.code}>
                                            <td className="py-2.5 pr-3 font-mono text-xs font-semibold text-on-surface">
                                                {c.code}
                                            </td>
                                            <td className="py-2.5 px-3 text-right tabular-nums">
                                                {c.uses}
                                            </td>
                                            <td className="py-2.5 px-3 text-right tabular-nums text-on-surface-variant">
                                                {formatPaise(c.totalDiscount)}
                                            </td>
                                            <td className="py-2.5 pl-3 text-right font-semibold tabular-nums">
                                                {formatPaise(c.revenue)}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>
            </div>

            {/* Row 4: Most Wishlisted Fragrances */}
            <section className="bg-surface-container-lowest border border-outline-variant rounded-sm p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                        <Heart className="w-4 h-4 text-primary-text" />
                        <h2 className="font-headline text-xl font-semibold text-on-surface">
                            Most Wishlisted Fragrances (Demand Signal)
                        </h2>
                    </div>
                    <Link
                        to="/admin/products"
                        className="text-xs font-semibold text-primary-text hover:underline"
                    >
                        Manage Products →
                    </Link>
                </div>

                {mostWishlisted.length === 0 ? (
                    <p className="text-xs text-on-surface-variant">No wishlist saves recorded yet.</p>
                ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {mostWishlisted.map((w) => (
                            <div
                                key={w.productId}
                                className="p-3.5 rounded-sm border border-outline-variant/80 bg-surface flex items-center justify-between gap-3"
                            >
                                <div className="min-w-0">
                                    <p className="font-semibold text-sm text-on-surface truncate">
                                        {w.name}
                                    </p>
                                    <p className="text-[11px] text-on-surface-variant">
                                        {w.fragranceFamily}
                                    </p>
                                </div>
                                <span className="px-2.5 py-1 rounded-sm bg-champagne-gold/15 border border-champagne-gold/40 text-xs font-semibold tabular-nums text-primary-text shrink-0">
                                    {w.wishlistCount} saves
                                </span>
                            </div>
                        ))}
                    </div>
                )}
            </section>
        </div>
    );
}
