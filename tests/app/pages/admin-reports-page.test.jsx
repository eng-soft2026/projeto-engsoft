import { beforeEach, describe, expect, it, vi } from "vitest";
import AdminReviewReportsPage, {
    metadata,
} from "../../../src/app/(admin)/admin/reports/page.jsx";
import { REVIEW_REPORT_STATUSES } from "../../../src/constants/review.js";
import { USER_ROLES } from "../../../src/constants/user-roles.js";
import { AdminReviewReportFilterForm } from "../../../src/modules/reviews/components/admin-review-report-filter-form.jsx";
import { AdminReviewReportList } from "../../../src/modules/reviews/components/admin-review-report-list.jsx";

const { requirePageRole, listReports } = vi.hoisted(() => ({
    requirePageRole: vi.fn(),
    listReports: vi.fn(),
}));

vi.mock("../../../src/modules/auth/guards.js", () => ({ requirePageRole }));
vi.mock("../../../src/services/admin-review-report-service.js", () => ({
    adminReviewReportService: { listReports },
}));

const ADMIN = Object.freeze({ id: "admin-1", role: USER_ROLES.ADMIN });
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

function renderPage(query) {
    return AdminReviewReportsPage({ searchParams: Promise.resolve(query) });
}

describe("AdminReviewReportsPage", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        requirePageRole.mockResolvedValue(ADMIN);
        listReports.mockResolvedValue({ items: [], total: 0 });
    });

    it("requires an admin and lists the pending reports by default", async () => {
        await renderPage({});

        expect(metadata.title).toBe("Denúncias | Reserva de Hotéis");
        expect(requirePageRole).toHaveBeenCalledWith([USER_ROLES.ADMIN]);
        expect(listReports).toHaveBeenCalledWith(ADMIN, {
            status: REVIEW_REPORT_STATUSES.PENDING,
            page: 1,
            pageSize: DEFAULT_PAGE_SIZE,
        });
    });

    it("passes the status and page to the form and list", async () => {
        const items = [{ id: "report-1" }];
        listReports.mockResolvedValue({ items, total: 41 });

        const element = await renderPage({
            status: REVIEW_REPORT_STATUSES.REJECTED,
            page: "2",
        });

        expect(listReports).toHaveBeenCalledWith(ADMIN, {
            status: REVIEW_REPORT_STATUSES.REJECTED,
            page: 2,
            pageSize: DEFAULT_PAGE_SIZE,
        });
        expect(
            findElementByType(element, AdminReviewReportFilterForm).props,
        ).toEqual({ status: REVIEW_REPORT_STATUSES.REJECTED });
        expect(findElementByType(element, AdminReviewReportList).props).toEqual(
            {
                items,
                status: REVIEW_REPORT_STATUSES.REJECTED,
                page: 2,
                pageSize: DEFAULT_PAGE_SIZE,
                total: 41,
            },
        );
    });
});
