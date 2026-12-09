import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import {
    createJobHandlerRegistry,
    maskSensitiveFields,
} from "../../src/workers/job-handler-registry.js";

function buildHandler(overrides = {}) {
    return {
        type: "email.send",
        payloadSchema: z.object({}),
        handle: vi.fn(),
        ...overrides,
    };
}

describe("createJobHandlerRegistry", () => {
    it("finds the handlers by job type", () => {
        const handler = buildHandler();

        const registry = createJobHandlerRegistry([handler]);

        expect(registry.types).toEqual(["email.send"]);
        expect(registry.get("email.send")).toBe(handler);
        expect(registry.get("media.cleanup")).toBeUndefined();
    });

    it.each([
        ["an unknown type", { type: "unknown.job" }, "Unknown job type"],
        [
            "no payload schema",
            { payloadSchema: undefined },
            "needs a payloadSchema",
        ],
        ["no handle", { handle: undefined }, "needs a handle function"],
    ])("refuses a handler with %s", (_label, overrides, message) => {
        expect(() =>
            createJobHandlerRegistry([buildHandler(overrides)]),
        ).toThrow(message);
    });

    it("refuses two handlers for the same type", () => {
        expect(() =>
            createJobHandlerRegistry([buildHandler(), buildHandler()]),
        ).toThrow("Duplicate job handler: email.send");
    });
});

describe("maskSensitiveFields", () => {
    it("masks top-level and nested fields without changing the payload", () => {
        const payload = { code: "abc", data: { link: "xyz", name: "Ana" } };

        const masked = maskSensitiveFields(payload, ["code", "data.link"]);

        expect(masked).toEqual({
            code: "[REDACTED]",
            data: { link: "[REDACTED]", name: "Ana" },
        });
        expect(payload).toEqual({
            code: "abc",
            data: { link: "xyz", name: "Ana" },
        });
    });

    it("ignores fields the payload does not have", () => {
        const payload = { data: null, text: "abc" };

        expect(
            maskSensitiveFields(payload, [
                "missing",
                "data.link",
                "text.link",
                "a.b.c",
            ]),
        ).toEqual(payload);
        expect(maskSensitiveFields(payload)).toEqual(payload);
    });
});
