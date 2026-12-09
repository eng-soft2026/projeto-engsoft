import { describe, expect, it, vi } from "vitest";
import { PermanentJobError } from "../../../src/modules/jobs/permanent-job-error.js";
import { createSmtpTransport } from "../../../src/modules/notifications/smtp-transport.js";

const CONFIG = Object.freeze({
    host: "smtp.example.com",
    port: 587,
    isSecure: false,
    user: "mailer",
    password: "senha-falsa",
    from: "nao-responda@example.com",
});

const MESSAGE = Object.freeze({
    recipientName: "Ana Souza",
    recipient: "ana@example.com",
    subject: "Assunto",
    html: "<p>Olá</p>",
    text: "Olá",
});

function buildContext(config = {}) {
    const sendMail = vi.fn(async () => ({}));
    const createTransport = vi.fn(() => ({ sendMail }));
    const transport = createSmtpTransport({
        getConfig: () => ({ ...CONFIG, ...config }),
        createTransport,
    });
    return { transport, sendMail, createTransport };
}

function buildSmtpError(details) {
    return Object.assign(new Error(details.message ?? "SMTP error"), details);
}

describe("createSmtpTransport", () => {
    it("sends the HTML and text versions to the recipient", async () => {
        const { transport, sendMail } = buildContext();

        await transport.send(MESSAGE);

        expect(sendMail).toHaveBeenCalledWith({
            from: "nao-responda@example.com",
            to: { name: "Ana Souza", address: "ana@example.com" },
            subject: "Assunto",
            html: "<p>Olá</p>",
            text: "Olá",
            headers: { "Auto-Submitted": "auto-generated" },
        });
    });

    it("reuses one transporter and never sends credentials without TLS", async () => {
        const { transport, createTransport } = buildContext();

        await transport.send(MESSAGE);
        await transport.send(MESSAGE);

        expect(createTransport).toHaveBeenCalledTimes(1);
        expect(createTransport).toHaveBeenCalledWith(
            expect.objectContaining({
                host: "smtp.example.com",
                port: 587,
                secure: false,
                requireTLS: true,
                auth: { user: "mailer", pass: "senha-falsa" },
            }),
        );
    });

    it("connects without credentials to a local server", async () => {
        const { transport, createTransport } = buildContext({ user: "" });

        await transport.send(MESSAGE);

        const [options] = createTransport.mock.calls[0];
        expect(options).not.toHaveProperty("auth");
        expect(options.requireTLS).toBe(false);
    });

    it.each([{ host: "" }, { from: "" }])(
        "rejects with a retryable error when the setting is missing: %j",
        async (config) => {
            const { transport, createTransport } = buildContext(config);

            const error = await transport.send(MESSAGE).catch((cause) => cause);

            expect(error.message).toBe(
                "SMTP_HOST or EMAIL_FROM is not defined",
            );
            expect(error).not.toBeInstanceOf(PermanentJobError);
            expect(createTransport).not.toHaveBeenCalled();
        },
    );

    it.each([
        [
            "the server refuses the recipient for good",
            { code: "EENVELOPE", command: "RCPT TO", responseCode: 550 },
            true,
        ],
        [
            "the address is invalid",
            {
                code: "EENVELOPE",
                command: "API",
                message: "Invalid recipient",
            },
            true,
        ],
        [
            "the server refuses the recipient for now",
            { code: "EENVELOPE", command: "RCPT TO", responseCode: 451 },
            false,
        ],
        [
            "the sender is refused",
            { code: "EENVELOPE", command: "MAIL FROM", responseCode: 550 },
            false,
        ],
        [
            "the sender is invalid",
            { code: "EENVELOPE", command: "API", message: "Invalid sender" },
            false,
        ],
        [
            "the login fails",
            { code: "EAUTH", command: "API", responseCode: 535 },
            false,
        ],
        ["the server is down", { code: "ECONNECTION" }, false],
    ])("when %s", async (_, details, isPermanent) => {
        const { transport, sendMail } = buildContext();
        const smtpError = buildSmtpError(details);
        sendMail.mockRejectedValueOnce(smtpError);

        const error = await transport.send(MESSAGE).catch((cause) => cause);

        expect(error instanceof PermanentJobError).toBe(isPermanent);
        expect(isPermanent ? error.cause : error).toBe(smtpError);
    });
});
