import { beforeEach, describe, expect, it, vi } from "vitest";
import AdminPaymentsPage, {
    metadata as paymentsMetadata,
} from "../../../src/app/(admin)/admin/payments/page.jsx";
import AdminRefundsPage, {
    metadata as refundsMetadata,
} from "../../../src/app/(admin)/admin/refunds/page.jsx";
import AdminReservationPage from "../../../src/app/(admin)/admin/reservations/[id]/page.jsx";
import AdminReservationsPage, {
    metadata as reservationsMetadata,
} from "../../../src/app/(admin)/admin/reservations/page.jsx";
import { USER_ROLES } from "../../../src/constants/user-roles.js";
import { ERROR_CODES, NotFoundError } from "../../../src/lib/errors.js";
import { AdminPaymentList } from "../../../src/modules/payments/components/admin-payment-list.jsx";
import { AdminRefundList } from "../../../src/modules/payments/components/admin-refund-list.jsx";
import { AdminStatusFilterForm } from "../../../src/modules/payments/components/admin-status-filter-form.jsx";
import { AdminReservationDetail } from "../../../src/modules/reservations/components/admin-reservation-detail.jsx";
import { AdminReservationFilterForm } from "../../../src/modules/reservations/components/admin-reservation-filter-form.jsx";
import { AdminReservationList } from "../../../src/modules/reservations/components/admin-reservation-list.jsx";

const {
    requirePageRole,
    notFound,
    listReservations,
    getReservation,
    listPayments,
    listRefunds,
} = vi.hoisted(() => ({
    requirePageRole: vi.fn(),
    notFound: vi.fn(() => {
        throw new Error("NEXT_NOT_FOUND");
    }),
    listReservations: vi.fn(),
    getReservation: vi.fn(),
    listPayments: vi.fn(),
    listRefunds: vi.fn(),
}));

vi.mock("next/navigation", () => ({ notFound }));
vi.mock("../../../src/modules/auth/guards.js", () => ({ requirePageRole }));
vi.mock("../../../src/services/admin-reservation-service.js", () => ({
    adminReservationService: { listReservations, getReservation },
}));
vi.mock("../../../src/services/admin-payment-service.js", () => ({
    adminPaymentService: { listPayments, listRefunds },
}));

const ADMIN = Object.freeze({ id: "admin-1", role: USER_ROLES.ADMIN });
const RESERVATION_ID = "5b0c2a9e-4f1d-4c3a-9b8e-1f2d3c4b5a69";
const DEFAULT_PAGE_SIZE = 20;

function findElementByType(element, type) {
    if (!element || typeof element !== "object") {
        return null;
    }
    if (element.type === type) {
        return element;
    }
    const children = [element.props?.children].flat();
    for (const child of children) {
        const match = findElementByType(child, type);
        if (match) {
            return match;
        }
    }
    return null;
}

beforeEach(() => {
    vi.clearAllMocks();
    requirePageRole.mockResolvedValue(ADMIN);
});

describe("AdminReservationsPage", () => {
    it("requires an admin and passes the parsed filters", async () => {
        const items = [{ id: RESERVATION_ID }];
        listReservations.mockResolvedValue({ items, total: 21 });

        const element = await AdminReservationsPage({
            searchParams: Promise.resolve({
                status: "CONFIRMED",
                code: "abcd",
                page: "2",
            }),
        });

        expect(reservationsMetadata.title).toBe("Reservas | Reserva de Hotéis");
        expect(requirePageRole).toHaveBeenCalledWith([USER_ROLES.ADMIN]);
        expect(listReservations).toHaveBeenCalledWith(ADMIN, {
            status: "CONFIRMED",
            code: "ABCD",
            page: 2,
            pageSize: DEFAULT_PAGE_SIZE,
        });
        expect(
            findElementByType(element, AdminReservationFilterForm).props,
        ).toEqual({ filters: { status: "CONFIRMED", code: "ABCD" } });
        expect(
            findElementByType(element, AdminReservationList).props,
        ).toMatchObject({ items, page: 2, total: 21 });
    });
});

describe("AdminReservationPage", () => {
    it("renders the detail with the customer and payments", async () => {
        const detail = {
            reservation: { id: RESERVATION_ID },
            customer: { id: "customer-1" },
            payments: [],
        };
        getReservation.mockResolvedValue(detail);

        const element = await AdminReservationPage({
            params: Promise.resolve({ id: RESERVATION_ID }),
        });

        expect(getReservation).toHaveBeenCalledWith(ADMIN, RESERVATION_ID);
        expect(element.type).toBe(AdminReservationDetail);
        expect(element.props).toMatchObject(detail);
    });

    it("answers not found for an invalid id or a missing reservation", async () => {
        await expect(
            AdminReservationPage({ params: Promise.resolve({ id: "x" }) }),
        ).rejects.toThrow("NEXT_NOT_FOUND");
        expect(getReservation).not.toHaveBeenCalled();

        getReservation.mockRejectedValue(
            new NotFoundError(
                ERROR_CODES.RESERVATION_NOT_FOUND,
                "Reserva não encontrada.",
            ),
        );
        await expect(
            AdminReservationPage({
                params: Promise.resolve({ id: RESERVATION_ID }),
            }),
        ).rejects.toThrow("NEXT_NOT_FOUND");
    });
});

describe("AdminPaymentsPage", () => {
    it("lists payments by status", async () => {
        listPayments.mockResolvedValue({ items: [], total: 0 });

        const element = await AdminPaymentsPage({
            searchParams: Promise.resolve({ status: "FAILED" }),
        });

        expect(paymentsMetadata.title).toBe("Pagamentos | Reserva de Hotéis");
        expect(listPayments).toHaveBeenCalledWith(ADMIN, {
            status: "FAILED",
            page: 1,
            pageSize: DEFAULT_PAGE_SIZE,
        });
        expect(
            findElementByType(element, AdminStatusFilterForm).props,
        ).toMatchObject({ action: "/admin/payments", status: "FAILED" });
        expect(findElementByType(element, AdminPaymentList).props).toEqual({
            items: [],
            status: "FAILED",
            page: 1,
            pageSize: DEFAULT_PAGE_SIZE,
            total: 0,
        });
    });
});

describe("AdminRefundsPage", () => {
    it("lists refunds by status and ignores an unknown one", async () => {
        listRefunds.mockResolvedValue({ items: [], total: 0 });

        const element = await AdminRefundsPage({
            searchParams: Promise.resolve({ status: "PAID", page: "3" }),
        });

        expect(refundsMetadata.title).toBe("Reembolsos | Reserva de Hotéis");
        expect(listRefunds).toHaveBeenCalledWith(ADMIN, {
            status: undefined,
            page: 3,
            pageSize: DEFAULT_PAGE_SIZE,
        });
        expect(
            findElementByType(element, AdminStatusFilterForm).props,
        ).toMatchObject({ action: "/admin/refunds" });
        expect(findElementByType(element, AdminRefundList).props).toMatchObject(
            { page: 3, total: 0 },
        );
    });
});
