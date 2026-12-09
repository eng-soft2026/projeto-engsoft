import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AdminAnalyticsFilterForm } from "../../../src/modules/dashboard/components/admin-analytics-filter-form.jsx";

describe("AdminAnalyticsFilterForm", () => {
    it("starts with empty dates when no period is provided", () => {
        render(<AdminAnalyticsFilterForm />);

        expect(screen.getByLabelText("De (check-in)")).toHaveValue("");
        expect(screen.getByLabelText("Até (check-out)")).toHaveValue("");
    });

    it("uses the service period when no date filters were selected", () => {
        render(
            <AdminAnalyticsFilterForm
                period={{ from: "2026-12-01", to: "2027-01-01" }}
            />,
        );

        expect(screen.getByLabelText("De (check-in)")).toHaveValue(
            "2026-12-01",
        );
        expect(screen.getByLabelText("Até (check-out)")).toHaveValue(
            "2027-01-01",
        );
    });

    it("keeps the selected filters ahead of the service period", () => {
        render(
            <AdminAnalyticsFilterForm
                filters={{ from: "2026-12-10", to: "2026-12-20" }}
                period={{ from: "2026-12-01", to: "2027-01-01" }}
            />,
        );

        expect(screen.getByLabelText("De (check-in)")).toHaveValue(
            "2026-12-10",
        );
        expect(screen.getByLabelText("Até (check-out)")).toHaveValue(
            "2026-12-20",
        );
    });
});
