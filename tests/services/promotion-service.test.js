import { describe, expect, it, vi } from "vitest";
import { createPromotionSchema } from "../../src/schemas/promotion-schemas.js";
import { createPromotionService } from "../../src/services/promotion-service.js";
import {
    buildPromotionInput,
    createFakeClock,
} from "../helpers/factories/index.js";

const OWNER = Object.freeze({ id: "owner-1", role: "MANAGER" });
const CO_MANAGER = Object.freeze({ id: "manager-2", role: "MANAGER" });
const STRANGER = Object.freeze({ id: "manager-3", role: "MANAGER" });
const CONTEXT = Object.freeze({ requestId: "req-1" });
const CLIENT = Object.freeze({ name: "transaction" });
const NOW = "2026-12-15T12:00:00.000Z";

const HOTEL = "00000000-0000-4000-8000-000000000001";
const SECOND_HOTEL = "00000000-0000-4000-8000-000000000002";
const FOREIGN_HOTEL = "00000000-0000-4000-8000-000000000003";
const UNIT = "00000000-0000-4000-8000-000000000011";
const ROOM_TYPE = "00000000-0000-4000-8000-000000000012";
const ROOM = "00000000-0000-4000-8000-000000000013";
const FOREIGN_ROOM = "00000000-0000-4000-8000-000000000014";
const MISSING = "00000000-0000-4000-8000-000000000099";

const CATALOG = [
    { type: "HOTEL", id: HOTEL, name: "Hotel Mar", hotelId: HOTEL },
    { type: "HOTEL", id: SECOND_HOTEL, name: "B", hotelId: SECOND_HOTEL },
    { type: "UNIT", id: UNIT, name: "Centro", hotelId: HOTEL },
    { type: "ROOM_TYPE", id: ROOM_TYPE, name: "Luxo", hotelId: HOTEL },
    { type: "ROOM", id: ROOM, name: "101", hotelId: HOTEL },
    { type: "ROOM", id: FOREIGN_ROOM, name: "9", hotelId: FOREIGN_HOTEL },
];

function findCatalogTargets(targets) {
    return CATALOG.filter((item) =>
        targets.some(({ type, id }) => type === item.type && id === item.id),
    );
}

function buildStored(overrides = {}) {
    return {
        id: "promotion-1",
        name: "Semana do mar",
        discountType: "PERCENTAGE",
        discountValue: "10.00",
        validFrom: new Date("2026-12-10T00:00:00.000Z"),
        validUntil: new Date("2026-12-31T00:00:00.000Z"),
        stayFrom: new Date("2027-01-05T00:00:00.000Z"),
        stayUntil: new Date("2027-02-28T00:00:00.000Z"),
        minimumNights: 1,
        minimumSubtotalAmount: null,
        usageLimit: null,
        usageCount: 0,
        isActive: true,
        createdAt: new Date(NOW),
        updatedAt: new Date(NOW),
        targets: [CATALOG[0]],
        ...overrides,
    };
}

function buildContext({ status = "PUBLISHED", promotion = {} } = {}) {
    const hotels = new Map(
        [
            [HOTEL, OWNER.id],
            [SECOND_HOTEL, OWNER.id],
            [FOREIGN_HOTEL, STRANGER.id],
        ].map(([id, ownerUserId]) => [
            id,
            {
                id,
                ownerUserId,
                status,
                managers: id === HOTEL ? [{ userId: CO_MANAGER.id }] : [],
            },
        ]),
    );
    let stored = promotion && buildStored(promotion);

    function save({ targets, ...data }) {
        stored = {
            ...stored,
            ...data,
            ...(targets && { targets: findCatalogTargets(targets) }),
        };
        return stored;
    }

    const promotionRepository = {
        create: vi.fn(async (data) => {
            stored = buildStored();
            return save(data);
        }),
        update: vi.fn(async (_id, data) => save(data)),
        findById: vi.fn(async (id) => (id === "promotion-1" ? stored : null)),
        findTargets: vi.fn(async (targets) => findCatalogTargets(targets)),
        listManaged: vi.fn(async () => [stored]),
        countManaged: vi.fn(async () => 1),
    };
    const hotelRepository = {
        findById: vi.fn(async (id) => hotels.get(id) ?? null),
        lockForUpdate: vi.fn(async () => {}),
    };
    const auditLogger = { recordManagerAction: vi.fn(async () => {}) };
    const service = createPromotionService({
        promotionRepository,
        hotelRepository,
        auditLogger,
        transactionRunner: { run: (work) => work(CLIENT) },
        clock: createFakeClock(NOW).now,
    });
    return {
        service,
        hotels,
        promotionRepository,
        hotelRepository,
        auditLogger,
    };
}

function buildInput(overrides = {}) {
    return createPromotionSchema.parse(
        buildPromotionInput({
            targets: [{ type: "HOTEL", id: HOTEL }],
            ...overrides,
        }),
    );
}

describe("createPromotion", () => {
    it("creates it under the hotel lock and audits it", async () => {
        const { service, promotionRepository, hotelRepository, auditLogger } =
            buildContext();
        const targets = [
            { type: "UNIT", id: UNIT },
            { type: "ROOM_TYPE", id: ROOM_TYPE },
            { type: "ROOM", id: ROOM },
        ];

        const promotion = await service.createPromotion(
            OWNER,
            buildInput({ targets, validFrom: "2026-12-20" }),
            CONTEXT,
        );

        expect(promotion).toMatchObject({
            hotelId: HOTEL,
            discountValue: "10.00",
            validFrom: "2026-12-20",
            status: "SCHEDULED",
            usageCount: 0,
            targets: [
                { type: "UNIT", id: UNIT, name: "Centro" },
                { type: "ROOM_TYPE", id: ROOM_TYPE, name: "Luxo" },
                { type: "ROOM", id: ROOM, name: "101" },
            ],
        });
        expect(hotelRepository.lockForUpdate).toHaveBeenCalledWith(
            HOTEL,
            CLIENT,
        );
        expect(promotionRepository.create).toHaveBeenCalledWith(
            expect.objectContaining({
                createdByUserId: OWNER.id,
                validFrom: new Date("2026-12-20T00:00:00.000Z"),
                targets,
            }),
            CLIENT,
        );
        expect(auditLogger.recordManagerAction).toHaveBeenCalledWith(
            {
                manager: OWNER,
                action: "CREATE",
                entityType: "PROMOTION",
                entityId: "promotion-1",
                beforeData: undefined,
                afterData: expect.objectContaining({
                    validFrom: "2026-12-20",
                    targets,
                }),
                context: CONTEXT,
            },
            CLIENT,
        );
    });

    it("lets an additional manager create it (RN110)", async () => {
        const { service } = buildContext();

        await expect(
            service.createPromotion(CO_MANAGER, buildInput(), CONTEXT),
        ).resolves.toMatchObject({ hotelId: HOTEL, status: "ACTIVE" });
    });

    it.each([
        ["HOTEL", FOREIGN_HOTEL, "HOTEL_NOT_FOUND"],
        ["UNIT", MISSING, "UNIT_NOT_FOUND"],
        ["ROOM_TYPE", MISSING, "ROOM_TYPE_NOT_FOUND"],
        ["ROOM", FOREIGN_ROOM, "ROOM_NOT_FOUND"],
    ])("answers 404 for a foreign or missing %s", async (type, id, code) => {
        const { service, promotionRepository } = buildContext();
        const targets = [
            { type: "HOTEL", id: HOTEL },
            { type, id },
        ];

        await expect(
            service.createPromotion(OWNER, buildInput({ targets }), CONTEXT),
        ).rejects.toMatchObject({ code });

        expect(promotionRepository.create).not.toHaveBeenCalled();
    });

    it("refuses targets of two hotels of the same manager", async () => {
        const { service } = buildContext();
        const targets = [
            { type: "HOTEL", id: HOTEL },
            { type: "HOTEL", id: SECOND_HOTEL },
        ];

        await expect(
            service.createPromotion(OWNER, buildInput({ targets }), CONTEXT),
        ).rejects.toThrow("mesmo hotel");
    });

    it.each([
        ["an invalid discount", { discountValue: "70.01" }],
        [
            "a validity that already ended",
            { validFrom: "2026-12-01", validUntil: "2026-12-14" },
        ],
    ])("refuses %s", async (_label, overrides) => {
        const { service } = buildContext();

        await expect(
            service.createPromotion(OWNER, buildInput(overrides), CONTEXT),
        ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    });

    it.each(["UNDER_REVIEW", "BLOCKED"])(
        "refuses a hotel in %s",
        async (status) => {
            const { service } = buildContext({ status });

            await expect(
                service.createPromotion(OWNER, buildInput(), CONTEXT),
            ).rejects.toMatchObject({ code: "INVALID_HOTEL_STATUS" });
        },
    );

    it("rechecks the access after the lock", async () => {
        const { service, hotels, hotelRepository } = buildContext();
        hotelRepository.lockForUpdate.mockImplementation(async () => {
            hotels.get(HOTEL).managers = [];
        });

        await expect(
            service.createPromotion(CO_MANAGER, buildInput(), CONTEXT),
        ).rejects.toMatchObject({ code: "HOTEL_NOT_FOUND" });
    });
});

describe("updatePromotion", () => {
    it("changes a running promotion and audits before and after", async () => {
        const { service, promotionRepository, auditLogger } = buildContext();

        const promotion = await service.updatePromotion(
            OWNER,
            "promotion-1",
            { discountValue: "20.00", stayUntil: "2027-03-10" },
            CONTEXT,
        );

        expect(promotion).toMatchObject({
            discountValue: "20.00",
            stayUntil: "2027-03-10",
        });
        expect(promotionRepository.update).toHaveBeenCalledWith(
            "promotion-1",
            {
                discountValue: "20.00",
                stayUntil: new Date("2027-03-10T00:00:00.000Z"),
            },
            CLIENT,
        );
        expect(auditLogger.recordManagerAction).toHaveBeenCalledWith(
            expect.objectContaining({
                action: "UPDATE",
                beforeData: expect.objectContaining({ discountValue: "10.00" }),
                afterData: expect.objectContaining({ discountValue: "20.00" }),
            }),
            CLIENT,
        );
    });

    it("replaces the targets inside the same hotel", async () => {
        const { service } = buildContext();

        await expect(
            service.updatePromotion(
                OWNER,
                "promotion-1",
                { targets: [{ type: "ROOM", id: ROOM }] },
                CONTEXT,
            ),
        ).resolves.toMatchObject({
            targets: [{ type: "ROOM", id: ROOM, name: "101" }],
        });
    });

    it.each([
        ["the type against the stored value", { discountType: "PERCENTAGE" }],
        ["the dates against the stored ones", { validFrom: "2027-01-01" }],
        ["a validity that already ended", { validUntil: "2026-12-14" }],
        ["a limit under the uses already made", { usageLimit: 2 }],
        [
            "a move to another hotel",
            { targets: [{ type: "HOTEL", id: SECOND_HOTEL }] },
        ],
    ])("refuses %s", async (_label, changes) => {
        const { service, promotionRepository } = buildContext({
            promotion: {
                discountType: "FIXED_AMOUNT",
                discountValue: "100.00",
                usageCount: 3,
            },
        });

        await expect(
            service.updatePromotion(OWNER, "promotion-1", changes, CONTEXT),
        ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });

        expect(promotionRepository.update).not.toHaveBeenCalled();
    });

    it("accepts a limit equal to the uses already made", async () => {
        const { service } = buildContext({ promotion: { usageCount: 3 } });

        await expect(
            service.updatePromotion(
                OWNER,
                "promotion-1",
                { usageLimit: 3 },
                CONTEXT,
            ),
        ).resolves.toMatchObject({ usageLimit: 3 });
    });

    it.each([
        ["another manager", STRANGER, "promotion-1"],
        ["a missing promotion", OWNER, "promotion-9"],
    ])("answers 404 for %s", async (_label, manager, id) => {
        const { service, hotelRepository } = buildContext();

        await expect(
            service.updatePromotion(manager, id, { name: "Outra" }, CONTEXT),
        ).rejects.toMatchObject({ code: "PROMOTION_NOT_FOUND" });

        expect(hotelRepository.lockForUpdate).not.toHaveBeenCalled();
    });

    it("refuses a blocked hotel", async () => {
        const { service } = buildContext({ status: "BLOCKED" });

        await expect(
            service.updatePromotion(
                OWNER,
                "promotion-1",
                { name: "Outra" },
                CONTEXT,
            ),
        ).rejects.toMatchObject({ code: "INVALID_HOTEL_STATUS" });
    });
});

describe("activatePromotion and deactivatePromotion", () => {
    it.each([
        ["activatePromotion", false, "REACTIVATE"],
        ["deactivatePromotion", true, "DEACTIVATE"],
    ])(
        "%s changes the state and audits it",
        async (method, isActive, action) => {
            const { service, auditLogger } = buildContext({
                promotion: { isActive },
            });

            await expect(
                service[method](OWNER, "promotion-1", CONTEXT),
            ).resolves.toMatchObject({ isActive: !isActive });

            expect(auditLogger.recordManagerAction).toHaveBeenCalledWith(
                expect.objectContaining({
                    action,
                    beforeData: expect.objectContaining({ isActive }),
                    afterData: expect.objectContaining({ isActive: !isActive }),
                    context: CONTEXT,
                }),
                CLIENT,
            );
        },
    );

    it.each([
        ["activatePromotion", true],
        ["deactivatePromotion", false],
    ])("%s has no effect when repeated", async (method, isActive) => {
        const { service, promotionRepository, auditLogger } = buildContext({
            promotion: { isActive },
        });

        await expect(
            service[method](OWNER, "promotion-1", CONTEXT),
        ).resolves.toMatchObject({ isActive });

        expect(promotionRepository.update).not.toHaveBeenCalled();
        expect(auditLogger.recordManagerAction).not.toHaveBeenCalled();
    });

    it("does not activate an expired promotion", async () => {
        const { service } = buildContext({
            promotion: {
                isActive: false,
                validUntil: new Date("2026-12-14T00:00:00.000Z"),
            },
        });

        await expect(
            service.activatePromotion(OWNER, "promotion-1", CONTEXT),
        ).rejects.toMatchObject({ code: "PROMOTION_EXPIRED" });
    });

    it("only deactivates while the hotel is blocked", async () => {
        const { service } = buildContext({ status: "BLOCKED" });

        await expect(
            service.deactivatePromotion(OWNER, "promotion-1", CONTEXT),
        ).resolves.toMatchObject({ status: "INACTIVE" });
        await expect(
            service.activatePromotion(OWNER, "promotion-1", CONTEXT),
        ).rejects.toMatchObject({ code: "INVALID_HOTEL_STATUS" });
    });
});

describe("listPromotions", () => {
    it("lists the promotions of the managed hotels", async () => {
        const { service, promotionRepository } = buildContext();

        await expect(
            service.listPromotions(CO_MANAGER, {
                hotelId: HOTEL,
                page: 2,
                pageSize: 10,
            }),
        ).resolves.toMatchObject({
            items: [{ id: "promotion-1", status: "ACTIVE" }],
            page: 2,
            pageSize: 10,
            total: 1,
        });

        expect(promotionRepository.listManaged).toHaveBeenCalledWith(
            { userId: CO_MANAGER.id, hotelId: HOTEL },
            { skip: 10, take: 10 },
        );
    });

    it("works without filters", async () => {
        const { service } = buildContext();

        await expect(service.listPromotions(OWNER)).resolves.toMatchObject({
            page: 1,
            total: 1,
        });
    });

    it("answers 404 for a foreign hotel", async () => {
        const { service } = buildContext();

        await expect(
            service.listPromotions(OWNER, { hotelId: FOREIGN_HOTEL }),
        ).rejects.toMatchObject({ code: "HOTEL_NOT_FOUND" });
    });
});
