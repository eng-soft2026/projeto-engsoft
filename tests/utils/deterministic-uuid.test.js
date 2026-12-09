import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createDeterministicUuid } from "../../src/utils/deterministic-uuid.js";

const JOB_ID = "11111111-1111-4111-8111-111111111111";
const USER_ID = "3f1c2a4e-8b7d-4c6a-9e21-5d0b7a1c9f33";

describe("createDeterministicUuid", () => {
    it("returns a valid version 8 UUID", () => {
        const id = createDeterministicUuid(JOB_ID, USER_ID, "email");

        expect(z.uuid().safeParse(id).success).toBe(true);
        expect(id[14]).toBe("8");
        expect("89ab").toContain(id[19]);
    });

    it("returns the same id for the same parts", () => {
        expect(createDeterministicUuid(JOB_ID, USER_ID)).toBe(
            createDeterministicUuid(JOB_ID, USER_ID),
        );
    });

    it("returns different ids for different parts", () => {
        expect(createDeterministicUuid(JOB_ID, USER_ID, "email")).not.toBe(
            createDeterministicUuid(JOB_ID, USER_ID, "notification"),
        );
    });
});
