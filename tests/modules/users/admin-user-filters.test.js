import { describe, expect, it } from "vitest";
import { USER_ROLES } from "../../../src/constants/user-roles.js";
import {
    ADMIN_USERS_PATH,
    buildAdminUsersHref,
    readAdminUsersQuery,
} from "../../../src/modules/users/admin-user-filters.js";

const DEFAULT_PAGE_SIZE = 20;

describe("readAdminUsersQuery", () => {
    it("returns no filters and the first page by default", () => {
        expect(readAdminUsersQuery()).toEqual({
            filters: {},
            page: 1,
            pageSize: DEFAULT_PAGE_SIZE,
        });
    });

    it("keeps a trimmed search and a valid role", () => {
        expect(
            readAdminUsersQuery({
                q: "  maria ",
                role: USER_ROLES.MANAGER,
                page: "3",
            }),
        ).toEqual({
            filters: { q: "maria", role: USER_ROLES.MANAGER },
            page: 3,
            pageSize: DEFAULT_PAGE_SIZE,
        });
    });

    it("drops an invalid role, a blank or too long search and an invalid page", () => {
        expect(
            readAdminUsersQuery({
                q: "x".repeat(101),
                role: "OWNER",
                page: "0",
            }),
        ).toEqual({ filters: {}, page: 1, pageSize: DEFAULT_PAGE_SIZE });
        expect(readAdminUsersQuery({ q: "   " }).filters).toEqual({});
    });

    it("ignores non-string values", () => {
        expect(
            readAdminUsersQuery({ q: ["a", "b"], role: undefined }).filters,
        ).toEqual({});
    });
});

describe("buildAdminUsersHref", () => {
    it("returns the bare path without filters on the first page", () => {
        expect(buildAdminUsersHref()).toBe(ADMIN_USERS_PATH);
    });

    it("keeps the filters and the page", () => {
        expect(
            buildAdminUsersHref(
                { q: "maria silva", role: USER_ROLES.CUSTOMER },
                2,
            ),
        ).toBe(`${ADMIN_USERS_PATH}?q=maria+silva&role=CUSTOMER&page=2`);
    });
});
