import { getMediaLimits } from "../../config/media.js";
import {
    MEDIA_RESOURCE_TYPES,
    MEDIA_SCOPES,
    MEDIA_SCOPE_KINDS,
    SIGNED_UPLOAD_TTL_SECONDS,
} from "../../constants/media.js";
import { USER_ROLES } from "../../constants/user-roles.js";
import {
    ConflictError,
    ERROR_CODES,
    ForbiddenError,
    NotFoundError,
} from "../../lib/errors.js";
import { hotelRepository as defaultHotelRepository } from "../../repositories/hotel-repository.js";
import { mediaReferenceRepository as defaultMediaReferenceRepository } from "../../repositories/media-reference-repository.js";
import { reviewMediaRepository as defaultReviewMediaRepository } from "../../repositories/review-media-repository.js";
import { roomTypeRepository as defaultRoomTypeRepository } from "../../repositories/room-type-repository.js";
import { unitRepository as defaultUnitRepository } from "../../repositories/unit-repository.js";
import { canManageHotel } from "../hotels/hotel-access.js";
import {
    canEditHotel,
    createInvalidHotelStatusError,
} from "../hotels/hotel-status-machine.js";
import {
    CLOUDINARY_DESTROY_RESULTS,
    cloudinaryGateway as defaultCloudinaryGateway,
} from "./cloudinary-gateway.js";
import {
    buildMediaFolder,
    buildMediaPublicId,
    validateMediaFile,
} from "./media-rules.js";

const TARGET_NOT_FOUND_ERRORS = Object.freeze({
    [MEDIA_SCOPES.HOTEL]: [
        ERROR_CODES.HOTEL_NOT_FOUND,
        "Hotel não encontrado.",
    ],
    [MEDIA_SCOPES.UNIT]: [
        ERROR_CODES.UNIT_NOT_FOUND,
        "Unidade não encontrada.",
    ],
    [MEDIA_SCOPES.ROOM_TYPE]: [
        ERROR_CODES.ROOM_TYPE_NOT_FOUND,
        "Tipo de acomodação não encontrado.",
    ],
    [MEDIA_SCOPES.REVIEW]: [
        ERROR_CODES.REVIEW_NOT_FOUND,
        "Avaliação não encontrada.",
    ],
});

const SCOPE_ROLES = Object.freeze({
    [MEDIA_SCOPES.HOTEL]: USER_ROLES.MANAGER,
    [MEDIA_SCOPES.UNIT]: USER_ROLES.MANAGER,
    [MEDIA_SCOPES.ROOM_TYPE]: USER_ROLES.MANAGER,
    [MEDIA_SCOPES.REVIEW]: USER_ROLES.CUSTOMER,
});

function createTargetNotFoundError(scope) {
    const [code, message] = TARGET_NOT_FOUND_ERRORS[scope];
    return new NotFoundError(code, message);
}

function createScopeForbiddenError() {
    return new ForbiddenError(
        "Você não tem permissão para enviar mídia neste cadastro.",
    );
}

function createMediaNotFoundError() {
    return new NotFoundError(
        ERROR_CODES.MEDIA_NOT_FOUND,
        "Mídia não encontrada.",
    );
}

function createMediaInUseError() {
    return new ConflictError(
        ERROR_CODES.MEDIA_IN_USE,
        "A mídia está em uso. Remova-a pelo cadastro correspondente.",
    );
}

function toUnixSeconds(date) {
    return Math.floor(date.getTime() / 1000);
}

function listScopeResourceTypes(scope) {
    return MEDIA_SCOPE_KINDS[scope].map((kind) => MEDIA_RESOURCE_TYPES[kind]);
}

export function createMediaService({
    cloudinaryGateway,
    hotelRepository,
    unitRepository,
    roomTypeRepository,
    reviewMediaRepository,
    mediaReferenceRepository,
    getLimits = getMediaLimits,
    clock = () => new Date(),
    generateId = () => crypto.randomUUID(),
}) {
    const targetHotelLoaders = Object.freeze({
        [MEDIA_SCOPES.HOTEL]: (id) => hotelRepository.findById(id),
        [MEDIA_SCOPES.UNIT]: async (id) =>
            (await unitRepository.findByIdWithHotel(id))?.hotel,
        [MEDIA_SCOPES.ROOM_TYPE]: async (id) =>
            (await roomTypeRepository.findByIdWithHotel(id))?.hotel,
    });

    async function assertOwnReview(customer, reviewId) {
        const review = await reviewMediaRepository.findReviewAuthor(reviewId);
        if (!review || review.userId !== customer.id) {
            throw createTargetNotFoundError(MEDIA_SCOPES.REVIEW);
        }
    }

    async function findManagedTargetHotelOrThrow(manager, scope, targetId) {
        const hotel = await targetHotelLoaders[scope](targetId);
        if (!hotel || !canManageHotel(manager, hotel)) {
            throw createTargetNotFoundError(scope);
        }
        return hotel;
    }

    async function assertTargetAccess(user, scope, targetId, { isUpload }) {
        if (user.role !== SCOPE_ROLES[scope]) {
            throw createScopeForbiddenError();
        }
        if (scope === MEDIA_SCOPES.REVIEW) {
            await assertOwnReview(user, targetId);
            return;
        }
        const hotel = await findManagedTargetHotelOrThrow(
            user,
            scope,
            targetId,
        );
        if (isUpload && !canEditHotel(hotel.status)) {
            throw createInvalidHotelStatusError();
        }
    }

    async function signUpload(user, input) {
        const { scope, targetId } = input;
        const file = validateMediaFile(input, {
            allowedKinds: MEDIA_SCOPE_KINDS[scope],
            limits: getLimits(),
        });
        await assertTargetAccess(user, scope, targetId, { isUpload: true });

        const assetId = generateId();
        const publicId = buildMediaPublicId(scope, targetId, assetId);
        const timestamp = toUnixSeconds(clock());
        const signed = cloudinaryGateway.signUpload({
            publicId,
            allowedFormats: file.allowedFormats,
            resourceType: file.resourceType,
            timestamp,
        });
        return {
            assetId,
            publicId,
            folder: buildMediaFolder(scope, targetId),
            resourceType: file.resourceType,
            allowedFormats: file.allowedFormats,
            maxBytes: file.maxBytes,
            uploadUrl: signed.uploadUrl,
            cloudName: signed.cloudName,
            apiKey: signed.apiKey,
            timestamp,
            signature: signed.signature,
            expiresAt: new Date(
                (timestamp + SIGNED_UPLOAD_TTL_SECONDS) * 1000,
            ).toISOString(),
        };
    }

    async function destroyAnyResourceType(scope, publicId) {
        for (const resourceType of listScopeResourceTypes(scope)) {
            const result = await cloudinaryGateway.destroy({
                publicId,
                resourceType,
            });
            if (result === CLOUDINARY_DESTROY_RESULTS.OK) {
                return;
            }
            if (result !== CLOUDINARY_DESTROY_RESULTS.NOT_FOUND) {
                throw new Error(
                    `Unexpected Cloudinary destroy result: ${result}`,
                );
            }
        }
        throw createMediaNotFoundError();
    }

    async function deleteAsset(user, { assetId, scope, targetId }) {
        await assertTargetAccess(user, scope, targetId, { isUpload: false });
        const publicId = buildMediaPublicId(scope, targetId, assetId);
        const isReferenced =
            await mediaReferenceRepository.isPublicIdReferenced(
                scope,
                publicId,
            );
        if (isReferenced) {
            throw createMediaInUseError();
        }

        await destroyAnyResourceType(scope, publicId);
        return { assetId, publicId };
    }

    return Object.freeze({ signUpload, deleteAsset });
}

export const mediaService = createMediaService({
    cloudinaryGateway: defaultCloudinaryGateway,
    hotelRepository: defaultHotelRepository,
    unitRepository: defaultUnitRepository,
    roomTypeRepository: defaultRoomTypeRepository,
    reviewMediaRepository: defaultReviewMediaRepository,
    mediaReferenceRepository: defaultMediaReferenceRepository,
});
