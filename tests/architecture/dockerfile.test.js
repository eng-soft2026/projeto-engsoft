import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import nextConfig from "../../next.config.js";

const dockerfile = readFileSync("Dockerfile", "utf8");
const dockerignoreEntries = readFileSync(".dockerignore", "utf8")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"));
const SECRET_NAME = /(SECRET|PASSWORD|TOKEN|API_KEY|DATABASE_URL|REDIS_URL)/i;

function readStage(name) {
    const stages = dockerfile.split(/^FROM /m);
    const stage = stages.find((chunk) =>
        new RegExp(`\\bAS ${name}\\b`).test(chunk.split("\n")[0]),
    );
    return stage ?? "";
}

describe("Docker image keeps secrets out and runs safely (QA-26)", () => {
    it("ignores every .env file in the build context", () => {
        expect(dockerignoreEntries).toContain(".env*");
        expect(
            dockerignoreEntries.some((line) => line.startsWith("!.env")),
        ).toBe(false);
    });

    it("keeps local build output out of the context", () => {
        expect(dockerignoreEntries).toEqual(
            expect.arrayContaining(["node_modules", ".next", ".git"]),
        );
    });

    it("declares no secret through ENV or ARG", () => {
        const declarations = dockerfile
            .split(/\r?\n/)
            .filter((line) => /^\s*(ENV|ARG)\s/.test(line));
        expect(declarations.filter((line) => SECRET_NAME.test(line))).toEqual(
            [],
        );
    });

    it("runs the app stage as a non-root user with a health check", () => {
        const runner = readStage("runner");
        expect(runner).toMatch(/^USER node$/m);
        expect(runner).toMatch(/^HEALTHCHECK /m);
        expect(runner).toContain("/api/health");
        expect(runner).toContain('CMD ["node", "server.js"]');
    });

    it("runs migrations from a separate non-root stage", () => {
        const migrate = readStage("migrate");
        expect(migrate).toMatch(/^USER node$/m);
        expect(migrate).toContain('"prisma", "migrate", "deploy"');
    });

    it("builds Next.js in standalone mode", () => {
        expect(nextConfig.output).toBe("standalone");
    });
});
