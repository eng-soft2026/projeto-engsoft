import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "../../../src/lib/api-client.js";
import { ERROR_CODES } from "../../../src/lib/errors.js";
import { PaymentPanel } from "../../../src/modules/payments/components/payment-panel.jsx";
import {
    PAYMENT_CONFIRMED_MESSAGE,
    PAYMENT_CONFIRMING_MESSAGE,
    PAYMENT_DECLINED_MESSAGE,
    PAYMENT_NOT_CONFIRMED_MESSAGE,
    STRIPE_UNAVAILABLE_MESSAGE,
} from "../../../src/modules/payments/payment-form.js";
import { renderWithUser } from "../../helpers/render.jsx";

vi.mock("@stripe/stripe-js", () => ({ loadStripe: vi.fn() }));

const RESERVATION_ID = "reservation-1";
const CLIENT_SECRET = "pi_fake_secret_fake";
const DECLINED_MESSAGE = "Seu cartão foi recusado.";

function buildReservation(overrides = {}) {
    return {
        id: RESERVATION_ID,
        status: "PENDING_PAYMENT",
        totals: { totalAmount: "1650.00" },
        maxInstallments: 12,
        ...overrides,
    };
}

function createFakeStripe(confirmResult = {}) {
    const paymentElement = { mount: vi.fn(), destroy: vi.fn() };
    const elements = { create: vi.fn(() => paymentElement) };
    return {
        paymentElement,
        elements,
        stripe: {
            elements: vi.fn(() => elements),
            confirmPayment: vi.fn().mockResolvedValue(confirmResult),
        },
    };
}

function createFetchApi(...reservationStates) {
    const states = [...reservationStates];
    return vi.fn(async (path) => {
        if (path === "/api/payments/create-intent") {
            return { id: "payment-1", clientSecret: CLIENT_SECRET };
        }
        const next = states.length > 1 ? states.shift() : states[0];
        if (next instanceof Error) {
            throw next;
        }
        return { id: RESERVATION_ID, status: next };
    });
}

function renderPanel({
    reservation = buildReservation(),
    fake = createFakeStripe(),
    fetchApi = createFetchApi("CONFIRMED"),
    loadStripe = vi.fn().mockResolvedValue(fake.stripe),
} = {}) {
    const view = renderWithUser(
        <PaymentPanel
            reservation={reservation}
            loadStripe={loadStripe}
            fetchApi={fetchApi}
            pollIntervalMs={1}
        />,
    );
    return { ...view, fake, fetchApi, loadStripe };
}

async function startPayment(user) {
    await user.click(
        screen.getByRole("button", { name: "Continuar para o pagamento" }),
    );
    return screen.findByRole("button", { name: "Pagar R$ 1.650,00" });
}

describe("PaymentPanel", () => {
    it("offers up to 12 installments on credit when the API allows", async () => {
        const { user } = renderPanel();

        const installments = screen.getByLabelText("Parcelas");
        expect(within(installments).getAllByRole("option")).toHaveLength(12);

        await user.selectOptions(
            screen.getByLabelText("Forma de pagamento"),
            "PIX",
        );

        expect(screen.queryByLabelText("Parcelas")).not.toBeInTheDocument();
    });

    it("hides the installments when the API informs a single one", () => {
        renderPanel({
            reservation: buildReservation({ maxInstallments: 1 }),
        });

        expect(screen.queryByLabelText("Parcelas")).not.toBeInTheDocument();
    });

    it("hides the installments when the API does not inform them", () => {
        renderPanel({
            reservation: buildReservation({ maxInstallments: undefined }),
        });

        expect(screen.queryByLabelText("Parcelas")).not.toBeInTheDocument();
    });

    it("creates the intent and mounts the Stripe element without card data", async () => {
        const { user, fake, fetchApi } = renderPanel();

        await user.selectOptions(screen.getByLabelText("Parcelas"), "3");
        await startPayment(user);

        expect(fetchApi).toHaveBeenCalledWith("/api/payments/create-intent", {
            method: "POST",
            body: {
                reservationId: RESERVATION_ID,
                method: "CREDIT_CARD",
                installments: 3,
            },
        });
        expect(fake.stripe.elements).toHaveBeenCalledWith({
            clientSecret: CLIENT_SECRET,
            locale: "pt-BR",
        });
        expect(fake.elements.create).toHaveBeenCalledWith("payment");
        expect(fake.paymentElement.mount).toHaveBeenCalledWith(
            screen.getByTestId("stripe-payment-element"),
        );
    });

    it("shows the final state only after the server confirms", async () => {
        const fetchApi = createFetchApi("PENDING_PAYMENT", "CONFIRMED");
        const { user, fake } = renderPanel({ fetchApi });

        await user.click(await startPayment(user));

        expect(fake.stripe.confirmPayment).toHaveBeenCalledWith({
            elements: fake.elements,
            redirect: "if_required",
            confirmParams: {
                return_url: expect.stringMatching(
                    /\/reservations\/reservation-1\/confirmation$/,
                ),
            },
        });
        expect(
            await screen.findByText(PAYMENT_CONFIRMED_MESSAGE),
        ).toBeInTheDocument();
        expect(fetchApi).toHaveBeenCalledWith(
            `/api/reservations/${RESERVATION_ID}`,
        );
        expect(
            screen.getByRole("link", { name: "Ver confirmação" }),
        ).toHaveAttribute(
            "href",
            `/reservations/${RESERVATION_ID}/confirmation`,
        );
    });

    it("keeps waiting while the server is unreachable", async () => {
        const fetchApi = createFetchApi(new Error("offline"), "CONFIRMED");
        const { user } = renderPanel({ fetchApi });

        await user.click(await startPayment(user));

        expect(
            await screen.findByText(PAYMENT_CONFIRMED_MESSAGE),
        ).toBeInTheDocument();
    });

    it("waits for the server while the payment is processed", async () => {
        const fetchApi = createFetchApi("PENDING_PAYMENT");
        const { user, unmount } = renderPanel({ fetchApi });

        await user.click(await startPayment(user));

        expect(
            await screen.findByText(PAYMENT_CONFIRMING_MESSAGE),
        ).toBeInTheDocument();
        unmount();
    });

    it("reports a reservation the server did not confirm", async () => {
        const { user } = renderPanel({
            fetchApi: createFetchApi("CANCELLED"),
        });

        await user.click(await startPayment(user));

        expect(
            await screen.findByText(PAYMENT_NOT_CONFIRMED_MESSAGE),
        ).toBeInTheDocument();
        expect(
            screen.getByRole("link", { name: "Ver reserva" }),
        ).toBeInTheDocument();
    });

    it("keeps the payment open when the card is declined", async () => {
        const fake = createFakeStripe({
            error: { type: "card_error", message: DECLINED_MESSAGE },
        });
        const { user, fetchApi } = renderPanel({ fake });

        const payButton = await startPayment(user);
        await user.click(payButton);

        expect(await screen.findByText(DECLINED_MESSAGE)).toBeInTheDocument();
        expect(
            screen.getByRole("button", { name: "Pagar R$ 1.650,00" }),
        ).toBeEnabled();
        expect(fetchApi).toHaveBeenCalledTimes(1);
    });

    it("uses a default message for a refusal without text", async () => {
        const fake = createFakeStripe({ error: { type: "card_error" } });
        const { user } = renderPanel({ fake });

        await user.click(await startPayment(user));

        expect(
            await screen.findByText(PAYMENT_DECLINED_MESSAGE),
        ).toBeInTheDocument();
    });

    it("reports Stripe failures while confirming", async () => {
        const fake = createFakeStripe();
        fake.stripe.confirmPayment.mockRejectedValue(new Error("offline"));
        const { user } = renderPanel({ fake });

        await user.click(await startPayment(user));

        expect(
            await screen.findByText(STRIPE_UNAVAILABLE_MESSAGE),
        ).toBeInTheDocument();
    });

    it.each([
        ["without a publishable key", vi.fn().mockResolvedValue(null)],
        ["when Stripe.js fails", vi.fn().mockRejectedValue(new Error("x"))],
    ])("does not create the intent %s", async (_, loadStripe) => {
        const { user, fetchApi } = renderPanel({ loadStripe });

        await user.click(
            screen.getByRole("button", { name: "Continuar para o pagamento" }),
        );

        expect(
            await screen.findByText(STRIPE_UNAVAILABLE_MESSAGE),
        ).toBeInTheDocument();
        expect(fetchApi).not.toHaveBeenCalled();
    });

    it("shows the server refusal of the intent", async () => {
        const message =
            "Não há tempo suficiente para pagar com PIX antes de a reserva expirar. Escolha outra forma.";
        const fetchApi = vi.fn().mockRejectedValue(
            new ApiError({
                code: ERROR_CODES.PAYMENT_FAILED,
                message,
                status: 409,
            }),
        );
        const { user } = renderPanel({ fetchApi });

        await user.selectOptions(
            screen.getByLabelText("Forma de pagamento"),
            "PIX",
        );
        await user.click(
            screen.getByRole("button", { name: "Continuar para o pagamento" }),
        );

        expect(await screen.findByText(message)).toBeInTheDocument();
        expect(fetchApi).toHaveBeenCalledWith("/api/payments/create-intent", {
            method: "POST",
            body: {
                reservationId: RESERVATION_ID,
                method: "PIX",
                installments: 1,
            },
        });
    });

    it("goes back to the payment options", async () => {
        const { user, fake } = renderPanel();

        await startPayment(user);
        await user.click(
            screen.getByRole("button", { name: "Trocar forma de pagamento" }),
        );

        expect(
            screen.getByRole("button", { name: "Continuar para o pagamento" }),
        ).toBeInTheDocument();
        await waitFor(() =>
            expect(fake.paymentElement.destroy).toHaveBeenCalled(),
        );
    });

    it("stops polling when it leaves the page", async () => {
        let resolveReservation;
        let rejectReservation;
        const fetchApi = vi
            .fn()
            .mockResolvedValueOnce({ clientSecret: CLIENT_SECRET })
            .mockReturnValueOnce(
                new Promise((resolve) => {
                    resolveReservation = resolve;
                }),
            );
        const { user, unmount } = renderPanel({ fetchApi });

        await user.click(await startPayment(user));
        await waitFor(() => expect(fetchApi).toHaveBeenCalledTimes(2));
        unmount();
        resolveReservation({ status: "CONFIRMED" });

        const failing = vi
            .fn()
            .mockResolvedValueOnce({ clientSecret: CLIENT_SECRET })
            .mockReturnValueOnce(
                new Promise((_, reject) => {
                    rejectReservation = reject;
                }),
            );
        const second = renderPanel({ fetchApi: failing });
        await second.user.click(await startPayment(second.user));
        await waitFor(() => expect(failing).toHaveBeenCalledTimes(2));
        second.unmount();
        rejectReservation(new Error("offline"));

        await Promise.resolve();
        expect(fetchApi).toHaveBeenCalledTimes(2);
        expect(failing).toHaveBeenCalledTimes(2);
    });
});
