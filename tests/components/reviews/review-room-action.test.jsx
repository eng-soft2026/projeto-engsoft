import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ReviewRoomAction } from "../../../src/modules/reviews/components/review-room-action.jsx";
import { canReviewRoom } from "../../../src/modules/reviews/review-labels.js";
import { renderWithUser } from "../../helpers/render.jsx";

vi.mock("next/navigation", () => ({
    useRouter: () => ({ refresh: vi.fn() }),
}));

const HOTEL_ID = "5b0c2a9e-4f1d-4c3a-9b8e-1f2d3c4b5a69";
const LIMITS = Object.freeze({
    maxImageBytes: 1024,
    maxVideoBytes: 2048,
    maxReviewVideoSeconds: 10,
});

function buildRoom(overrides = {}) {
    return {
        id: "reservation-room-1",
        status: "COMPLETED",
        review: null,
        ...overrides,
    };
}

describe("canReviewRoom", () => {
    it.each([
        ["COMPLETED", null, true],
        ["COMPLETED", { id: "review-1" }, false],
        ["CONFIRMED", null, false],
        ["CANCELLED", null, false],
        ["NO_SHOW", null, false],
    ])("status %s with review %o → %s", (status, review, expected) => {
        expect(canReviewRoom({ status, review })).toBe(expected);
    });
});

describe("ReviewRoomAction", () => {
    it.each(["CONFIRMED", "CANCELLED", "NO_SHOW", "PENDING_PAYMENT"])(
        "shows no form for a %s room",
        (status) => {
            const { container } = render(
                <ReviewRoomAction
                    room={buildRoom({ status })}
                    hotelId={HOTEL_ID}
                    mediaLimits={LIMITS}
                />,
            );

            expect(container).toBeEmptyDOMElement();
        },
    );

    it("opens the form only for a completed stay", async () => {
        const { user } = renderWithUser(
            <ReviewRoomAction
                room={buildRoom()}
                hotelId={HOTEL_ID}
                mediaLimits={LIMITS}
            />,
        );

        await user.click(
            screen.getByRole("button", { name: "Avaliar estadia" }),
        );

        expect(
            screen.getByRole("form", { name: "Avaliar estadia" }),
        ).toBeInTheDocument();

        await user.click(screen.getByRole("button", { name: "Cancelar" }));

        expect(
            screen.queryByRole("form", { name: "Avaliar estadia" }),
        ).not.toBeInTheDocument();
    });

    it("marks a reviewed room without any edit action", () => {
        render(
            <ReviewRoomAction
                room={buildRoom({ review: { id: "review-1" } })}
                hotelId={HOTEL_ID}
                mediaLimits={LIMITS}
            />,
        );

        expect(screen.getByText("Avaliada")).toBeInTheDocument();
        expect(
            screen.getByRole("link", { name: "Ver avaliações do hotel" }),
        ).toHaveAttribute("href", `/hotels/${HOTEL_ID}#avaliacoes`);
        expect(screen.queryByRole("button")).not.toBeInTheDocument();
        expect(screen.queryByText(/editar/i)).not.toBeInTheDocument();
    });
});
