import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PublicHotelGallery } from "../../../src/modules/hotels/components/public-hotel-gallery.jsx";
import { renderWithUser } from "../../helpers/render.jsx";

const IMAGES = Object.freeze([
    { id: "img-1", url: "https://img.test/1.jpg", width: 800, height: 600 },
    { id: "img-2", url: "https://img.test/2.jpg", width: 800, height: 600 },
    { id: "img-3", url: "https://img.test/3.jpg", width: 800, height: 600 },
]);

function renderGallery(images = IMAGES) {
    return renderWithUser(
        <PublicHotelGallery hotelName="Pousada Serra Azul" images={images} />,
    );
}

function getMainImage() {
    return screen.getByRole("img", { name: /Pousada Serra Azul, foto/ });
}

describe("PublicHotelGallery", () => {
    it("labels the gallery and the current photo", () => {
        renderGallery();

        expect(
            screen.getByRole("region", { name: "Fotos de Pousada Serra Azul" }),
        ).toBeInTheDocument();
        expect(getMainImage()).toHaveAccessibleName(
            "Pousada Serra Azul, foto 1 de 3",
        );
        expect(screen.getByText("Foto 1 de 3")).toHaveAttribute(
            "aria-live",
            "polite",
        );
        expect(
            screen.getByRole("button", { name: "Ver foto 1 de 3" }),
        ).toHaveAttribute("aria-current", "true");
    });

    it("moves between photos with the buttons and wraps around", async () => {
        const { user } = renderGallery();

        await user.click(screen.getByRole("button", { name: "Foto anterior" }));
        expect(getMainImage()).toHaveAttribute("src", IMAGES[2].url);

        await user.click(screen.getByRole("button", { name: "Próxima foto" }));
        expect(getMainImage()).toHaveAttribute("src", IMAGES[0].url);
    });

    it("selects a photo from the thumbnails", async () => {
        const { user } = renderGallery();

        await user.click(
            screen.getByRole("button", { name: "Ver foto 2 de 3" }),
        );

        expect(getMainImage()).toHaveAttribute("src", IMAGES[1].url);
        expect(
            screen.getByRole("button", { name: "Ver foto 2 de 3" }),
        ).toHaveAttribute("aria-current", "true");
    });

    it("moves with the arrow keys", async () => {
        const { user } = renderGallery();

        await user.click(
            screen.getByRole("button", { name: "Ver foto 1 de 3" }),
        );
        await user.keyboard("{ArrowRight}");
        expect(getMainImage()).toHaveAttribute("src", IMAGES[1].url);

        await user.keyboard("{ArrowLeft}{ArrowLeft}");
        expect(getMainImage()).toHaveAttribute("src", IMAGES[2].url);
    });

    it("hides the navigation for a single photo", () => {
        renderGallery(IMAGES.slice(0, 1));

        expect(screen.queryByRole("button")).not.toBeInTheDocument();
        expect(getMainImage()).toBeInTheDocument();
    });

    it("shows a placeholder without photos", () => {
        renderGallery([]);

        expect(
            screen.getByRole("img", { name: "Hotel sem fotos" }),
        ).toBeInTheDocument();
    });

    it("uses the given placeholder label", () => {
        renderWithUser(
            <PublicHotelGallery
                hotelName="Quarto 101"
                images={[]}
                emptyLabel="Quarto sem fotos"
            />,
        );

        expect(
            screen.getByRole("img", { name: "Quarto sem fotos" }),
        ).toBeInTheDocument();
    });
});
