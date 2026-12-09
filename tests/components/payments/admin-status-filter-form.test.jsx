import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PAYMENT_STATUSES } from "../../../src/constants/payment.js";
import { PAYMENT_STATUS_OPTIONS } from "../../../src/modules/payments/admin-payment-filters.js";
import { AdminStatusFilterForm } from "../../../src/modules/payments/components/admin-status-filter-form.jsx";

function renderForm(status) {
    return render(
        <AdminStatusFilterForm
            action="/admin/payments"
            label="Filtrar pagamentos"
            id="admin-payments-status"
            options={PAYMENT_STATUS_OPTIONS}
            status={status}
        />,
    );
}

describe("AdminStatusFilterForm", () => {
    it("starts with every status", () => {
        renderForm();

        expect(
            screen.getByRole("form", { name: "Filtrar pagamentos" }),
        ).toHaveAttribute("action", "/admin/payments");
        expect(screen.getByLabelText("Status")).toHaveValue("");
    });

    it("keeps the selected status", () => {
        renderForm(PAYMENT_STATUSES.PAID);

        expect(screen.getByLabelText("Status")).toHaveValue(
            PAYMENT_STATUSES.PAID,
        );
    });
});
