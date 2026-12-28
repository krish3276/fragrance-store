import { formatPaise } from "../api/api";

/**
 * Displays selling price, and optionally strikethrough MRP + "% off" ribbon
 * only when a real compareAtPrice greater than the selling price is provided.
 */
export default function PriceDisplay({ price, compareAtPrice, size = "md" }) {
    if (price == null) return null;

    const hasDiscount = compareAtPrice != null && compareAtPrice > price;
    const discountPct = hasDiscount
        ? Math.round(((compareAtPrice - price) / compareAtPrice) * 100)
        : 0;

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
            {hasDiscount && (
                <>
                    <span className={`${mrpSizeClass} line-through`}>
                        {formatPaise(compareAtPrice)}
                    </span>
                    {discountPct > 0 && (
                        <span
                            className={`inline-block -skew-x-12 bg-[#238653] text-white font-semibold rounded-[2px] leading-tight ${badgeSizeClass}`}
                        >
                            <span className="inline-block skew-x-12">{discountPct}% off</span>
                        </span>
                    )}
                </>
            )}
        </div>
    );
}
