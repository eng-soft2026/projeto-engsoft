import { beforeEach, describe, expect, it, vi } from "vitest";
import AdminJobsPage, {
    metadata,
} from "../../../src/app/(admin)/admin/jobs/page.jsx";
import { USER_ROLES } from "../../../src/constants/user-roles.js";
import { ForbiddenError } from "../../../src/lib/errors.js";
import { JOB_TYPES } from "../../../src/modules/jobs/job-queues.js";
import { AdminJobFilterForm } from "../../../src/modules/jobs/components/admin-job-filter-form.jsx";
import { AdminJobList } from "../../../src/modules/jobs/components/admin-job-list.jsx";

const { requirePageRole, listJobs } = vi.hoisted(() => ({
    requirePageRole: vi.fn(),
    listJobs: vi.fn(),
}));

vi.mock("../../../src/modules/auth/guards.js", () => ({ requirePageRole }));
vi.mock("../../../src/services/admin-job-service.js", () => ({
    adminJobService: { listJobs },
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
    return AdminJobsPage({ searchParams: Promise.resolve(query) });
}

describe("AdminJobsPage", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        requirePageRole.mockResolvedValue(ADMIN);
        listJobs.mockResolvedValue({ items: [], total: 0 });
    });

    it("requires an admin and lists the first page without filters", async () => {
        await renderPage({});

        expect(metadata.title).toBe("Jobs com erro | Reserva de Hotéis");
        expect(requirePageRole).toHaveBeenCalledWith([USER_ROLES.ADMIN]);
        expect(listJobs).toHaveBeenCalledWith(ADMIN, {
            page: 1,
            pageSize: DEFAULT_PAGE_SIZE,
        });
    });

    it("does not list jobs for a non-admin", async () => {
        requirePageRole.mockRejectedValue(new ForbiddenError());

        await expect(renderPage({})).rejects.toThrow(ForbiddenError);
        expect(listJobs).not.toHaveBeenCalled();
    });

    it("passes the valid filters and page to the form and list", async () => {
        const items = [{ id: "job-1" }];
        listJobs.mockResolvedValue({ items, total: 41 });
        const filters = { status: "retrying", type: JOB_TYPES.EMAIL_SEND };

        const element = await renderPage({ ...filters, page: "2" });

        expect(listJobs).toHaveBeenCalledWith(ADMIN, {
            ...filters,
            page: 2,
            pageSize: DEFAULT_PAGE_SIZE,
        });
        expect(findElementByType(element, AdminJobFilterForm).props).toEqual({
            filters,
        });
        expect(findElementByType(element, AdminJobList).props).toEqual({
            items,
            filters,
            page: 2,
            pageSize: DEFAULT_PAGE_SIZE,
            total: 41,
        });
    });

    it("drops invalid filters", async () => {
        await renderPage({ status: "lost", type: "unknown.queue" });

        expect(listJobs).toHaveBeenCalledWith(ADMIN, {
            page: 1,
            pageSize: DEFAULT_PAGE_SIZE,
        });
    });
});
