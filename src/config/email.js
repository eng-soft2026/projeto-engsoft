const DEFAULT_SMTP_PORT = 587;

export function getEmailConfig(env = process.env) {
    return Object.freeze({
        host: env.SMTP_HOST ?? "",
        port: Number(env.SMTP_PORT) || DEFAULT_SMTP_PORT,
        isSecure: env.SMTP_SECURE === "true",
        user: env.SMTP_USER ?? "",
        password: env.SMTP_PASS ?? "",
        from: env.EMAIL_FROM ?? "",
    });
}

export function isEmailConfigured(config) {
    return Boolean(config.host && config.from);
}
