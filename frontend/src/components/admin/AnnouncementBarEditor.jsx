export default function AnnouncementBarEditor({ value = {}, onChange }) {
    const updateField = (key, fieldVal) => {
        onChange({ ...value, [key]: fieldVal });
    };

    return (
        <section className="bg-surface-container-lowest border border-outline-variant/80 rounded-sm p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-outline-variant/60">
                <div>
                    <h2 className="font-headline text-xl font-semibold text-on-surface">
                        Top Announcement Bar
                    </h2>
                    <p className="text-xs text-on-surface-variant">
                        Displayed above the storefront navbar only when enabled and text is non-empty
                    </p>
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-semibold text-on-surface cursor-pointer">
                    <input
                        type="checkbox"
                        checked={Boolean(value.enabled)}
                        onChange={(e) => updateField("enabled", e.target.checked)}
                        className="w-4 h-4 accent-[#1B1B1B]"
                    />
                    <span>Enabled</span>
                </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-on-surface mb-1">
                        Announcement Text
                    </label>
                    <input
                        type="text"
                        value={value.text || ""}
                        onChange={(e) => updateField("text", e.target.value)}
                        placeholder="Free shipping on orders above ₹999"
                        className="w-full px-3.5 py-2 rounded-sm bg-surface border border-outline-variant text-sm focus:outline-none focus:border-charcoal"
                    />
                </div>
                <div>
                    <label className="block text-xs font-semibold text-on-surface mb-1">
                        Link Text (Optional)
                    </label>
                    <input
                        type="text"
                        value={value.linkText || ""}
                        onChange={(e) => updateField("linkText", e.target.value)}
                        placeholder="Shop Now"
                        className="w-full px-3.5 py-2 rounded-sm bg-surface border border-outline-variant text-sm focus:outline-none focus:border-charcoal"
                    />
                </div>
            </div>

            <div>
                <label className="block text-xs font-semibold text-on-surface mb-1">
                    Destination Link (Optional)
                </label>
                <input
                    type="text"
                    value={value.link || ""}
                    onChange={(e) => updateField("link", e.target.value)}
                    placeholder="/shop"
                    className="w-full px-3.5 py-2 rounded-sm bg-surface border border-outline-variant text-sm font-mono focus:outline-none focus:border-charcoal"
                />
            </div>
        </section>
    );
}
