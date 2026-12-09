import { errorResponse, successResponse } from "./api-response.js";
import { errorReporter } from "./error-reporter.js";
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
} from "./errors.js";
import { logger, serializeError } from "./logger.js";
import { appMetrics } from "./metrics.js";
import { getRequestContext } from "./request-context.js";
import { generateRequestId } from "./request-id.js";
import { getCurrentRequestId } from "./request-store.js";

const HTTP_STATUS_BY_ERROR_CLASS = [
    [ValidationError, 400],
    [UnauthorizedError, 401],
    [ForbiddenError, 403],
    [NotFoundError, 404],
    [ConflictError, 409],
    [RateLimitError, 429],
    [ServiceUnavailableError, 503],
];
const DEFAULT_DOMAIN_ERROR_STATUS = 400;
const INTERNAL_ERROR_STATUS = 500;
const INTERNAL_ERROR_MESSAGE =
    "Ocorreu um erro inesperado. Tente novamente mais tarde.";
const AVAILABILITY_CONFLICT_CODES = new Set([
    ERROR_CODES.ROOM_NOT_AVAILABLE,
    ERROR_CODES.OVERBOOKING_LIMIT_REACHED,
]);

export function getHttpStatus(error) {
    const match = HTTP_STATUS_BY_ERROR_CLASS.find(([ErrorClass]) => {
        return error instanceof ErrorClass;
    });
    return match ? match[1] : DEFAULT_DOMAIN_ERROR_STATUS;
}

function resolveRequestId(request) {
    const requestId = request
        ? getRequestContext(request).requestId
        : getCurrentRequestId();
    return requestId || generateRequestId();
}

function logUnexpectedError(error, request) {
    const requestId = resolveRequestId(request);
    logger.error("Unexpected error in route handler", {
        requestId,
        error: serializeError(error),
    });
    errorReporter.capture(error, { requestId });
}

function buildErrorHeaders(error) {
    if (error instanceof RateLimitError) {
        return { "Retry-After": String(error.retryAfterSeconds) };
    }
    return undefined;
}

export function jsonSuccess(data, status = 200) {
    return Response.json(successResponse(data), { status });
}

export function jsonError(error, request) {
    if (error instanceof DomainError) {
        if (AVAILABILITY_CONFLICT_CODES.has(error.code)) {
            appMetrics.recordAvailabilityConflict(error.code);
        }
        return Response.json(errorResponse(error.code, error.message), {
            status: getHttpStatus(error),
            headers: buildErrorHeaders(error),
        });
    }

    logUnexpectedError(error, request);
    return Response.json(
        errorResponse(ERROR_CODES.INTERNAL_ERROR, INTERNAL_ERROR_MESSAGE),
        { status: INTERNAL_ERROR_STATUS },
    );
}
