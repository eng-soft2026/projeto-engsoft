import { beforeEach, describe, expect, it, vi } from "vitest";
import { getMediaLimits } from "../../src/config/media.js";
import { MEDIA_SCOPES } from "../../src/constants/media.js";
import { ERROR_CODES } from "../../src/lib/errors.js";
import { parseWithSchema } from "../../src/lib/validation.js";
import { createMediaService } from "../../src/modules/media/media-service.js";
import { signUploadSchema } from "../../src/schemas/media-schemas.js";

const LIMITS = getMediaLimits({});
const MANAGER = Object.freeze({ id: "manager-1", role: "MANAGER" });
const CUSTOMER = Object.freeze({ id: "customer-1", role: "CUSTOMER" });
const HOTEL_ID = "3f1c2a4e-8b7d-4c6a-9e21-5d0b7a1c9f33";
const REVIEW_ID = "5d0b7a1c-9f33-4c6a-9e21-3f1c2a4e8b7d";
const ASSET_ID = "a0b1c2d3-e4f5-4a6b-8c9d-0e1f2a3b4c5d";

function buildHotelUpload(overrides = {}) {
    return {
        scope: MEDIA_SCOPES.HOTEL,
        targetId: HOTEL_ID,
        fileName: "fachada.jpg",
        mimeType: "image/jpeg",
        bytes: 1024,
        ...overrides,
    };
}

function buildReviewUpload(overrides = {}) {
    return {
        scope: MEDIA_SCOPES.REVIEW,
        targetId: REVIEW_ID,
        fileName: "quarto.mp4",
        mimeType: "video/mp4",
        bytes: 1024,
        durationSeconds: 5,
        ...overrides,
    };
}

describe("signed upload refuses unsafe files", () => {
    let cloudinaryGateway;
    let hotelRepository;
    let reviewMediaRepository;
    let service;

    function signUpload(user, body) {
        return service.signUpload(
            user,
            parseWithSchema(signUploadSchema, body),
        );
    }

    beforeEach(() => {
        cloudinaryGateway = {
            signUpload: vi.fn().mockReturnValue({
                uploadUrl: "https://api.cloudinary.com/v1_1/demo/image/upload",
                cloudName: "demo",
                apiKey: "chave-publica",
                signature: "assinatura",
            }),
        };
        hotelRepository = {
            findById: vi.fn().mockResolvedValue({
                id: HOTEL_ID,
                ownerUserId: MANAGER.id,
                status: "DRAFT",
                managers: [],
            }),
        };
        reviewMediaRepository = {
            findReviewAuthor: vi
                .fn()
                .mockResolvedValue({ id: REVIEW_ID, userId: CUSTOMER.id }),
        };
        service = createMediaService({
            cloudinaryGateway,
            hotelRepository,
            unitRepository: { findByIdWithHotel: vi.fn() },
            roomTypeRepository: { findByIdWithHotel: vi.fn() },
            reviewMediaRepository,
            mediaReferenceRepository: {},
            getLimits: () => LIMITS,
            clock: () => new Date("2026-12-01T12:00:00Z"),
            generateId: () => ASSET_ID,
        });
    });

    it.each([
        ["a PNG image", { fileName: "fachada.png", mimeType: "image/png" }],
        ["an SVG image", { fileName: "logo.svg", mimeType: "image/svg+xml" }],
        ["a script named as JPEG", { fileName: "fachada.php" }],
        ["a double extension", { fileName: "fachada.jpg.exe" }],
        ["a file without extension", { fileName: "fachada" }],
        ["a JPEG extension with an HTML MIME", { mimeType: "text/html" }],
        [
            "a video in a hotel gallery",
            { fileName: "tour.mp4", mimeType: "video/mp4" },
        ],
    ])("refuses %s before signing", async (_label, overrides) => {
        await expect(
            signUpload(MANAGER, buildHotelUpload(overrides)),
        ).rejects.toMatchObject({ code: ERROR_CODES.INVALID_MEDIA_TYPE });
        expect(hotelRepository.findById).not.toHaveBeenCalled();
        expect(cloudinaryGateway.signUpload).not.toHaveBeenCalled();
    });

    it.each([
        [
            "an image over the limit",
            MANAGER,
            buildHotelUpload({ bytes: LIMITS.maxImageBytes + 1 }),
            ERROR_CODES.MEDIA_TOO_LARGE,
        ],
        [
            "a video over the limit",
            CUSTOMER,
            buildReviewUpload({ bytes: LIMITS.maxVideoBytes + 1 }),
            ERROR_CODES.MEDIA_TOO_LARGE,
        ],
        [
            "a video longer than allowed",
            CUSTOMER,
            buildReviewUpload({
                durationSeconds: LIMITS.maxReviewVideoSeconds + 1,
            }),
            ERROR_CODES.VIDEO_TOO_LONG,
        ],
    ])("refuses %s before signing", async (_label, user, body, code) => {
        await expect(signUpload(user, body)).rejects.toMatchObject({ code });
        expect(reviewMediaRepository.findReviewAuthor).not.toHaveBeenCalled();
        expect(cloudinaryGateway.signUpload).not.toHaveBeenCalled();
    });

    it.each([
        ["zero bytes", { bytes: 0 }],
        ["negative bytes", { bytes: -1 }],
        ["fractional bytes", { bytes: 10.5 }],
        ["bytes as text", { bytes: "1024" }],
        ["a huge file name", { fileName: `${"a".repeat(256)}.jpg` }],
        ["an unknown scope", { scope: "USER" }],
        ["a target that is not a UUID", { targetId: "../../hotels" }],
    ])("rejects %s in the schema", (_label, overrides) => {
        expect(() =>
            parseWithSchema(signUploadSchema, buildHotelUpload(overrides)),
        ).toThrow(
            expect.objectContaining({ code: ERROR_CODES.VALIDATION_ERROR }),
        );
    });

    it("ignores the original file name when building the public id", async () => {
        const signed = await signUpload(
            MANAGER,
            buildHotelUpload({ fileName: "../../outro-hotel/fachada.jpg" }),
        );

        expect(signed.publicId).toBe(`hotels/${HOTEL_ID}/${ASSET_ID}`);
        expect(cloudinaryGateway.signUpload).toHaveBeenCalledWith(
            expect.objectContaining({
                publicId: `hotels/${HOTEL_ID}/${ASSET_ID}`,
                allowedFormats: ["jpg", "jpeg"],
                resourceType: "image",
            }),
        );
    });
});
