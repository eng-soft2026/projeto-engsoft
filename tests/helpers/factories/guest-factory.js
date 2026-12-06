import { randomUUID } from "node:crypto";
import { generateCpf } from "./user-factory.js";

export function buildGuest(overrides = {}) {
    const tag = randomUUID().slice(0, 8);
    return {
        roomId: randomUUID(),
        fullName: `Test Guest ${tag}`,
        cpf: generateCpf(),
        birthDate: "1990-05-20",
        ...overrides,
    };
}
