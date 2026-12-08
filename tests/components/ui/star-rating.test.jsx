import { useState } from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
    StarRatingDisplay,
    StarRatingInput,
    formatRatingLabel,
    formatStarLabel,
} from "../../../src/components/ui/star-rating.jsx";
import { renderWithUser } from "../../helpers/render.jsx";

function ControlledRating({ onChange = () => {}, error }) {
    const [value, setValue] = useState(0);
    return (
        <StarRatingInput
            label="Limpeza"
            value={value}
            error={error}
            onChange={(next) => {
                setValue(next);
                onChange(next);
            }}
            isRequired
        />
    );
}

describe("formatStarLabel", () => {
    it("uses the singular only for one star", () => {
        expect(formatStarLabel(1)).toBe("1 estrela");
        expect(formatStarLabel(4)).toBe("4 estrelas");
        expect(formatRatingLabel(3)).toBe("Nota 3 de 5");
    });
});

describe("StarRatingInput", () => {
    it("is a labelled group of five named radio options", () => {
        render(<ControlledRating />);

        const group = screen.getByRole("group", { name: /Limpeza/ });
        const options = screen.getAllByRole("radio");

        expect(group).toBeInTheDocument();
        expect(options).toHaveLength(5);
        expect(
            screen.getByRole("radio", { name: "1 estrela" }),
        ).toBeInTheDocument();
        expect(
            screen.getByRole("radio", { name: "5 estrelas" }),
        ).toBeInTheDocument();
    });

    it("selects a score by click", async () => {
        const onChange = vi.fn();
        const { user } = renderWithUser(
            <ControlledRating onChange={onChange} />,
        );

        await user.click(screen.getByRole("radio", { name: "4 estrelas" }));

        expect(onChange).toHaveBeenLastCalledWith(4);
        expect(screen.getByRole("radio", { name: "4 estrelas" })).toBeChecked();
    });

    it("changes the score with the arrow keys", async () => {
        const onChange = vi.fn();
        const { user } = renderWithUser(
            <ControlledRating onChange={onChange} />,
        );

        await user.click(screen.getByRole("radio", { name: "2 estrelas" }));
        await user.keyboard("{ArrowRight}");

        expect(onChange).toHaveBeenLastCalledWith(3);
        expect(screen.getByRole("radio", { name: "3 estrelas" })).toHaveFocus();
    });

    it("links the error message to the group", () => {
        render(<ControlledRating error="Informe a nota." />);

        const group = screen.getByRole("group", { name: /Limpeza/ });

        expect(screen.getByRole("alert")).toHaveTextContent("Informe a nota.");
        expect(group).toHaveAccessibleDescription("Informe a nota.");
        expect(screen.getAllByRole("radio")[0]).toHaveAttribute(
            "aria-invalid",
            "true",
        );
    });
});

describe("StarRatingDisplay", () => {
    it("announces the score as a single image", () => {
        render(<StarRatingDisplay value={4} />);

        expect(
            screen.getByRole("img", { name: "Nota 4 de 5" }),
        ).toBeInTheDocument();
    });
});
