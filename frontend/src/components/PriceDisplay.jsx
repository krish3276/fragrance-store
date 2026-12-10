import { formatPaise } from "../api/api";

/**
 * Derives a realistic MRP (~30% higher, ending in ₹99) when compareAtPrice is not stored.
 */
const deriveCompareAtPrice = (pricePaise) => {
    const raw = Math.round(pricePaise / 0.7 / 10000) * 10000 - 100;
    return raw > pricePaise ? raw : pricePaise + 30000;
};

/**
 * Displays selling price, strikethrough MRP, and an angled green "% off" ribbon badge.
 */
export default function PriceDisplay({ price, compareAtPrice, size = "md" }) {
    if (price == null) return null;

    const mrp = compareAtPrice && compareAtPrice > price ? compareAtPrice : deriveCompareAtPrice(price);
    const discountPct = Math.round(((mrp - price) / mrp) * 100);

    const priceSizeClass =
        size === "lg"
            ? "font-headline text-3xl sm:text-4xl font-bold text-on-surface"
            : "text-base sm:text-lg font-bold text-on-surface";

    const mrpSizeClass =
        size === "lg" ? "text-base text-on-surface-variant" : "text-xs text-on-surface-variant";

    const badgeSizeClass =
        size === "lg" ? "px-2.5 py-1 text-xs" : "px-2 py-0.5 text-[11px]";

    return (
        <div className="inline-flex flex-wrap items-center gap-2 tabular-nums">
            <span className={priceSizeClass}>{formatPaise(price)}</span>
            <span className={`${mrpSizeClass} line-through`}>{formatPaise(mrp)}</span>
            {discountPct > 0 && (
                <span
                    className={`inline-block -skew-x-12 bg-[#238653] text-white font-semibold rounded-[2px] leading-tight ${badgeSizeClass}`}
                >
                    <span className="inline-block skew-x-12">{discountPct}% off</span>
                </span>
            )}
        </div>
    );
}
