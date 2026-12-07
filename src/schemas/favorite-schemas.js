import { z } from "zod";

export const FAVORITE_LIST_NAME_MAX_LENGTH = 100;

export const createFavoriteListSchema = z.strictObject(
    {
        name: z
            .string({ error: "Informe o nome da lista." })
            .trim()
            .min(1, { error: "Informe o nome da lista." })
            .max(FAVORITE_LIST_NAME_MAX_LENGTH, {
                error: `O nome deve ter no máximo ${FAVORITE_LIST_NAME_MAX_LENGTH} caracteres.`,
            }),
    },
    { error: "Envie os dados da lista." },
);

export const addFavoriteHotelSchema = z.strictObject(
    { hotelId: z.uuid({ error: "Identificador de hotel inválido." }) },
    { error: "Envie o hotel a favoritar." },
);

export const favoriteListParamsSchema = z.object({
    id: z.uuid({ error: "Identificador de lista inválido." }),
});

export const favoriteItemParamsSchema = z.object({
    id: z.uuid({ error: "Identificador de lista inválido." }),
    itemId: z.uuid({ error: "Identificador de favorito inválido." }),
});

export const addFavoriteRoomSchema = z.strictObject(
    { roomId: z.uuid({ error: "Identificador de quarto inválido." }) },
    { error: "Envie o quarto a favoritar." },
);
