import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
    ConflictError,
    ERROR_CODES,
    ForbiddenError,
    NotFoundError,
    RateLimitError,
    ServiceUnavailableError,
    UnauthorizedError,
    ValidationError,
} from "../../src/lib/errors.js";
import { logger } from "../../src/lib/logger.js";
import { jsonError } from "../../src/lib/route-response.js";
import { PUBLIC_USER_FIELDS } from "../../src/repositories/user-repository.js";
import { createAuthService } from "../../src/services/auth-service.js";
import { readSourceFiles } from "../helpers/source-files.js";

const INTERNAL_ERROR_BODY = Object.freeze({
    success: false,
    error: {
        code: ERROR_CODES.INTERNAL_ERROR,
        message: "Ocorreu um erro inesperado. Tente novamente mais tarde.",
    },
});
const LEAKED_VALUES = Object.freeze([
    "senha-do-banco",
    "hash-da-senha",
    "passwordHash",
    "stack",
    "ECONNREFUSED",
]);

function createPrismaLikeError() {
    const error = new Error(
        "Unique constraint failed on passwordHash = hash-da-senha",
    );
    error.name = "PrismaClientKnownRequestError";
    error.code = "P2002";
    error.meta = { target: ["passwordHash"] };
    return error;
}

function expectNoLeak(text) {
    for (const value of LEAKED_VALUES) {
        expect(text).not.toContain(value);
    }
}

describe("error envelopes never leak internals", () => {
    beforeEach(() => {
        vi.spyOn(logger, "error").mockImplementation(() => {});
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it.each([
        [
            "a driver error with a connection string",
            new Error(
                "connect ECONNREFUSED mysql://root:senha-do-banco@db:3306",
            ),
        ],
        ["a Prisma error echoing query arguments", createPrismaLikeError()],
        ["a programming error", new TypeError("user.passwordHash is null")],
        ["a thrown string", "hash-da-senha"],
    ])("answers a generic 500 for %s", async (_label, error) => {
        const response = jsonError(error);
        const text = await response.text();

        expect(response.status).toBe(500);
        expect(JSON.parse(text)).toEqual(INTERNAL_ERROR_BODY);
        expectNoLeak(text);
    });

    it.each([
        new ValidationError("Dados inválidos."),
        new UnauthorizedError("Faça login."),
        new ForbiddenError("Sem permissão."),
        new NotFoundError(ERROR_CODES.HOTEL_NOT_FOUND, "Hotel não encontrado."),
        new ConflictError(ERROR_CODES.MEDIA_IN_USE, "Mídia em uso."),
        new RateLimitError("Muitas tentativas.", 60),
        new ServiceUnavailableError("Indisponível."),
    ])("keeps only code and message for $name", async (error) => {
        error.details = { passwordHash: "hash-da-senha" };
        error.cause = new Error("senha-do-banco");
        const response = jsonError(error);
        const text = await response.text();

        expect(JSON.parse(text)).toEqual({
            success: false,
            error: { code: error.code, message: error.message },
        });
        expectNoLeak(text);
    });
});

describe("password hashes never leave the credential check", () => {
    it("keeps passwordHash out of the public user fields", () => {
        expect(PUBLIC_USER_FIELDS).not.toHaveProperty("passwordHash");
    });

    it("returns a session user without the hash", async () => {
        const service = createAuthService({
            userRepository: {
                findCredentialsByEmail: vi.fn().mockResolvedValue({
                    id: "user-1",
                    name: "Ana",
                    email: "ana@example.com",
                    cpf: "52998224725",
                    role: "CUSTOMER",
                    isActive: true,
                    passwordHash: "hash-da-senha",
                }),
            },
            passwordHasher: { verify: vi.fn().mockResolvedValue(true) },
        });

        const user = await service.verifyCredentials({
            email: "ana@example.com",
            password: "senha-certa1",
        });

        expect(user).toEqual({
            id: "user-1",
            name: "Ana",
            email: "ana@example.com",
            role: "CUSTOMER",
        });
    });

    it("selects passwordHash only in the credential query of the user repository", () => {
        const selecting = readSourceFiles(["src"])
            .filter(({ content }) => /passwordHash:\s*true/.test(content))
            .map(({ path }) => path);

        expect(selecting).toEqual(["src/repositories/user-repository.js"]);
    });

    it("never mentions passwordHash or stacks in route handlers", () => {
        const offending = readSourceFiles(["src/app"])
            .filter(({ content }) => /passwordHash|\.stack\b/.test(content))
            .map(({ path }) => path);

        expect(offending).toEqual([]);
    });
});
