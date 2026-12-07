import { screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { ApiError, apiFetch } from "../../../src/lib/api-client.js";
import { ReviewForm } from "../../../src/modules/reviews/components/review-form.jsx";
import { renderWithUser } from "../../helpers/render.jsx";

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("../../../src/lib/api-client.js", async (importOriginal) => ({
    ...(await importOriginal()),
    apiFetch: vi.fn(),
}));

const RESERVATION_ROOM_ID = "3f1c2a4e-8b7d-4c6a-9e21-5d0b7a1c9f33";
const REVIEW_ID = "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";
const MEGABYTE = 1024 * 1024;
const LIMITS = Object.freeze({
    maxImageBytes: 10 * MEGABYTE,
    maxVideoBytes: 50 * MEGABYTE,
    maxReviewVideoSeconds: 10,
});
const CRITERIA = [
    "Limpeza",
    "Localização",
    "Atendimento",
    "Conforto",
    "Custo-benefício",
];

function createUploader() {
    return {
        attachToReview: vi.fn().mockResolvedValue([]),
        postComment: vi.fn(),
    };
}

function buildPhoto(name = "quarto.jpg") {
    return new File(["foto"], name, { type: "image/jpeg" });
}

function buildVideo(name = "piscina.mp4") {
    return new File(["video"], name, { type: "video/mp4" });
}

function renderForm({ uploader = createUploader(), readDuration } = {}) {
    const onCancel = vi.fn();
    const rendered = renderWithUser(
        <ReviewForm
            reservationRoomId={RESERVATION_ROOM_ID}
            mediaLimits={LIMITS}
            onCancel={onCancel}
            uploader={uploader}
            readDuration={readDuration ?? vi.fn().mockResolvedValue(5)}
        />,
    );
    return { ...rendered, uploader, onCancel };
}

function getFileInput(container) {
    return container.querySelector('input[type="file"]');
}

async function rate(user, groupName, stars) {
    const group = screen.getByRole("group", { name: groupName });
    await user.click(
        within(group).getByRole("radio", { name: `${stars} estrelas` }),
    );
}

async function fillValidReview(user) {
    await rate(user, /Avaliação geral/, 4);
    for (const criterion of CRITERIA) {
        await rate(user, new RegExp(criterion), 5);
    }
    await user.type(
        screen.getByRole("textbox", { name: /Comentário/ }),
        "Quarto limpo e equipe atenciosa.",
    );
}

describe("ReviewForm", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        apiFetch.mockResolvedValue({ review: { id: REVIEW_ID } });
    });

    it("asks for the overall score, the 5 criteria and a comment", () => {
        renderForm();

        expect(
            screen.getByRole("group", { name: /Avaliação geral/ }),
        ).toBeInTheDocument();
        for (const criterion of CRITERIA) {
            expect(
                screen.getByRole("group", { name: new RegExp(criterion) }),
            ).toBeInTheDocument();
        }
        expect(
            screen.getByRole("textbox", { name: /Comentário/ }),
        ).toBeInTheDocument();
        expect(screen.getByText(/não pode ser editada/)).toBeInTheDocument();
    });

    it("refuses to send without scores", async () => {
        const { user } = renderForm();

        await user.click(
            screen.getByRole("button", { name: "Enviar avaliação" }),
        );

        expect(
            await screen.findByText(
                "A nota de avaliação geral deve ser um número inteiro de 1 a 5.",
            ),
        ).toBeInTheDocument();
        expect(apiFetch).not.toHaveBeenCalled();
    });

    it("creates the review, then attaches the chosen media", async () => {
        const { user, container, uploader } = renderForm();
        await fillValidReview(user);
        await user.upload(getFileInput(container), [
            buildPhoto(),
            buildVideo(),
        ]);

        await user.click(
            screen.getByRole("button", { name: "Enviar avaliação" }),
        );

        await waitFor(() => expect(refresh).toHaveBeenCalled());
        expect(apiFetch).toHaveBeenCalledWith("/api/reviews", {
            method: "POST",
            body: {
                reservationRoomId: RESERVATION_ROOM_ID,
                overallScore: 4,
                scores: {
                    cleanliness: 5,
                    location: 5,
                    service: 5,
                    comfort: 5,
                    valueForMoney: 5,
                },
                comment: "Quarto limpo e equipe atenciosa.",
            },
        });
        const [reviewId, items] = uploader.attachToReview.mock.calls[0];
        expect(reviewId).toBe(REVIEW_ID);
        expect(items.map(({ file, kind }) => [file.name, kind])).toEqual([
            ["quarto.jpg", "IMAGE"],
            ["piscina.mp4", "VIDEO"],
        ]);
        expect(toast.success).toHaveBeenCalled();
    });

    it("warns about each media that could not be attached", async () => {
        const uploader = createUploader();
        uploader.attachToReview.mockResolvedValue([
            { fileName: "piscina.mp4", message: "Vídeo recusado." },
        ]);
        const { user } = renderForm({ uploader });
        await fillValidReview(user);

        await user.click(
            screen.getByRole("button", { name: "Enviar avaliação" }),
        );

        await waitFor(() =>
            expect(toast.error).toHaveBeenCalledWith(
                "piscina.mp4: Vídeo recusado.",
            ),
        );
    });

    it("shows the server error and attaches nothing", async () => {
        apiFetch.mockRejectedValue(
            new ApiError({
                code: "REVIEW_ALREADY_EXISTS",
                message: "Esta estadia já foi avaliada.",
                status: 409,
            }),
        );
        const { user, uploader } = renderForm();
        await fillValidReview(user);

        await user.click(
            screen.getByRole("button", { name: "Enviar avaliação" }),
        );

        expect(await screen.findAllByRole("alert")).not.toHaveLength(0);
        expect(uploader.attachToReview).not.toHaveBeenCalled();
        expect(refresh).not.toHaveBeenCalled();
    });

    it("refuses the 5th media", async () => {
        const { user, container } = renderForm();
        const photos = Array.from({ length: 5 }, (_, index) =>
            buildPhoto(`foto-${index}.jpg`),
        );

        await user.upload(getFileInput(container), photos);

        expect(
            await screen.findByText("Envie no máximo 4 mídias."),
        ).toBeInTheDocument();
        expect(screen.getByText("4 de 4 mídias")).toBeInTheDocument();
        expect(
            screen.getByRole("button", { name: "Adicionar fotos ou vídeos" }),
        ).toBeDisabled();
    });

    it("refuses a video longer than 10 seconds", async () => {
        const { user, container } = renderForm({
            readDuration: vi.fn().mockResolvedValue(10.4),
        });

        await user.upload(getFileInput(container), [buildVideo()]);

        expect(
            await screen.findByText(
                "piscina.mp4: O vídeo deve ter no máximo 10 segundos.",
            ),
        ).toBeInTheDocument();
        expect(screen.getByText("0 de 4 mídias")).toBeInTheDocument();
    });

    it("removes a chosen media", async () => {
        const { user, container } = renderForm();
        await user.upload(getFileInput(container), [buildPhoto()]);

        await user.click(
            await screen.findByRole("button", { name: "Remover quarto.jpg" }),
        );

        expect(screen.getByText("0 de 4 mídias")).toBeInTheDocument();
    });

    it("cancels without sending", async () => {
        const { user, onCancel } = renderForm();

        await user.click(screen.getByRole("button", { name: "Cancelar" }));

        expect(onCancel).toHaveBeenCalledOnce();
        expect(apiFetch).not.toHaveBeenCalled();
    });
});
