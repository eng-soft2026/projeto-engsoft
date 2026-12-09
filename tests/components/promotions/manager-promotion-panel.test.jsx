import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { ApiError, apiFetch } from "../../../src/lib/api-client.js";
import { ManagerPromotionPanel } from "../../../src/modules/promotions/components/manager-promotion-panel.jsx";
import { renderWithUser } from "../../helpers/render.jsx";

const { router } = vi.hoisted(() => ({
    router: { replace: vi.fn(), push: vi.fn(), refresh: vi.fn() },
}));

vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("../../../src/lib/api-client.js", async (importOriginal) => ({
    ...(await importOriginal()),
    apiFetch: vi.fn(),
}));

const TODAY = "2027-01-10";
const HOTEL_ID = "11111111-1111-4111-8111-111111111111";
const UNIT_ID = "22222222-2222-4222-8222-222222222222";
const ROOM_ID = "33333333-3333-4333-8333-333333333333";

const TARGET_GROUPS = Object.freeze([
    { type: "HOTEL", options: [{ id: HOTEL_ID, label: "Pousada Serra" }] },
    { type: "UNIT", options: [{ id: UNIT_ID, label: "Unidade Centro" }] },
    { type: "ROOM_TYPE", options: [] },
    {
        type: "ROOM",
        options: [{ id: ROOM_ID, label: "Quarto 101 · Unidade Centro" }],
    },
]);

function buildPromotion(overrides = {}) {
    return {
        id: "promotion-1",
        hotelId: HOTEL_ID,
        name: "Verão",
        discountType: "PERCENTAGE",
        discountValue: "15.00",
        validFrom: "2027-01-01",
        validUntil: "2027-02-28",
        stayFrom: "2027-01-15",
        stayUntil: "2027-03-15",
        minimumNights: 2,
        minimumSubtotalAmount: "300.00",
        usageLimit: 10,
        usageCount: 3,
        isActive: true,
        status: "ACTIVE",
        targets: [{ type: "UNIT", id: UNIT_ID, name: "Unidade Centro" }],
        ...overrides,
    };
}

function renderPanel({
    promotions = [buildPromotion()],
    canManage = true,
} = {}) {
    return renderWithUser(
        <ManagerPromotionPanel
            promotions={promotions}
            today={TODAY}
            targetGroups={TARGET_GROUPS}
            canManage={canManage}
        />,
    );
}

async function fillNewPromotion(user, { discountValue }) {
    await user.type(screen.getByLabelText(/^Nome/), "Fim de semana");
    await user.type(screen.getByLabelText(/^Valor do desconto/), discountValue);
    await user.type(screen.getByLabelText(/^Início da validade/), TODAY);
    await user.type(screen.getByLabelText(/^Fim da validade/), "2027-03-31");
    await user.type(
        screen.getByLabelText(/^Início da hospedagem/),
        "2027-02-01",
    );
    await user.type(screen.getByLabelText(/^Fim da hospedagem/), "2027-04-30");
}

describe("ManagerPromotionPanel", () => {
    afterEach(() => {
        vi.clearAllMocks();
    });

    it("lists the promotions with discount, periods, usage and targets", () => {
        renderPanel();

        const card = screen.getByRole("article");
        expect(within(card).getByText("Verão")).toBeInTheDocument();
        expect(within(card).getByText("15% por diária")).toBeInTheDocument();
        expect(within(card).getByText("Ativa")).toBeInTheDocument();
        expect(
            within(card).getByText("01/01/2027 a 28/02/2027"),
        ).toBeInTheDocument();
        expect(
            within(card).getByText("15/01/2027 a 15/03/2027"),
        ).toBeInTheDocument();
        expect(within(card).getByText("R$ 300,00")).toBeInTheDocument();
        expect(within(card).getByText("3 de 10 usos")).toBeInTheDocument();
        expect(within(card).getByText("Unidade Centro")).toBeInTheDocument();
    });

    it("shows an empty state without promotions", () => {
        renderPanel({ promotions: [] });

        expect(
            screen.getByText("Nenhuma promoção cadastrada"),
        ).toBeInTheDocument();
    });

    it("creates a promotion with the selected targets", async () => {
        apiFetch.mockResolvedValue(buildPromotion({ id: "promotion-2" }));
        const { user } = renderPanel();

        await user.click(screen.getByRole("button", { name: "Nova promoção" }));
        await fillNewPromotion(user, { discountValue: "20" });
        await user.click(
            screen.getByRole("checkbox", {
                name: "Quarto 101 · Unidade Centro",
            }),
        );
        await user.click(
            screen.getByRole("button", { name: "Criar promoção" }),
        );

        await waitFor(() =>
            expect(apiFetch).toHaveBeenCalledWith("/api/manager/promotions", {
                method: "POST",
                body: {
                    name: "Fim de semana",
                    discountType: "PERCENTAGE",
                    discountValue: "20.00",
                    validFrom: TODAY,
                    validUntil: "2027-03-31",
                    stayFrom: "2027-02-01",
                    stayUntil: "2027-04-30",
                    minimumNights: 1,
                    minimumSubtotalAmount: null,
                    usageLimit: null,
                    isActive: true,
                    targets: [{ type: "ROOM", id: ROOM_ID }],
                },
            }),
        );
        expect(toast.success).toHaveBeenCalledWith("Promoção criada.");
        expect(router.refresh).toHaveBeenCalled();
    });

    it("blocks a percentage above 70% and a missing target", async () => {
        const { user } = renderPanel();

        await user.click(screen.getByRole("button", { name: "Nova promoção" }));
        await fillNewPromotion(user, { discountValue: "75" });
        await user.click(
            screen.getByRole("button", { name: "Criar promoção" }),
        );

        expect(
            await screen.findByText(
                "Selecione ao menos um alvo para a promoção.",
            ),
        ).toBeInTheDocument();
        expect(apiFetch).not.toHaveBeenCalled();
    });

    it("blocks a fixed discount below R$ 1,00", async () => {
        const { user } = renderPanel();

        await user.click(screen.getByRole("button", { name: "Nova promoção" }));
        await user.selectOptions(
            screen.getByLabelText(/^Tipo de desconto/),
            "FIXED_AMOUNT",
        );
        await fillNewPromotion(user, { discountValue: "0,50" });
        await user.click(
            screen.getByRole("checkbox", { name: "Pousada Serra" }),
        );
        await user.click(
            screen.getByRole("button", { name: "Criar promoção" }),
        );

        expect(
            await screen.findByText(
                "O desconto fixo deve ser de pelo menos R$ 1,00 por diária.",
            ),
        ).toBeInTheDocument();
        expect(apiFetch).not.toHaveBeenCalled();
    });

    it("edits a promotion sending only the changed fields", async () => {
        apiFetch.mockResolvedValue(buildPromotion({ name: "Verão 2027" }));
        const { user } = renderPanel();

        await user.click(screen.getByRole("button", { name: "Editar Verão" }));
        const name = screen.getByLabelText(/^Nome/);
        await user.clear(name);
        await user.type(name, "Verão 2027");
        await user.click(
            screen.getByRole("button", { name: "Salvar promoção" }),
        );

        await waitFor(() =>
            expect(apiFetch).toHaveBeenCalledWith(
                "/api/manager/promotions/promotion-1",
                { method: "PATCH", body: { name: "Verão 2027" } },
            ),
        );
        expect(toast.success).toHaveBeenCalledWith("Promoção atualizada.");
    });

    it("deactivates an active promotion", async () => {
        apiFetch.mockResolvedValue(buildPromotion({ isActive: false }));
        const { user } = renderPanel();

        await user.click(
            screen.getByRole("button", { name: "Desativar Verão" }),
        );

        await waitFor(() =>
            expect(apiFetch).toHaveBeenCalledWith(
                "/api/manager/promotions/promotion-1/deactivate",
                { method: "POST" },
            ),
        );
        expect(toast.success).toHaveBeenCalledWith("Promoção desativada.");
        expect(router.refresh).toHaveBeenCalled();
    });

    it("shows the server error when activation is refused", async () => {
        apiFetch.mockRejectedValue(
            new ApiError({
                status: 409,
                code: "PROMOTION_EXPIRED",
                message: "A validade da promoção terminou.",
            }),
        );
        const { user } = renderPanel({
            promotions: [
                buildPromotion({ isActive: false, status: "INACTIVE" }),
            ],
        });

        await user.click(screen.getByRole("button", { name: "Ativar Verão" }));

        await waitFor(() => expect(toast.error).toHaveBeenCalled());
        expect(router.refresh).toHaveBeenCalled();
    });

    it("hides edit and activation for an expired or non operable promotion", () => {
        renderPanel({
            promotions: [
                buildPromotion({
                    id: "promotion-2",
                    name: "Antiga",
                    isActive: false,
                    status: "EXPIRED",
                }),
            ],
        });

        expect(
            screen.queryByRole("button", { name: "Ativar Antiga" }),
        ).not.toBeInTheDocument();
        expect(
            screen.getByRole("button", { name: "Editar Antiga" }),
        ).toBeInTheDocument();
    });

    it("only allows deactivation when the hotel is not operable", () => {
        renderPanel({ canManage: false });

        expect(
            screen.queryByRole("button", { name: "Nova promoção" }),
        ).not.toBeInTheDocument();
        expect(
            screen.queryByRole("button", { name: "Editar Verão" }),
        ).not.toBeInTheDocument();
        expect(
            screen.getByRole("button", { name: "Desativar Verão" }),
        ).toBeInTheDocument();
    });
});
