import { describe, expect, it } from "vitest";
import {
    ConflictError,
    DomainError,
    ERROR_CODES,
    ForbiddenError,
    NotFoundError,
    RateLimitError,
    ServiceUnavailableError,
    UnauthorizedError,
    ValidationError,
} from "../../src/lib/errors.js";

const SPEC_CODES = [
    "INVALID_CREDENTIALS",
    "UNAUTHORIZED",
    "FORBIDDEN",
    "USER_NOT_FOUND",
    "INVALID_USER_STATUS",
    "CANNOT_DEACTIVATE_SELF",
    "NOTIFICATION_NOT_FOUND",
    "HOTEL_NOT_FOUND",
    "INVALID_HOTEL_STATUS",
    "HOTEL_MANAGER_NOT_FOUND",
    "HOTEL_MANAGER_ALREADY_EXISTS",
    "UNIT_NOT_FOUND",
    "AMENITY_NOT_FOUND",
    "AMENITY_ALREADY_EXISTS",
    "POLICY_NOT_FOUND",
    "ROOM_TYPE_NOT_FOUND",
    "ROOM_NOT_FOUND",
    "ROOM_INACTIVE",
    "ROOM_NUMBER_ALREADY_EXISTS",
    "ROOM_TYPE_INACTIVE",
    "ROOM_NOT_AVAILABLE",
    "INVALID_BOOKING_PERIOD",
    "HOLD_EXPIRED",
    "HOLD_NOT_FOUND",
    "OVERBOOKING_LIMIT_REACHED",
    "RESERVATION_NOT_FOUND",
    "RESERVATION_ROOM_NOT_FOUND",
    "RESERVATION_CANNOT_BE_CANCELLED",
    "RESERVATION_CANNOT_BE_CHANGED",
    "INVALID_RESERVATION_STATUS",
    "PAYMENT_FAILED",
    "PAYMENT_IN_PROGRESS",
    "REFUND_FAILED",
    "INVALID_GUEST_DATA",
    "INVALID_CPF",
    "INVALID_CNPJ",
    "VALIDATION_ERROR",
    "USER_ALREADY_EXISTS",
    "INTERNAL_ERROR",
    "SERVICE_UNAVAILABLE",
    "RATE_LIMITED",
    "INVALID_RESET_TOKEN",
    "INVALID_MEDIA_TYPE",
    "MEDIA_TOO_LARGE",
    "VIDEO_TOO_LONG",
    "MEDIA_NOT_FOUND",
    "MEDIA_IN_USE",
    "HOTEL_IMAGE_NOT_FOUND",
    "HOTEL_IMAGE_LIMIT_REACHED",
    "UNIT_IMAGE_NOT_FOUND",
    "ROOM_TYPE_IMAGE_NOT_FOUND",
    "PRICE_PERIOD_NOT_FOUND",
    "PRICE_PERIOD_OVERLAP",
    "PRICE_PERIOD_PAST",
    "PROMOTION_NOT_FOUND",
    "PROMOTION_EXPIRED",
    "GEOCODING_NOT_FOUND",
    "BLOCK_NOT_FOUND",
    "BLOCK_OVERLAP",
    "BLOCK_CONFLICTS_WITH_RESERVATION",
    "BLOCK_PAST",
    "REVIEW_NOT_ALLOWED",
    "REVIEW_ALREADY_EXISTS",
    "REVIEW_NOT_FOUND",
    "REVIEW_MEDIA_LIMIT_REACHED",
    "REVIEW_REPLY_ALREADY_EXISTS",
    "REVIEW_REPORT_ALREADY_EXISTS",
    "REVIEW_REPORT_NOT_FOUND",
    "REVIEW_REPORT_ALREADY_RESOLVED",
    "FAVORITE_LIST_NOT_FOUND",
    "FAVORITE_LIST_ALREADY_EXISTS",
    "FAVORITE_ITEM_NOT_FOUND",
    "FAVORITE_ITEM_ALREADY_EXISTS",
    "JOB_NOT_FOUND",
    "JOB_NOT_DEAD_LETTERED",
    "JOB_NOT_REQUEUEABLE",
];

describe("ERROR_CODES", () => {
    it("contains exactly the codes from the API spec", () => {
        expect(Object.keys(ERROR_CODES).sort()).toEqual([...SPEC_CODES].sort());
    });

    it("maps every key to the same string", () => {
        for (const [key, value] of Object.entries(ERROR_CODES)) {
            expect(value).toBe(key);
        }
    });

    it("is frozen", () => {
        expect(Object.isFrozen(ERROR_CODES)).toBe(true);
    });
});

describe("DomainError", () => {
    it("exposes code and message and is an Error", () => {
        const error = new DomainError(
            ERROR_CODES.HOLD_EXPIRED,
            "Reserva expirada.",
        );

        expect(error).toBeInstanceOf(Error);
        expect(error.code).toBe("HOLD_EXPIRED");
        expect(error.message).toBe("Reserva expirada.");
        expect(error.name).toBe("DomainError");
    });
});

describe("NotFoundError", () => {
    it("is a DomainError that keeps the given code", () => {
        const error = new NotFoundError(
            ERROR_CODES.HOTEL_NOT_FOUND,
            "Hotel não encontrado.",
        );

        expect(error).toBeInstanceOf(DomainError);
        expect(error.code).toBe("HOTEL_NOT_FOUND");
        expect(error.name).toBe("NotFoundError");
    });
});

describe("UnauthorizedError", () => {
    it("defaults to the UNAUTHORIZED code", () => {
        const error = new UnauthorizedError("Faça login.");

        expect(error).toBeInstanceOf(DomainError);
        expect(error.code).toBe("UNAUTHORIZED");
        expect(error.message).toBe("Faça login.");
    });

    it("accepts INVALID_CREDENTIALS as code", () => {
        const error = new UnauthorizedError(
            "Credenciais inválidas.",
            ERROR_CODES.INVALID_CREDENTIALS,
        );

        expect(error.code).toBe("INVALID_CREDENTIALS");
    });
});

describe("ConflictError", () => {
    it("is a DomainError that keeps the given code", () => {
        const error = new ConflictError(
            ERROR_CODES.USER_ALREADY_EXISTS,
            "Conta já existe.",
        );

        expect(error).toBeInstanceOf(DomainError);
        expect(error.code).toBe("USER_ALREADY_EXISTS");
        expect(error.name).toBe("ConflictError");
    });
});

describe("ValidationError", () => {
    it("defaults to the VALIDATION_ERROR code", () => {
        const error = new ValidationError("Dados inválidos.");

        expect(error).toBeInstanceOf(DomainError);
        expect(error.code).toBe("VALIDATION_ERROR");
        expect(error.message).toBe("Dados inválidos.");
    });

    it("accepts a specific code such as INVALID_CPF", () => {
        const error = new ValidationError(
            "CPF inválido.",
            ERROR_CODES.INVALID_CPF,
        );

        expect(error.code).toBe("INVALID_CPF");
    });
});

describe("ForbiddenError", () => {
    it("uses the FORBIDDEN code", () => {
        const error = new ForbiddenError("Acesso negado.");

        expect(error).toBeInstanceOf(DomainError);
        expect(error.code).toBe("FORBIDDEN");
    });
});

describe("RateLimitError", () => {
    it("uses the RATE_LIMITED code and keeps the retry delay", () => {
        const error = new RateLimitError("Muitas tentativas.", 120);

        expect(error).toBeInstanceOf(DomainError);
        expect(error.name).toBe("RateLimitError");
        expect(error.code).toBe(ERROR_CODES.RATE_LIMITED);
        expect(error.message).toBe("Muitas tentativas.");
        expect(error.retryAfterSeconds).toBe(120);
    });
});

describe("ServiceUnavailableError", () => {
    it("uses the SERVICE_UNAVAILABLE code by default", () => {
        const error = new ServiceUnavailableError("Indisponível.");

        expect(error).toBeInstanceOf(DomainError);
        expect(error.name).toBe("ServiceUnavailableError");
        expect(error.code).toBe(ERROR_CODES.SERVICE_UNAVAILABLE);
        expect(error.message).toBe("Indisponível.");
    });
});
