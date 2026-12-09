import { z } from "zod";
import { paginationQuerySchema } from "./pagination.js";

export const notificationQuerySchema = paginationQuerySchema.safeExtend({
    unreadOnly: z
        .enum(["true", "false"], {
            error: "Informe true ou false para filtrar notificações não lidas.",
        })
        .transform((value) => value === "true")
        .optional(),
});

export const notificationParamsSchema = z.object({
    id: z.uuid({ error: "Identificador de notificação inválido." }),
});
