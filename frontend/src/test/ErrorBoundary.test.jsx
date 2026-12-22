import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ErrorBoundary from "../components/ErrorBoundary";

function Bomb({ shouldThrow }) {
    if (shouldThrow) {
        throw new Error("Sensitive internal stack detail");
    }
    return <div>Healthy Storefront Content</div>;
}

describe("ErrorBoundary", () => {
    it("catches render errors, hides sensitive error details, and supports Retry & Go Home", async () => {
        const user = userEvent.setup();
        const spy = vi.spyOn(console, "error").mockImplementation(() => {});
        const onRetry = vi.fn();
        const onGoHome = vi.fn();

        const { rerender } = render(
            <ErrorBoundary onRetry={onRetry} onGoHome={onGoHome}>
                <Bomb shouldThrow={true} />
            </ErrorBoundary>
        );

        expect(screen.getByRole("alert")).toBeInTheDocument();
        expect(screen.getByText(/Unable to display this page/i)).toBeInTheDocument();
        expect(screen.queryByText(/Sensitive internal stack detail/i)).not.toBeInTheDocument();

        rerender(
            <ErrorBoundary onRetry={onRetry} onGoHome={onGoHome}>
                <Bomb shouldThrow={false} />
            </ErrorBoundary>
        );

        await user.click(screen.getByRole("button", { name: /Retry/i }));
        expect(onRetry).toHaveBeenCalledTimes(1);
        expect(screen.getByText("Healthy Storefront Content")).toBeInTheDocument();

        rerender(
            <ErrorBoundary onRetry={onRetry} onGoHome={onGoHome}>
                <Bomb shouldThrow={true} />
            </ErrorBoundary>
        );
        await user.click(screen.getByRole("button", { name: /Go Home/i }));
        expect(onGoHome).toHaveBeenCalledTimes(1);

        spy.mockRestore();
    });
});
