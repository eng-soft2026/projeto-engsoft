import nodemailer from "nodemailer";
import { getEmailConfig, isEmailConfigured } from "../../config/email.js";
import { PermanentJobError } from "../jobs/permanent-job-error.js";

const CONNECTION_TIMEOUT_MS = 10 * 1000;
const SOCKET_TIMEOUT_MS = 20 * 1000;
const PERMANENT_SMTP_CODE = 500;
const RECIPIENT_PATTERN = /recipient/i;

function buildTransportOptions({ host, port, isSecure, user, password }) {
    const hasCredentials = Boolean(user);
    return {
        host,
        port,
        secure: isSecure,
        requireTLS: hasCredentials && !isSecure,
        ...(hasCredentials && { auth: { user, pass: password } }),
        connectionTimeout: CONNECTION_TIMEOUT_MS,
        greetingTimeout: CONNECTION_TIMEOUT_MS,
        socketTimeout: SOCKET_TIMEOUT_MS,
        disableFileAccess: true,
        disableUrlAccess: true,
    };
}

export function isRecipientRejected(error) {
    if (error?.code !== "EENVELOPE") {
        return false;
    }
    if (error.command === "RCPT TO") {
        return error.responseCode >= PERMANENT_SMTP_CODE;
    }
    return error.command === "API" && RECIPIENT_PATTERN.test(error.message);
}

export function createSmtpTransport({
    getConfig = getEmailConfig,
    createTransport = nodemailer.createTransport,
} = {}) {
    let transporter = null;

    function getTransporter(config) {
        transporter ??= createTransport(buildTransportOptions(config));
        return transporter;
    }

    return Object.freeze({
        async send({ recipientName, recipient, subject, html, text }) {
            const config = getConfig();
            if (!isEmailConfigured(config)) {
                throw new Error("SMTP_HOST or EMAIL_FROM is not defined");
            }
            try {
                await getTransporter(config).sendMail({
                    from: config.from,
                    to: { name: recipientName, address: recipient },
                    subject,
                    html,
                    text,
                    headers: { "Auto-Submitted": "auto-generated" },
                });
            } catch (error) {
                if (isRecipientRejected(error)) {
                    throw new PermanentJobError(
                        `Recipient rejected: ${error.message}`,
                        { cause: error },
                    );
                }
                throw error;
            }
        },
    });
}

export const smtpTransport = createSmtpTransport();
