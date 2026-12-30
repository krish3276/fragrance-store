import { Star } from "lucide-react";

export default function ProductRating({ avgRating, totalReviews, className = "" }) {
    if (!(Number(totalReviews) > 0)) return null;

    const formattedRating = Number(avgRating || 0).toFixed(1);

    return (
        <div
            className={`inline-flex items-center gap-1.5 px-2 py-1 rounded bg-white shadow-sm text-xs font-medium text-on-surface tabular-nums leading-none ${className}`.trim()}
        >
            <span>{formattedRating}</span>
            <Star className="w-3 h-3 fill-champagne-gold text-champagne-gold shrink-0" />
            <span className="text-outline-variant" aria-hidden="true">|</span>
            <span className="text-on-surface-variant">{totalReviews}</span>
        </div>
    );
}
