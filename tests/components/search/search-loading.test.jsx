import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import SearchLoading from "../../../src/app/search/loading.jsx";

describe("SearchLoading", () => {
    it("announces that the results are loading", () => {
        render(<SearchLoading />);

        expect(screen.getByRole("status")).toHaveTextContent(
            "Carregando resultados",
        );
    });
});
