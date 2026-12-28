import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import PriceDisplay from "../components/PriceDisplay";

describe("PriceDisplay", () => {
    it("shows only selling price when compareAtPrice is missing", () => {
        render(<PriceDisplay price={149900} />);

        expect(screen.getByText("₹1,499")).toBeInTheDocument();
        expect(screen.queryByText(/% off/i)).not.toBeInTheDocument();
        expect(screen.queryByText("₹1,499").className).not.toMatch(/line-through/);
    });

    it("hides MRP and discount badge when compareAtPrice is less than or equal to price", () => {
        const { rerender } = render(<PriceDisplay price={149900} compareAtPrice={149900} />);
        expect(screen.queryByText(/% off/i)).not.toBeInTheDocument();

        rerender(<PriceDisplay price={149900} compareAtPrice={120000} />);
        expect(screen.queryByText("₹1,200")).not.toBeInTheDocument();
        expect(screen.queryByText(/% off/i)).not.toBeInTheDocument();
    });

    it("renders real compareAtPrice strikethrough and discount badge when compareAtPrice > price", () => {
        render(<PriceDisplay price={150000} compareAtPrice={200000} />);

        expect(screen.getByText("₹1,500")).toBeInTheDocument();
        expect(screen.getByText("₹2,000")).toBeInTheDocument();
        expect(screen.getByText("25% off")).toBeInTheDocument();
    });
});
