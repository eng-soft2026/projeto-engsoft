import { describe, expect, it } from "vitest";
import {
    SEARCH_FORM_DEFAULT_VALUES,
    createSearchFormSchema,
} from "../../../src/modules/search/search-form-schema.js";
import { createFakeClock } from "../../helpers/factories/fake-clock.js";

const clock = createFakeClock("2026-12-06T12:00:00.000Z");
const schema = createSearchFormSchema({ now: clock.now });

function parse(overrides) {
    return schema.safeParse({ ...SEARCH_FORM_DEFAULT_VALUES, ...overrides });
}

function readIssues(result) {
    return result.error.issues.map(({ path, message }) => ({
        path: path.join("."),
        message,
    }));
}

describe("createSearchFormSchema", () => {
    it("accepts a search without destination and dates", () => {
        const result = parse({});

        expect(result.success).toBe(true);
        expect(result.data).toEqual({
            destination: "",
            checkIn: "",
            checkOut: "",
            adults: 2,
            children: 0,
            rooms: 1,
        });
    });

    it("trims the destination and coerces the counts typed in the inputs", () => {
        const result = parse({
            destination: "  Gramado  ",
            checkIn: "2026-12-12",
            checkOut: "2026-12-15",
            adults: "3",
            children: "1",
            rooms: "2",
        });

        expect(result.data).toEqual({
            destination: "Gramado",
            checkIn: "2026-12-12",
            checkOut: "2026-12-15",
            adults: 3,
            children: 1,
            rooms: 2,
        });
    });

    it("refuses a check-out on or before the check-in", () => {
        expect(
            readIssues(
                parse({ checkIn: "2026-12-12", checkOut: "2026-12-12" }),
            ),
        ).toEqual([
            {
                path: "checkOut",
                message:
                    "A data de check-out deve ser posterior à de check-in.",
            },
        ]);
        expect(
            parse({ checkIn: "2026-12-12", checkOut: "2026-12-11" }).success,
        ).toBe(false);
    });

    it("accepts a check-in today and exactly one year ahead", () => {
        expect(
            parse({ checkIn: "2026-12-06", checkOut: "2026-12-07" }).success,
        ).toBe(true);
        expect(
            parse({ checkIn: "2027-12-06", checkOut: "2027-12-08" }).success,
        ).toBe(true);
    });

    it("refuses a check-in more than one year ahead", () => {
        expect(
            readIssues(
                parse({ checkIn: "2027-12-07", checkOut: "2027-12-08" }),
            ),
        ).toEqual([
            {
                path: "checkIn",
                message:
                    "A data de check-in deve ser de no máximo 1 ano a partir de hoje.",
            },
        ]);
    });

    it("refuses a check-in in the past", () => {
        expect(
            readIssues(
                parse({ checkIn: "2026-12-05", checkOut: "2026-12-08" }),
            ),
        ).toEqual([
            {
                path: "checkIn",
                message: "A data de check-in não pode estar no passado.",
            },
        ]);
    });

    it("uses the business time zone to find today", () => {
        const lateNightSchema = createSearchFormSchema({
            now: createFakeClock("2026-12-07T01:00:00.000Z").now,
        });

        const result = lateNightSchema.safeParse({
            ...SEARCH_FORM_DEFAULT_VALUES,
            checkIn: "2026-12-06",
            checkOut: "2026-12-07",
        });

        expect(result.success).toBe(true);
    });

    it("requires both dates together", () => {
        expect(readIssues(parse({ checkIn: "2026-12-12" }))).toEqual([
            {
                path: "checkOut",
                message: "Informe as datas de check-in e check-out juntas.",
            },
        ]);
        expect(readIssues(parse({ checkOut: "2026-12-12" }))).toEqual([
            {
                path: "checkIn",
                message: "Informe as datas de check-in e check-out juntas.",
            },
        ]);
    });

    it("refuses an invalid calendar date", () => {
        expect(
            readIssues(
                parse({ checkIn: "2026-02-30", checkOut: "2026-12-12" }),
            ),
        ).toContainEqual({
            path: "checkIn",
            message: "Data de check-in inválida.",
        });
    });

    it("refuses counts out of range and fewer guests than rooms", () => {
        expect(readIssues(parse({ adults: "0" }))).toContainEqual({
            path: "adults",
            message: "Informe no mínimo 1 adultos.",
        });
        expect(readIssues(parse({ rooms: "21" }))).toContainEqual({
            path: "rooms",
            message: "Informe no máximo 20 quartos.",
        });
        expect(readIssues(parse({ children: "1.5" }))).toContainEqual({
            path: "children",
            message: "Informe um número inteiro válido de crianças.",
        });
        expect(readIssues(parse({ adults: "1", rooms: "2" }))).toEqual([
            {
                path: "rooms",
                message: "Informe ao menos um hóspede por quarto.",
            },
        ]);
    });

    it("refuses a destination longer than the search limit", () => {
        expect(readIssues(parse({ destination: "a".repeat(151) }))).toEqual([
            {
                path: "destination",
                message: "O destino deve ter no máximo 150 caracteres.",
            },
        ]);
    });
});
