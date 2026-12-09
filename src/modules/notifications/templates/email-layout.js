import { EMAIL_SUBJECT_MAX_LENGTH } from "../../../constants/email.js";

export const PLATFORM_NAME = "Reserva de Hotéis";

const FOOTER_TEXT =
    "Este é um e-mail automático. Por favor, não responda a esta mensagem.";

const HTML_ENTITIES = Object.freeze({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
});

const FONT = "font-family:Arial,Helvetica,sans-serif;";

const STYLES = Object.freeze({
    body: "margin:0;padding:0;background-color:#f8fafc;",
    outer: "background-color:#f8fafc;padding:24px 12px;",
    container:
        "width:100%;max-width:600px;background-color:#ffffff;border:1px solid #cbd5e1;border-radius:12px;",
    header: `${FONT}padding:20px 24px;background-color:#1d4ed8;color:#ffffff;font-size:18px;font-weight:bold;border-radius:12px 12px 0 0;`,
    content: `${FONT}padding:24px;color:#0f172a;font-size:16px;line-height:24px;`,
    title: "margin:0 0 16px;font-size:22px;line-height:28px;",
    paragraph: "margin:0 0 16px;",
    card: "width:100%;margin:0 0 24px;background-color:#f1f5f9;border-radius:8px;",
    label: `${FONT}padding:8px 12px;color:#475569;font-size:14px;vertical-align:top;`,
    value: `${FONT}padding:8px 12px;color:#0f172a;font-size:14px;font-weight:bold;`,
    button: "display:inline-block;padding:12px 24px;background-color:#1d4ed8;color:#ffffff;font-weight:bold;text-decoration:none;border-radius:8px;",
    note: "margin:0 0 12px;color:#475569;font-size:14px;line-height:20px;",
    footer: `${FONT}padding:16px 24px;border-top:1px solid #cbd5e1;color:#475569;font-size:12px;line-height:18px;`,
});

export function escapeHtml(value) {
    return String(value).replace(
        /[&<>"']/g,
        (character) => HTML_ENTITIES[character],
    );
}

function normalizeSubject(subject) {
    return subject
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, EMAIL_SUBJECT_MAX_LENGTH);
}

function renderHtmlParagraphs(paragraphs, style) {
    return paragraphs
        .map((text) => `<p style="${style}">${escapeHtml(text)}</p>`)
        .join("");
}

function renderHtmlDetails(details) {
    if (details.length === 0) {
        return "";
    }
    const rows = details
        .map(
            ({ label, value }) =>
                `<tr><td style="${STYLES.label}">${escapeHtml(label)}</td><td style="${STYLES.value}">${escapeHtml(value)}</td></tr>`,
        )
        .join("");
    return `<table role="presentation" cellpadding="0" cellspacing="0" style="${STYLES.card}">${rows}</table>`;
}

function renderHtmlAction({ label, url }) {
    return `<p style="margin:0 0 24px;"><a href="${escapeHtml(url)}" style="${STYLES.button}">${escapeHtml(label)}</a></p>`;
}

function renderHtml({
    subject,
    title,
    greeting,
    body,
    details,
    action,
    notes,
}) {
    return [
        "<!DOCTYPE html>",
        '<html lang="pt-BR">',
        `<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(subject)}</title></head>`,
        `<body style="${STYLES.body}">`,
        `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="${STYLES.outer}"><tr><td align="center">`,
        `<table role="presentation" cellpadding="0" cellspacing="0" style="${STYLES.container}">`,
        `<tr><td style="${STYLES.header}">${escapeHtml(PLATFORM_NAME)}</td></tr>`,
        `<tr><td style="${STYLES.content}">`,
        `<h1 style="${STYLES.title}">${escapeHtml(title)}</h1>`,
        renderHtmlParagraphs([greeting, ...body], STYLES.paragraph),
        renderHtmlDetails(details),
        renderHtmlAction(action),
        renderHtmlParagraphs(notes, STYLES.note),
        "</td></tr>",
        `<tr><td style="${STYLES.footer}">${escapeHtml(FOOTER_TEXT)}</td></tr>`,
        "</table></td></tr></table></body></html>",
    ].join("\n");
}

function renderText({ title, greeting, body, details, action, notes }) {
    const sections = [
        PLATFORM_NAME,
        title,
        greeting,
        ...body,
        details.map(({ label, value }) => `${label}: ${value}`).join("\n"),
        `${action.label}: ${action.url}`,
        ...notes,
        `--\n${FOOTER_TEXT}`,
    ];
    return `${sections.filter(Boolean).join("\n\n")}\n`;
}

export function renderEmail({
    subject,
    title,
    recipientName,
    body,
    details = [],
    action,
    notes = [],
}) {
    const content = {
        subject: normalizeSubject(subject),
        title,
        greeting: `Olá, ${recipientName}!`,
        body,
        details,
        action,
        notes,
    };
    return Object.freeze({
        subject: content.subject,
        html: renderHtml(content),
        text: renderText(content),
    });
}
