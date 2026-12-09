import { describe, expect, it } from "vitest";
import { getEmailConfig, isEmailConfigured } from "../../src/config/email.js";

describe("email config", () => {
    it("reads the SMTP settings from the environment", () => {
        expect(
            getEmailConfig({
                SMTP_HOST: "smtp.example.com",
                SMTP_PORT: "465",
                SMTP_SECURE: "true",
                SMTP_USER: "mailer",
                SMTP_PASS: "senha-falsa",
                EMAIL_FROM: "nao-responda@example.com",
            }),
        ).toEqual({
            host: "smtp.example.com",
            port: 465,
            isSecure: true,
            user: "mailer",
            password: "senha-falsa",
            from: "nao-responda@example.com",
        });
    });

    it("falls back to port 587 without implicit TLS", () => {
        expect(getEmailConfig({})).toEqual({
            host: "",
            port: 587,
            isSecure: false,
            user: "",
            password: "",
            from: "",
        });
    });

    it.each([
        [{ host: "smtp.example.com", from: "a@example.com" }, true],
        [{ host: "", from: "a@example.com" }, false],
        [{ host: "smtp.example.com", from: "" }, false],
    ])("needs a host and a sender: %j", (config, isConfigured) => {
        expect(isEmailConfigured(config)).toBe(isConfigured);
    });
});
