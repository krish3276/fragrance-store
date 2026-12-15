export default function AdminSectionPlaceholder({ title, subtitle }) {
    return (
        <div className="max-w-5xl bg-surface-container-lowest border border-outline-variant/80 rounded-sm p-6 sm:p-8">
            <span className="font-label text-[10px] font-semibold uppercase tracking-[0.2em] text-primary-text block mb-1.5">
                Admin Foundation Ready
            </span>
            <h2 className="font-headline text-2xl font-semibold text-on-surface">
                {title}
            </h2>
            <p className="text-xs sm:text-sm text-on-surface-variant mt-1.5 max-w-2xl leading-relaxed">
                {subtitle}
            </p>
            <div className="mt-6 pt-5 border-t border-outline-variant/60 text-xs text-on-surface-variant">
                Route protection, layout shell, and navigation are active. Module UI and API
                integration will be added in the next phase.
            </div>
        </div>
    );
}
