import { MEDIA_SCOPES } from "../constants/media.js";
import { getPrisma } from "../lib/prisma.js";

const IMAGE_MODELS_BY_SCOPE = Object.freeze({
    [MEDIA_SCOPES.HOTEL]: "hotelImage",
    [MEDIA_SCOPES.UNIT]: "unitImage",
    [MEDIA_SCOPES.ROOM_TYPE]: "roomTypeImage",
    [MEDIA_SCOPES.REVIEW]: "reviewMedia",
});

export function createMediaReferenceRepository(getClient = getPrisma) {
    return Object.freeze({
        async isPublicIdReferenced(scope, publicId, client = getClient()) {
            const model = IMAGE_MODELS_BY_SCOPE[scope];
            const image = await client[model].findUnique({
                where: { cloudinaryPublicId: publicId },
                select: { id: true },
            });
            return image !== null;
        },

        async listReferencedPublicIds(scope, publicIds, client = getClient()) {
            if (publicIds.length === 0) {
                return [];
            }
            const model = IMAGE_MODELS_BY_SCOPE[scope];
            const images = await client[model].findMany({
                where: { cloudinaryPublicId: { in: publicIds } },
                select: { cloudinaryPublicId: true },
            });
            return images.map((image) => image.cloudinaryPublicId);
        },
    });
}

export const mediaReferenceRepository = createMediaReferenceRepository();
