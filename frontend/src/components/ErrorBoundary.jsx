import { Component } from "react";
import { AlertTriangle, Home, RotateCcw } from "lucide-react";

export default class ErrorBoundary extends Component {
    constructor(props) {
        super(props);
        this.state = { hasError: false };
    }

    static getDerivedStateFromError() {
        return { hasError: true };
    }

    componentDidCatch() {
        // Intentionally avoid exposing stack traces or sensitive details in UI
    }

    handleRetry = () => {
        this.setState({ hasError: false });
        if (typeof this.props.onRetry === "function") {
            this.props.onRetry();
        }
    };

    handleGoHome = () => {
        this.setState({ hasError: false });
        if (typeof this.props.onGoHome === "function") {
            this.props.onGoHome();
        } else {
            window.location.assign("/");
        }
    };

    render() {
        if (this.state.hasError) {
            return (
                <div
                    role="alert"
                    className="min-h-[60vh] bg-surface text-on-surface flex items-center justify-center px-4 py-16"
                >
                    <div className="max-w-md w-full bg-surface-container-lowest border border-outline-variant rounded-xl p-8 text-center shadow-sm flex flex-col items-center gap-4">
                        <div className="w-12 h-12 rounded-full bg-surface-container-low border border-outline-variant flex items-center justify-center text-primary-text">
                            <AlertTriangle className="w-5 h-5" />
                        </div>
                        <div className="flex flex-col gap-1.5">
                            <span className="font-label text-[10px] font-semibold uppercase tracking-[0.2em] text-primary-text">
                                Something Went Wrong
                            </span>
                            <h1 className="font-headline text-2xl font-semibold text-on-surface">
                                Unable to display this page
                            </h1>
                            <p className="font-body text-sm text-on-surface-variant leading-relaxed">
                                An unexpected display error occurred. Please try again or return to the Aurelia storefront.
                            </p>
                        </div>
                        <div className="flex flex-wrap items-center justify-center gap-3 pt-2 w-full">
                            <button
                                type="button"
                                onClick={this.handleRetry}
                                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-sm bg-charcoal text-on-charcoal hover:bg-primary hover:text-on-primary font-label text-xs font-semibold uppercase tracking-[0.14em] transition-colors cursor-pointer"
                            >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>Retry</span>
                            </button>
                            <button
                                type="button"
                                onClick={this.handleGoHome}
                                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-sm border border-outline-variant bg-surface hover:border-charcoal text-on-surface font-label text-xs font-semibold uppercase tracking-[0.14em] transition-colors cursor-pointer"
                            >
                                <Home className="w-3.5 h-3.5" />
                                <span>Go Home</span>
                            </button>
                        </div>
                    </div>
                </div>
            );
        }

        return this.props.children;
    }
}
