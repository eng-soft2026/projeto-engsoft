import {
    isProductionEnvironment,
    logger as defaultLogger,
    redactLogData,
    serializeError,
} from "./logger.js";
import { readRequestLogContext } from "./request-store.js";

export const noopErrorReportProvider = {
    report() {},
};

function warnProviderFailure(logger, failure) {
    logger.warn("Error reporter provider failed", {
        error: serializeError(failure),
    });
}

export function createErrorReporter({
    provider = noopErrorReportProvider,
    logger = defaultLogger,
    readContext = readRequestLogContext,
    isProduction = isProductionEnvironment(),
} = {}) {
    return {
        capture(error, context = {}) {
            const report = {
                error: serializeError(error, { isProduction }),
                context: redactLogData(
                    { ...readContext(), ...context },
                    { isProduction },
                ),
            };
            try {
                const result = provider.report(report);
                Promise.resolve(result).catch((failure) => {
                    warnProviderFailure(logger, failure);
                });
            } catch (failure) {
                warnProviderFailure(logger, failure);
            }
        },
    };
}

export const errorReporter = createErrorReporter();
