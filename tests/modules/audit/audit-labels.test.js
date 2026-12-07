import { describe, expect, it } from "vitest";
import {
    AUDIT_ACTIONS,
    AUDIT_ENTITY_TYPES,
    AUDIT_RESULTS,
} from "../../../src/constants/audit.js";
import {
    AUDIT_ACTION_OPTIONS,
    AUDIT_ENTITY_OPTIONS,
    AUDIT_RESULT_OPTIONS,
    getAuditActionLabel,
    getAuditEntityLabel,
    getAuditResultLabel,
    getAuditResultTone,
} from "../../../src/modules/audit/audit-labels.js";

describe("audit labels", () => {
    it("offers one option per audit action, entity and result", () => {
        expect(AUDIT_ACTION_OPTIONS.map(({ value }) => value)).toEqual(
            Object.values(AUDIT_ACTIONS),
        );
        expect(AUDIT_ENTITY_OPTIONS.map(({ value }) => value)).toEqual(
            Object.values(AUDIT_ENTITY_TYPES),
        );
        expect(AUDIT_RESULT_OPTIONS.map(({ value }) => value).sort()).toEqual(
            Object.values(AUDIT_RESULTS).sort(),
        );
    });

    it("translates known values", () => {
        expect(getAuditActionLabel(AUDIT_ACTIONS.UNBLOCK)).toBe("Desbloqueio");
        expect(getAuditEntityLabel(AUDIT_ENTITY_TYPES.USER)).toBe("Usuário");
        expect(getAuditResultLabel(AUDIT_RESULTS.SUCCESS)).toBe("Sucesso");
    });

    it("falls back to the raw value when unknown", () => {
        expect(getAuditActionLabel("OTHER")).toBe("OTHER");
        expect(getAuditEntityLabel("ROOM")).toBe("ROOM");
        expect(getAuditResultLabel("UNKNOWN")).toBe("UNKNOWN");
    });

    it("uses the danger tone only for failures", () => {
        expect(getAuditResultTone(AUDIT_RESULTS.FAILURE)).toBe("danger");
        expect(getAuditResultTone(AUDIT_RESULTS.SUCCESS)).toBe("success");
    });
});
