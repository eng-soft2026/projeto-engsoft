import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "../../src/app/api/search/route.js";
import { ERROR_CODES } from "../../src/lib/errors.js";
import { createSearchRepository } from "../../src/repositories/search-repository.js";
import { searchQuerySchema } from "../../src/schemas/search-schemas.js";
import { readSourceFiles } from "../helpers/source-files.js";

const { auth, search } = vi.hoisted(() => ({
    auth: vi.fn(),
    search: vi.fn(),
}));

vi.mock("../../src/modules/auth/auth.js", () => ({ auth }));
vi.mock("../../src/services/search-service.js", async (importOriginal) => ({
    ...(await importOriginal()),
    searchService: { search },
}));

const SQL_PAYLOAD = "'; DROP TABLE hotel; --";

function getSearch(query) {
    return GET(new Request(`http://localhost/api/search?${query}`));
}

describe("search filters resist injection", () => {
    beforeEach(() => {
        auth.mockReset().mockResolvedValue(null);
        search.mockReset().mockResolvedValue({ items: [], meta: {} });
    });

    it.each([
        ["sort", "sort=name%3B%20DROP%20TABLE%20hotel"],
        ["state", "state=SP'%20OR%20'1'%3D'1"],
        ["amenityIds", "amenityIds=1%20OR%201%3D1"],
        ["bedTypes", "bedTypes=DOUBLE)%3B--"],
        ["adults", "adults=1%20OR%201%3D1"],
        [
            "minPrice",
            "checkIn=2027-01-10&checkOut=2027-01-12&minPrice=1%3BDROP",
        ],
    ])("rejects an injected %s with 400", async (_label, query) => {
        const response = await getSearch(query);

        expect(response.status).toBe(400);
        expect((await response.json()).error.code).toBe(
            ERROR_CODES.VALIDATION_ERROR,
        );
        expect(search).not.toHaveBeenCalled();
    });

    it("passes free text as a plain value and drops operator keys", async () => {
        const response = await getSearch(
            `q=${encodeURIComponent(SQL_PAYLOAD)}&city%5Bcontains%5D=x&__proto__%5Badmin%5D=1`,
        );

        expect(response.status).toBe(200);
        const [query] = search.mock.calls[0];
        expect(query.q).toBe(SQL_PAYLOAD);
        expect(Object.keys(query)).not.toContain("city[contains]");
        expect(Object.keys(query)).not.toContain("__proto__[admin]");
        expect(query.city).toBeUndefined();
    });

    it("binds the text only as a Prisma contains value", async () => {
        const findMany = vi.fn().mockResolvedValue([]);
        const repository = createSearchRepository(() => ({
            hotelUnit: { findMany },
        }));
        const filters = searchQuerySchema.parse({
            q: SQL_PAYLOAD,
            city: SQL_PAYLOAD,
            neighborhood: SQL_PAYLOAD,
        });

        await repository.findCandidateUnits(filters, null);

        const [{ where }] = findMany.mock.calls[0];
        expect(where.AND).toEqual([
            {
                OR: [
                    { name: { contains: SQL_PAYLOAD } },
                    { hotel: { name: { contains: SQL_PAYLOAD } } },
                ],
            },
            { address: { city: { contains: SQL_PAYLOAD } } },
            { address: { neighborhood: { contains: SQL_PAYLOAD } } },
        ]);
    });

    it("never builds SQL from strings in the application code", () => {
        const unsafe = readSourceFiles(["src", "prisma"])
            .filter(({ content }) =>
                /\$(queryRawUnsafe|executeRawUnsafe)|\$(queryRaw|executeRaw)\s*\(/.test(
                    content,
                ),
            )
            .map(({ path }) => path);

        expect(unsafe).toEqual([]);
    });
});
