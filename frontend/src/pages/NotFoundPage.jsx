import { Link } from "react-router-dom";

export default function NotFoundPage() {
    return (
        <div className="bg-surface text-on-surface min-h-[70vh] flex items-center justify-center px-4 py-16">
            <div className="max-w-md w-full bg-surface-container-lowest border border-outline-variant rounded-sm p-8 sm:p-10 text-center flex flex-col items-center gap-3">
                <span className="font-label text-[10px] font-semibold uppercase tracking-[0.22em] text-primary-text">
                    404 Error
                </span>
                <h1 className="font-display text-3xl sm:text-4xl font-semibold text-on-surface">
                    Page Not Found
                </h1>
                <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
                    The page you&apos;re looking for doesn&apos;t exist or may have been moved.
                </p>
                <div className="mt-3 flex flex-wrap items-center justify-center gap-3">
                    <Link
                        to="/"
                        className="px-6 py-2.5 rounded-sm bg-charcoal text-on-charcoal hover:bg-primary hover:text-on-primary font-label text-xs font-semibold uppercase tracking-[0.14em] transition-colors"
                    >
                        Back to Home
                    </Link>
                    <Link
                        to="/shop"
                        className="px-6 py-2.5 rounded-sm border border-outline-variant bg-surface hover:border-charcoal text-on-surface font-label text-xs font-semibold uppercase tracking-[0.14em] transition-colors"
                    >
                        Explore Shop
                    </Link>
                </div>
            </div>
        </div>
    );
}
