import { describe, expect, it, vi } from "vitest";
import {
    createErrorReporter,
    errorReporter,
    noopErrorReportProvider,
} from "../../src/lib/error-reporter.js";
import { ValidationError } from "../../src/lib/errors.js";

function createFakeLogger() {
    return { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() };
}

function createProvider(report = vi.fn()) {
    return { report };
}

describe("errorReporter", () => {
    it("is disabled by default with the no-op provider", () => {
        const report = vi.spyOn(noopErrorReportProvider, "report");

        expect(() => errorReporter.capture(new Error("boom"))).not.toThrow();
        expect(report).toHaveBeenCalledTimes(1);
        expect(report.mock.results[0].value).toBeUndefined();
        report.mockRestore();
    });
});

describe("createErrorReporter", () => {
    it("sends the serialized error and the request context to the provider", () => {
        const provider = createProvider();
        const reporter = createErrorReporter({
            provider,
            logger: createFakeLogger(),
            readContext: () => ({ requestId: "req-1", route: "/api/x" }),
            isProduction: true,
        });
        const error = Object.assign(new Error("detalhe interno"), {
            code: "P2002",
        });

        reporter.capture(error, { userId: "user-1" });

        expect(provider.report).toHaveBeenCalledWith({
            error: { name: "Error", code: "P2002" },
            context: { requestId: "req-1", route: "/api/x", userId: "user-1" },
        });
    });

    it("redacts sensitive data from the context", () => {
        const provider = createProvider();
        const reporter = createErrorReporter({
            provider,
            logger: createFakeLogger(),
            readContext: () => ({}),
            isProduction: true,
        });

        reporter.capture(new Error("boom"), {
            password: "senha-de-teste",
            resetToken: "token-de-teste",
            authorization: "valor-de-teste",
            guest: { cpf: "12345678909" },
        });

        const [{ context }] = provider.report.mock.calls[0];
        const serialized = JSON.stringify(context);
        expect(serialized).not.toContain("senha-de-teste");
        expect(serialized).not.toContain("token-de-teste");
        expect(serialized).not.toContain("valor-de-teste");
        expect(serialized).not.toContain("12345678909");
    });

    it("keeps the message of a domain error only", () => {
        const provider = createProvider();
        const reporter = createErrorReporter({
            provider,
            logger: createFakeLogger(),
            readContext: () => ({}),
            isProduction: true,
        });

        reporter.capture(new ValidationError("Inválido."));

        const [{ error }] = provider.report.mock.calls[0];
        expect(error.message).toBe("Inválido.");
    });

    it("logs a warning when the provider throws", () => {
        const logger = createFakeLogger();
        const reporter = createErrorReporter({
            provider: createProvider(() => {
                throw new Error("provider down");
            }),
            logger,
            readContext: () => ({}),
        });

        expect(() => reporter.capture(new Error("boom"))).not.toThrow();
        expect(logger.warn).toHaveBeenCalledWith(
            "Error reporter provider failed",
            expect.objectContaining({ error: expect.any(Object) }),
        );
    });

    it("logs a warning when the provider rejects", async () => {
        const logger = createFakeLogger();
        const reporter = createErrorReporter({
            provider: createProvider(() =>
                Promise.reject(new Error("provider down")),
            ),
            logger,
            readContext: () => ({}),
        });

        reporter.capture(new Error("boom"));
        await vi.waitFor(() => {
            expect(logger.warn).toHaveBeenCalledTimes(1);
        });
    });
});
