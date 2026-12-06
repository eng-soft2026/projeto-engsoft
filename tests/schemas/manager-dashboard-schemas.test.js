import { describe, expect, it } from "vitest";
import { managerDashboardQuerySchema } from "../../src/schemas/manager-dashboard-schemas.js";

const ID = "3f1c2a4e-8b7d-4c6a-9e21-5d0b7a1c9f33";

describe("managerDashboardQuerySchema", () => {
    it("accepts no filters", () => {
        expect(managerDashboardQuerySchema.safeParse({}).success).toBe(true);
    });

    it("accepts every filter together", () => {
        const result = managerDashboardQuerySchema.safeParse({
            hotelId: ID,
            unitId: ID,
            roomTypeId: ID,
            from: "2027-01-01",
            to: "2028-01-02",
        });

        expect(result.success).toBe(true);
    });

    it.each([
        [{ hotelId: "x" }, "Identificador de hotel inválido."],
        [{ unitId: "x" }, "Identificador de unidade inválido."],
        [{ roomTypeId: "x" }, "Identificador de tipo de acomodação inválido."],
        [
            { from: "2027-01-01" },
            "Informe as datas inicial e final do período.",
        ],
        [
            { from: "2027-02-30", to: "2027-03-01" },
            "Data inicial do período inválida. Use o formato AAAA-MM-DD.",
        ],
        [
            { from: "2027-03-01", to: "2027-03-01" },
            "A data final deve ser posterior à data inicial.",
        ],
        [
            { from: "2027-01-01", to: "2028-01-03" },
            "O período deve ter no máximo 366 dias.",
        ],
    ])("rejects %o", (query, message) => {
        const result = managerDashboardQuerySchema.safeParse(query);

        expect(result.success).toBe(false);
        expect(result.error.issues.map((issue) => issue.message)).toContain(
            message,
        );
    });
});
