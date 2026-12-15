import { useState } from "react";
import { Check, ChevronDown } from "lucide-react";

export const GENDERS = ["Men", "Women", "Unisex"];

export const SCENT_FAMILIES = ["Woody", "Floral", "Oriental", "Fresh", "Musk", "Gourmand"];

export const PRICE_RANGES = [
    { label: "Under ₹1,000", min: "", max: "99900" },
    { label: "₹1,000 – ₹2,000", min: "100000", max: "200000" },
    { label: "₹2,000 – ₹3,500", min: "200000", max: "350000" },
    { label: "Above ₹3,500", min: "350000", max: "" }
];

function FilterSection({ title, defaultOpen = true, activeCount = 0, children }) {
    const [open, setOpen] = useState(defaultOpen);

    return (
        <div className="border-b border-outline-variant/60 last:border-b-0 py-4 first:pt-0 last:pb-0">
            <button
                type="button"
                onClick={() => setOpen((prev) => !prev)}
                aria-expanded={open}
                className="w-full flex items-center justify-between gap-2 text-left cursor-pointer group"
            >
                <span className="font-label text-[11px] font-semibold uppercase tracking-[0.16em] text-on-surface group-hover:text-primary-text transition-colors">
                    {title}
                    {activeCount > 0 && (
                        <span className="ml-1.5 text-[10px] font-semibold text-primary-text">
                            ({activeCount})
                        </span>
                    )}
                </span>
                <ChevronDown
                    className={`w-4 h-4 text-on-surface-variant transition-transform duration-200 ${
                        open ? "rotate-180" : ""
                    }`}
                />
            </button>

            {open && <div className="mt-3.5">{children}</div>}
        </div>
    );
}

function CheckboxRow({ label, checked, onClick }) {
    return (
        <button
            type="button"
            role="checkbox"
            aria-checked={checked}
            onClick={onClick}
            className={`w-full flex items-center gap-2.5 py-1.5 px-1.5 -mx-1.5 rounded-sm text-left text-[13px] transition-colors cursor-pointer ${
                checked
                    ? "text-on-surface font-medium bg-surface-container-low/80"
                    : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low/50"
            }`}
        >
            <span
                className={`w-4 h-4 rounded-[3px] border flex items-center justify-center shrink-0 transition-colors ${
                    checked
                        ? "bg-charcoal border-charcoal text-gold-on-dark"
                        : "border-outline-variant bg-surface"
                }`}
            >
                {checked && <Check className="w-3 h-3 stroke-[2.5]" />}
            </span>
            <span className="truncate">{label}</span>
        </button>
    );
}

export default function ShopFilterSidebar({
    filters,
    categories,
    collections,
    onUpdateFilter
}) {
    const { gender, category, collection, fragranceFamily, minPrice, maxPrice } = filters;

    return (
        <div className="flex flex-col">
            {/* 1. Audience */}
            <FilterSection title="Audience" activeCount={gender ? 1 : 0}>
                <div className="flex flex-col gap-0.5">
                    {GENDERS.map((g) => (
                        <CheckboxRow
                            key={g}
                            label={g}
                            checked={gender === g}
                            onClick={() => onUpdateFilter({ gender: gender === g ? "" : g })}
                        />
                    ))}
                </div>
            </FilterSection>

            {/* 2. Perfume Format (Live Categories from DB) */}
            <FilterSection title="Perfume Format" activeCount={category ? 1 : 0}>
                {categories.length === 0 ? (
                    <p className="text-xs text-on-surface-variant">Loading formats...</p>
                ) : (
                    <div className="flex flex-col gap-0.5">
                        {categories.map((cat) => {
                            const active = category === cat.slug || category === cat._id;
                            return (
                                <CheckboxRow
                                    key={cat._id}
                                    label={cat.name}
                                    checked={active}
                                    onClick={() =>
                                        onUpdateFilter({ category: active ? "" : cat.slug })
                                    }
                                />
                            );
                        })}
                    </div>
                )}
            </FilterSection>

            {/* 3. Collections (Live Collections from DB) */}
            <FilterSection title="Collections" activeCount={collection ? 1 : 0}>
                {collections.length === 0 ? (
                    <p className="text-xs text-on-surface-variant">Loading collections...</p>
                ) : (
                    <div className="flex flex-col gap-0.5">
                        {collections.map((col) => {
                            const active = collection === col.slug || collection === col._id;
                            return (
                                <CheckboxRow
                                    key={col._id}
                                    label={col.name}
                                    checked={active}
                                    onClick={() =>
                                        onUpdateFilter({ collection: active ? "" : col.slug })
                                    }
                                />
                            );
                        })}
                    </div>
                )}
            </FilterSection>

            {/* 4. Scent Family */}
            <FilterSection title="Scent Family" activeCount={fragranceFamily ? 1 : 0}>
                <div className="grid grid-cols-2 gap-1.5">
                    {SCENT_FAMILIES.map((family) => {
                        const active = fragranceFamily.toLowerCase() === family.toLowerCase();
                        return (
                            <button
                                key={family}
                                type="button"
                                aria-pressed={active}
                                onClick={() =>
                                    onUpdateFilter({ fragranceFamily: active ? "" : family })
                                }
                                className={`px-2.5 py-2 rounded-sm text-xs font-medium border text-left flex items-center justify-between gap-1.5 transition-colors cursor-pointer ${
                                    active
                                        ? "bg-charcoal text-on-charcoal border-charcoal"
                                        : "bg-surface text-on-surface-variant border-outline-variant hover:border-charcoal/50 hover:text-on-surface"
                                }`}
                            >
                                <span className="truncate">{family}</span>
                                {active && <Check className="w-3 h-3 text-gold-on-dark shrink-0" />}
                            </button>
                        );
                    })}
                </div>
            </FilterSection>

            {/* 5. Price (INR) */}
            <FilterSection title="Price" activeCount={minPrice || maxPrice ? 1 : 0}>
                <div className="flex flex-col gap-0.5">
                    {PRICE_RANGES.map((range) => {
                        const active = minPrice === range.min && maxPrice === range.max;
                        return (
                            <CheckboxRow
                                key={range.label}
                                label={range.label}
                                checked={active}
                                onClick={() =>
                                    onUpdateFilter(
                                        active
                                            ? { minPrice: "", maxPrice: "" }
                                            : { minPrice: range.min, maxPrice: range.max }
                                    )
                                }
                            />
                        );
                    })}
                </div>
            </FilterSection>
        </div>
    );
}
