import { afterEach, describe, expect, it, vi } from "vitest";
import {
    EMAIL_SUBJECT_MAX_LENGTH,
    EMAIL_TEMPLATES,
} from "../../../src/constants/email.js";
import {
    emailTemplates,
    renderEmailTemplate,
    resolveEmailExpiresAt,
} from "../../../src/modules/notifications/templates/index.js";

const ID = "3f1c2a4e-8b7d-4c6a-9e21-5d0b7a1c9f33";
const APP_URL = "https://hotel.example.com";
const UNSAFE_TEXT = `<script>alert("x")</script> & 'y'`;
const ESCAPED_TEXT =
    "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;y&#39;";

const RESERVATION = Object.freeze({
    id: ID,
    code: "ABCD2345",
    hotelName: "Hotel Mar",
    checkIn: "2026-12-20",
    checkOut: "2026-12-22",
    totalPrice: "1234.5",
});

const PAYMENT = Object.freeze({
    reservationId: ID,
    reservationCode: "ABCD2345",
    amount: "980.00",
});

const CASES = [
    {
        template: "WELCOME",
        data: {},
        subject: "Boas-vindas à Reserva de Hotéis",
        path: "/login",
        texts: ["Sua conta foi criada"],
    },
    {
        template: "PASSWORD_RESET",
        data: {
            token: "token-de-recuperacao",
            expiresAt: "2026-12-09T17:15:00.000Z",
        },
        subject: "Recuperação de senha",
        path: "/reset-password?token=token-de-recuperacao",
        texts: ["Redefina sua senha", "09/12/2026, 14:15"],
    },
    {
        template: "RESERVATION_CREATED",
        data: {
            reservation: RESERVATION,
            holdExpiresAt: "2026-12-09T17:15:00.000Z",
        },
        subject: "Reserva ABCD2345 criada",
        path: `/reservations/${ID}`,
        texts: [
            "09/12/2026, 14:15",
            "Hotel Mar",
            "20/12/2026",
            "22/12/2026",
            "R$ 1.234,50",
        ],
    },
    {
        template: "RESERVATION_CONFIRMED",
        data: { reservation: RESERVATION },
        subject: "Reserva ABCD2345 confirmada",
        path: `/reservations/${ID}`,
        texts: ["Sua reserva está confirmada", "R$ 1.234,50"],
    },
    {
        template: "RESERVATION_CHANGED",
        data: { reservation: RESERVATION },
        subject: "Reserva ABCD2345 alterada",
        path: `/reservations/${ID}`,
        texts: ["Sua reserva foi alterada", "R$ 1.234,50"],
    },
    {
        template: "RESERVATION_CANCELLED",
        data: { reservation: RESERVATION, reason: "Mudança de planos" },
        subject: "Reserva ABCD2345 cancelada",
        path: `/reservations/${ID}`,
        texts: ["Sua reserva foi cancelada", "Mudança de planos"],
    },
    {
        template: "CHECKIN_REMINDER",
        data: {
            reservation: RESERVATION,
            checkInTime: "14:00",
            address: "Rua das Flores, 10",
        },
        subject: "Seu check-in está chegando: Hotel Mar",
        path: `/reservations/${ID}`,
        texts: ["a partir de 14:00", "Rua das Flores, 10"],
    },
    {
        template: "PAYMENT_CONFIRMED",
        data: PAYMENT,
        subject: "Pagamento da reserva ABCD2345 confirmado",
        path: `/reservations/${ID}`,
        texts: ["Pagamento confirmado", "R$ 980,00"],
    },
    {
        template: "PAYMENT_DECLINED",
        data: PAYMENT,
        subject: "Pagamento da reserva ABCD2345 recusado",
        path: `/reservations/${ID}`,
        texts: ["Pagamento recusado", "A recusa não aumenta o prazo"],
    },
    {
        template: "REFUND_UPDATED",
        data: { ...PAYMENT, status: "REQUESTED" },
        subject: "Reembolso solicitado: reserva ABCD2345",
        path: `/reservations/${ID}`,
        texts: ["Seu reembolso foi solicitado", "R$ 980,00"],
    },
    {
        template: "REFUND_UPDATED",
        data: { ...PAYMENT, status: "COMPLETED" },
        subject: "Reembolso concluído: reserva ABCD2345",
        path: `/reservations/${ID}`,
        texts: ["Seu reembolso foi concluído"],
    },
    {
        template: "REFUND_UPDATED",
        data: { ...PAYMENT, status: "FAILED" },
        subject: "Reembolso não concluído: reserva ABCD2345",
        path: `/reservations/${ID}`,
        texts: ["Não foi possível concluir seu reembolso"],
    },
    {
        template: "REVIEW_REPLIED",
        data: {
            reservationId: ID,
            hotelName: "Hotel Mar",
            reply: "Obrigado pela visita!",
        },
        subject: "Hotel Mar respondeu à sua avaliação",
        path: `/reservations/${ID}`,
        texts: ["Obrigado pela visita!"],
    },
    {
        template: "HOTEL_APPROVED",
        data: { hotelId: ID, hotelName: "Hotel Mar" },
        subject: "Hotel Mar foi aprovado",
        path: `/manager/hotels/${ID}`,
        texts: ["Seu hotel foi aprovado"],
    },
    {
        template: "HOTEL_BLOCKED",
        data: {
            hotelId: ID,
            hotelName: "Hotel Mar",
            reason: "Documentos vencidos",
        },
        subject: "Hotel Mar foi bloqueado",
        path: `/manager/hotels/${ID}`,
        texts: ["Seu hotel foi bloqueado", "Documentos vencidos"],
    },
    {
        template: "ADMIN_ALERT",
        data: {
            title: "Overbooking no limite",
            message: "A unidade atingiu o limite.",
            details: [{ label: "Unidade", value: "Centro" }],
            path: "/admin/hotels",
        },
        subject: "Alerta administrativo: Overbooking no limite",
        path: "/admin/hotels",
        texts: ["A unidade atingiu o limite.", "Centro"],
    },
    {
        template: "HOTEL_CHANGES_REQUESTED",
        data: {
            hotelId: ID,
            hotelName: "Hotel Mar",
            reason: "Fotos desatualizadas",
        },
        subject: "Hotel Mar precisa de correções",
        path: `/manager/hotels/${ID}`,
        texts: ["devolveu o hotel para rascunho", "Fotos desatualizadas"],
    },
    {
        template: "HOTEL_UNBLOCKED",
        data: {
            hotelId: ID,
            hotelName: "Hotel Mar",
            status: "PUBLISHED",
            reason: "Documentos regularizados",
        },
        subject: "Hotel Mar foi desbloqueado",
        path: `/manager/hotels/${ID}`,
        texts: ["voltou a aparecer nas buscas", "Publicado"],
    },
    {
        template: "HOTEL_UNBLOCKED",
        data: {
            hotelId: ID,
            hotelName: "Hotel Mar",
            status: "DRAFT",
            reason: "Ajustar cadastro",
        },
        subject: "Hotel Mar foi desbloqueado",
        path: `/manager/hotels/${ID}`,
        texts: ["devolveu para rascunho", "Rascunho", "Ajustar cadastro"],
    },
    {
        template: "MANAGER_ALERT",
        data: {
            title: "Nova reserva",
            message: "Nova reserva RSV-ABC123 no Hotel Mar.",
            details: [{ label: "Reserva", value: "RSV-ABC123" }],
            path: `/manager/reservations/${ID}`,
        },
        subject: "Nova reserva",
        path: `/manager/reservations/${ID}`,
        texts: ["Nova reserva RSV-ABC123 no Hotel Mar.", "RSV-ABC123"],
    },
];

function render(template, data, recipientName = "Ana Souza") {
    const parsed = emailTemplates[template].dataSchema.parse(data);
    return renderEmailTemplate(template, parsed, {
        recipientName,
        buildUrl: (path) => `${APP_URL}${path}`,
    });
}

describe("e-mail templates", () => {
    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it("has one template for each logical name, all covered here", () => {
        const names = Object.values(EMAIL_TEMPLATES).sort();

        expect(Object.keys(emailTemplates).sort()).toEqual(names);
        expect(
            [...new Set(CASES.map(({ template }) => template))].sort(),
        ).toEqual(names);
    });

    it.each(CASES)(
        "renders $template ($subject) in HTML and text",
        ({ template, data, subject, path, texts }) => {
            const email = render(template, data);

            expect(email.subject).toBe(subject);
            expect(email.html).toMatch(/^<!DOCTYPE html>/);
            expect(email.html).toContain(`href="${APP_URL}${path}"`);
            expect(email.text).toContain(`${APP_URL}${path}`);
            expect(email.text).not.toMatch(/<[a-z]/i);
            for (const content of [email.html, email.text]) {
                expect(content).toContain("Reserva de Hotéis");
                expect(content).toContain("Olá, Ana Souza!");
                expect(content).toContain("Este é um e-mail automático.");
                for (const text of texts) {
                    expect(content).toContain(text);
                }
            }
        },
    );

    it.each([
        [
            "RESERVATION_CANCELLED",
            {
                reservation: { ...RESERVATION, hotelName: UNSAFE_TEXT },
                reason: UNSAFE_TEXT,
            },
        ],
        ["REVIEW_REPLIED", { ...CASES[12].data, reply: UNSAFE_TEXT }],
        ["HOTEL_BLOCKED", { ...CASES[14].data, reason: UNSAFE_TEXT }],
        ["ADMIN_ALERT", { title: UNSAFE_TEXT, message: UNSAFE_TEXT }],
        [
            "HOTEL_UNBLOCKED",
            { ...CASES[17].data, hotelName: UNSAFE_TEXT, reason: UNSAFE_TEXT },
        ],
        ["WELCOME", {}],
    ])("escapes the data in the HTML of %s", (template, data) => {
        const email = render(template, data, UNSAFE_TEXT);

        expect(email.html).not.toContain("<script>");
        expect(email.html).toContain(ESCAPED_TEXT);
        expect(email.text).toContain(UNSAFE_TEXT);
    });

    it("encodes the reset token in the link", () => {
        const email = render("PASSWORD_RESET", {
            token: 'a&b="c',
            expiresAt: "2026-12-09T17:15:00.000Z",
        });

        expect(email.text).toContain("/reset-password?token=a%26b%3D%22c");
    });

    it("keeps the subject in one line and within the column limit", () => {
        const { subject } = render("ADMIN_ALERT", {
            title: `Linha 1\r\nBcc: x@example.com ${"a".repeat(300)}`,
            message: "Mensagem",
        });

        expect(subject).not.toMatch(/[\r\n]/);
        expect(subject).toHaveLength(EMAIL_SUBJECT_MAX_LENGTH);
    });

    it("omits the reason of a cancellation without one", () => {
        const { text } = render("RESERVATION_CANCELLED", {
            reservation: RESERVATION,
            reason: null,
        });

        expect(text).not.toContain("Motivo");
    });

    it("opens the admin home by default and refuses a path outside it", () => {
        const alert = { title: "Alerta", message: "Mensagem" };
        const { dataSchema } = emailTemplates.ADMIN_ALERT;

        expect(render("ADMIN_ALERT", alert).text).toContain(`${APP_URL}/admin`);
        for (const path of ["//example.com", "/administrator", "/login"]) {
            expect(dataSchema.safeParse({ ...alert, path }).success).toBe(
                false,
            );
        }
    });

    it("opens the manager home by default and refuses a path outside it", () => {
        const alert = { title: "Alerta", message: "Mensagem" };
        const { dataSchema } = emailTemplates.MANAGER_ALERT;

        expect(render("MANAGER_ALERT", alert).text).toContain(
            `${APP_URL}/manager`,
        );
        for (const path of ["//example.com", "/managers", "/admin"]) {
            expect(dataSchema.safeParse({ ...alert, path }).success).toBe(
                false,
            );
        }
    });

    it("builds the links from AUTH_URL by default", () => {
        vi.stubEnv("AUTH_URL", APP_URL);

        const { text } = renderEmailTemplate(
            "WELCOME",
            {},
            { recipientName: "Ana Souza" },
        );

        expect(text).toContain(`${APP_URL}/login`);
    });

    it("gives an expiration only to the e-mails that have a deadline", () => {
        const expiresAt = "2026-12-09T17:15:00.000Z";

        expect(resolveEmailExpiresAt("PASSWORD_RESET", { expiresAt })).toEqual(
            new Date(expiresAt),
        );
        expect(
            resolveEmailExpiresAt("RESERVATION_CREATED", {
                holdExpiresAt: expiresAt,
            }),
        ).toEqual(new Date(expiresAt));
        expect(resolveEmailExpiresAt("WELCOME", {})).toBeNull();
    });
});
