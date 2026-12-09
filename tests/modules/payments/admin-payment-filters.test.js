import { describe, expect, it } from "vitest";
import {
    PAYMENT_METHODS,
    PAYMENT_STATUSES,
    REFUND_STATUSES,
} from "../../../src/constants/payment.js";
import {
    buildAdminPaymentsHref,
    buildAdminRefundsHref,
    formatInstallments,
    getPaymentMethodLabel,
    getPaymentStatusLabel,
    getPaymentStatusTone,
    getRefundStatusLabel,
    getRefundStatusTone,
    PAYMENT_STATUS_OPTIONS,
    readAdminPaymentQuery,
    readAdminRefundQuery,
    REFUND_STATUS_OPTIONS,
} from "../../../src/modules/payments/admin-payment-filters.js";

describe("admin payment filters", () => {
    it("labels every payment and refund status and method", () => {
        expect(PAYMENT_STATUS_OPTIONS.map(({ value }) => value)).toEqual(
            Object.values(PAYMENT_STATUSES),
        );
        expect(REFUND_STATUS_OPTIONS.map(({ value }) => value)).toEqual(
            Object.values(REFUND_STATUSES),
        );
        expect(
            Object.values(PAYMENT_METHODS).map(getPaymentMethodLabel),
        ).toEqual(["Cartão de crédito", "Cartão de débito", "PIX"]);
        expect(getPaymentMethodLabel("UNKNOWN")).toBe("UNKNOWN");
    });

    it("uses the danger tone for a refused payment and a failed refund", () => {
        expect(getPaymentStatusTone(PAYMENT_STATUSES.FAILED)).toBe("danger");
        expect(getRefundStatusTone(REFUND_STATUSES.FAILED)).toBe("danger");
        expect(getRefundStatusLabel(REFUND_STATUSES.FAILED)).toBe("Falhou");
        expect(getPaymentStatusLabel("UNKNOWN")).toBe("UNKNOWN");
        expect(getRefundStatusTone("UNKNOWN")).toBe("neutral");
    });

    it("formats the installments", () => {
        expect(formatInstallments(1)).toBe("à vista");
        expect(formatInstallments(6)).toBe("6x");
    });

    it("reads a valid status and page", () => {
        expect(readAdminPaymentQuery({ status: " PAID ", page: "3" })).toEqual({
            status: PAYMENT_STATUSES.PAID,
            page: 3,
            pageSize: 20,
        });
        expect(readAdminRefundQuery({ status: "FAILED" })).toEqual({
            status: REFUND_STATUSES.FAILED,
            page: 1,
            pageSize: 20,
        });
    });

    it("drops an unknown status and an invalid page", () => {
        expect(readAdminPaymentQuery({ status: "FAILED", page: "x" })).toEqual({
            status: PAYMENT_STATUSES.FAILED,
            page: 1,
            pageSize: 20,
        });
        expect(readAdminRefundQuery({ status: "PAID", page: "0" })).toEqual({
            status: undefined,
            page: 1,
            pageSize: 20,
        });
        expect(readAdminRefundQuery()).toEqual({
            status: undefined,
            page: 1,
            pageSize: 20,
        });
    });

    it("builds the list hrefs", () => {
        expect(buildAdminPaymentsHref(undefined)).toBe("/admin/payments");
        expect(buildAdminPaymentsHref(PAYMENT_STATUSES.PAID, 2)).toBe(
            "/admin/payments?status=PAID&page=2",
        );
        expect(buildAdminRefundsHref(REFUND_STATUSES.FAILED)).toBe(
            "/admin/refunds?status=FAILED",
        );
        expect(buildAdminRefundsHref(undefined, 4)).toBe(
            "/admin/refunds?page=4",
        );
    });
});

describe("unknown payment and refund statuses", () => {
    it("falls back to the raw status and a neutral tone", () => {
        expect(getPaymentStatusLabel("UNKNOWN")).toBe("UNKNOWN");
        expect(getPaymentStatusTone("UNKNOWN")).toBe("neutral");
        expect(getRefundStatusLabel("UNKNOWN")).toBe("UNKNOWN");
        expect(getRefundStatusTone("UNKNOWN")).toBe("neutral");
    });
});
