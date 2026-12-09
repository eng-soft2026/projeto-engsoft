import { describe, expect, it } from "vitest";
import { PrismaClient } from "../../src/generated/prisma/client.ts";
import { createTransactionRunner } from "../../src/lib/transaction.js";
import { createAdminDashboardRepository } from "../../src/repositories/admin-dashboard-repository.js";
import { createAnalyticsAggregationRepository } from "../../src/repositories/analytics-aggregation-repository.js";
import { createAmenityRepository } from "../../src/repositories/amenity-repository.js";
import { createAvailabilityBlockRepository } from "../../src/repositories/availability-block-repository.js";
import { createAvailabilityRepository } from "../../src/repositories/availability-repository.js";
import { createAuditLogRepository } from "../../src/repositories/audit-log-repository.js";
import { createHotelAcceptanceRepository } from "../../src/repositories/hotel-acceptance-repository.js";
import { createHotelImageRepository } from "../../src/repositories/hotel-image-repository.js";
import { createHotelManagerRepository } from "../../src/repositories/hotel-manager-repository.js";
import { createHotelPolicyRepository } from "../../src/repositories/hotel-policy-repository.js";
import { createHotelRepository } from "../../src/repositories/hotel-repository.js";
import { createHotelReviewNoteRepository } from "../../src/repositories/hotel-review-note-repository.js";
import { createOverbookingRepository } from "../../src/repositories/overbooking-repository.js";
import { createMediaReferenceRepository } from "../../src/repositories/media-reference-repository.js";
import { createPaymentRepository } from "../../src/repositories/payment-repository.js";
import { createPromotionRepository } from "../../src/repositories/promotion-repository.js";
import { createRefundRepository } from "../../src/repositories/refund-repository.js";
import { createStripeWebhookEventRepository } from "../../src/repositories/stripe-webhook-event-repository.js";
import { createPublicCatalogRepository } from "../../src/repositories/public-catalog-repository.js";
import { createPricingRepository } from "../../src/repositories/pricing-repository.js";
import { createReservationRepository } from "../../src/repositories/reservation-repository.js";
import { createReviewCommentRepository } from "../../src/repositories/review-comment-repository.js";
import { createReviewMediaRepository } from "../../src/repositories/review-media-repository.js";
import { createReviewReplyRepository } from "../../src/repositories/review-reply-repository.js";
import { createFavoriteHotelListRepository } from "../../src/repositories/favorite-hotel-list-repository.js";
import { createFavoriteRoomListRepository } from "../../src/repositories/favorite-room-list-repository.js";
import { createReviewReportRepository } from "../../src/repositories/review-report-repository.js";
import { createReviewRepository } from "../../src/repositories/review-repository.js";
import { createPasswordResetTokenRepository } from "../../src/repositories/password-reset-token-repository.js";
import { createHomeRepository } from "../../src/repositories/home-repository.js";
import { createEmailDeliveryRepository } from "../../src/repositories/email-delivery-repository.js";
import { createJobExecutionRepository } from "../../src/repositories/job-execution-repository.js";
import { createNotificationRepository } from "../../src/repositories/notification-repository.js";
import { createManagerDashboardRepository } from "../../src/repositories/manager-dashboard-repository.js";
import { createSearchRepository } from "../../src/repositories/search-repository.js";
import { createSearchHistoryRepository } from "../../src/repositories/search-history-repository.js";
import { createSearchMetricsRepository } from "../../src/repositories/search-metrics-repository.js";
import { createRoomPricePeriodRepository } from "../../src/repositories/room-price-period-repository.js";
import { createRoomRepository } from "../../src/repositories/room-repository.js";
import { createRoomTypeRepository } from "../../src/repositories/room-type-repository.js";
import { createSystemSettingRepository } from "../../src/repositories/system-setting-repository.js";
import { createRoomTypeImageRepository } from "../../src/repositories/room-type-image-repository.js";
import { createUnitImageRepository } from "../../src/repositories/unit-image-repository.js";
import { createUnitRepository } from "../../src/repositories/unit-repository.js";
import { createUserRepository } from "../../src/repositories/user-repository.js";

const DATABASE_REACHED = "database reached";
const ID = "3f1c2a4e-8b7d-4c6a-9e21-5d0b7a1c9f33";

function createClientWithoutDatabase() {
    const reachDatabase = async () => {
        throw new Error(DATABASE_REACHED);
    };
    const connection = {
        provider: "mysql",
        adapterName: "no-database",
        queryRaw: reachDatabase,
        executeRaw: reachDatabase,
        executeScript: reachDatabase,
        startTransaction: reachDatabase,
        dispose: async () => {},
    };
    const adapter = {
        provider: "mysql",
        adapterName: "no-database",
        connect: async () => connection,
    };
    return new PrismaClient({ adapter });
}

const prisma = createClientWithoutDatabase();
const hotels = createHotelRepository(() => prisma);
const hotelManagers = createHotelManagerRepository(() => prisma);
const reviewNotes = createHotelReviewNoteRepository(() => prisma);
const auditLogs = createAuditLogRepository(() => prisma);
const units = createUnitRepository(() => prisma);
const systemSettings = createSystemSettingRepository(() => prisma);
const roomTypes = createRoomTypeRepository(() => prisma);
const rooms = createRoomRepository(() => prisma);
const roomPricePeriods = createRoomPricePeriodRepository(() => prisma);
const amenities = createAmenityRepository(() => prisma);
const acceptances = createHotelAcceptanceRepository(() => prisma);
const policies = createHotelPolicyRepository(() => prisma);
const transactions = createTransactionRunner(() => prisma);
const passwordResetTokens = createPasswordResetTokenRepository(() => prisma);
const users = createUserRepository(() => prisma);
const mediaReferences = createMediaReferenceRepository(() => prisma);
const hotelImages = createHotelImageRepository(() => prisma);
const unitImages = createUnitImageRepository(() => prisma);
const roomTypeImages = createRoomTypeImageRepository(() => prisma);
const publicCatalog = createPublicCatalogRepository(() => prisma);
const availability = createAvailabilityRepository(() => prisma);
const search = createSearchRepository(() => prisma);
const home = createHomeRepository(() => prisma);
const notifications = createNotificationRepository(() => prisma);
const jobExecutions = createJobExecutionRepository(() => prisma);
const emailDeliveries = createEmailDeliveryRepository(() => prisma);
const managerDashboard = createManagerDashboardRepository(() => prisma);
const promotions = createPromotionRepository(() => prisma);
const adminDashboard = createAdminDashboardRepository(() => prisma);
const analyticsAggregation = createAnalyticsAggregationRepository(() => prisma);
const searchMetrics = createSearchMetricsRepository(() => prisma);
const searchHistory = createSearchHistoryRepository(() => prisma);
const blocks = createAvailabilityBlockRepository(() => prisma);
const pricing = createPricingRepository(() => prisma);
const reservations = createReservationRepository(() => prisma);
const overbooking = createOverbookingRepository(() => prisma);
const payments = createPaymentRepository(() => prisma);
const refunds = createRefundRepository(() => prisma);
const stripeWebhookEvents = createStripeWebhookEventRepository(() => prisma);
const reviews = createReviewRepository(() => prisma);
const reviewMedia = createReviewMediaRepository(() => prisma);
const reviewReplies = createReviewReplyRepository(() => prisma);
const reviewReports = createReviewReportRepository(() => prisma);
const reviewComments = createReviewCommentRepository(() => prisma);
const favoriteHotelLists = createFavoriteHotelListRepository(() => prisma);
const favoriteRoomLists = createFavoriteRoomListRepository(() => prisma);

const STAY = {
    checkIn: new Date("2026-12-10T00:00:00.000Z"),
    checkOut: new Date("2026-12-12T00:00:00.000Z"),
};
const AVAILABILITY_OPTIONS = { now: new Date("2026-12-02T15:00:00.000Z") };
const DASHBOARD_SCOPE = {
    userId: ID,
    hotelId: ID,
    unitId: ID,
    roomTypeId: ID,
};

const PROMOTION_TARGETS = ["HOTEL", "UNIT", "ROOM_TYPE", "ROOM"].map(
    (type) => ({ type, id: ID }),
);

const NEW_HOTEL_IMAGE = {
    hotelId: ID,
    cloudinaryPublicId: `hotels/${ID}/${ID}`,
    url: `https://res.cloudinary.com/demo/image/upload/hotels/${ID}/${ID}.jpg`,
    isCover: true,
    position: 0,
    format: "jpg",
    bytes: 204800,
    width: 1600,
    height: 900,
};

const NEW_HOTEL = {
    ownerUserId: ID,
    name: "Hotel Mar Azul",
    description: "Hotel à beira-mar.",
    category: "4 estrelas",
    cnpj: "11222333000181",
    email: "contato@marazul.example.com",
    status: "DRAFT",
};

const NEW_UNIT = {
    hotelId: ID,
    name: "Unidade Paulista",
    email: "paulista@marazul.example.com",
    checkInTime: new Date("1970-01-01T14:00:00.000Z"),
    checkOutTime: new Date("1970-01-01T12:00:00.000Z"),
    overbookingPercentage: 5,
    address: {
        zipCode: "01310100",
        street: "Avenida Paulista",
        number: "1000",
        complement: null,
        neighborhood: "Bela Vista",
        city: "São Paulo",
        state: "SP",
    },
    phones: ["11912345678"],
};

const NEW_ROOM_TYPE = {
    hotelId: ID,
    name: "Suíte Master",
    description: "Suíte com vista para o mar.",
    maxGuests: 3,
    areaM2: "42.50",
    defaultPrice: "350.00",
    beds: [
        { bedType: "KING", quantity: 1 },
        { bedType: "SOFA_BED", quantity: 1 },
    ],
};

const NEW_ROOM = {
    unitId: ID,
    roomTypeId: ID,
    number: "101",
    floor: 1,
    status: "AVAILABLE",
    isAccessible: false,
    administrativeNotes: null,
    price: "299.90",
    validFrom: new Date("2026-10-13T12:00:00.000Z"),
};

const AUDIT_ENTRY = {
    userId: ID,
    action: "APPROVE",
    entityType: "HOTEL",
    entityId: ID,
    beforeData: { status: "UNDER_REVIEW" },
    afterData: { status: "PUBLISHED" },
    reason: "Documentos conferidos.",
    result: "SUCCESS",
    requestId: "req-1",
    ipAddress: "203.0.113.7",
    userAgent: "Mozilla/5.0",
};

const QUERIES = [
    ["hotel.create", () => hotels.create(NEW_HOTEL)],
    ["hotel.findById", () => hotels.findById(ID)],
    ["hotel.findByIdWithReviewNotes", () => hotels.findByIdWithReviewNotes(ID)],
    [
        "hotel.listByManager",
        () => hotels.listByManager(ID, { skip: 10, take: 20 }),
    ],
    ["hotel.countByManager", () => hotels.countByManager(ID)],
    ["hotelManager.exists", () => hotelManagers.exists(ID, ID)],
    ["hotelManager.create", () => hotelManagers.create(ID, ID)],
    ["hotelManager.delete", () => hotelManagers.delete(ID, ID)],
    [
        "hotel.listForReview with a status",
        () =>
            hotels.listForReview({
                status: "UNDER_REVIEW",
                skip: 10,
                take: 20,
            }),
    ],
    ["hotel.listForReview without a status", () => hotels.listForReview({})],
    [
        "hotel.listForReview with the last block note",
        () =>
            hotels.listForReview({
                status: "BLOCKED",
                skip: 0,
                take: 20,
                includeLastBlockNote: true,
            }),
    ],
    [
        "hotel.countForReview with a status",
        () => hotels.countForReview({ status: "UNDER_REVIEW" }),
    ],
    ["hotel.countForReview without a status", () => hotels.countForReview({})],
    [
        "hotel.updateFieldsIfStatus",
        () =>
            hotels.updateFieldsIfStatus(ID, "DRAFT", {
                name: "Novo nome",
                cnpj: "12ABC34501DE35",
                description: undefined,
            }),
    ],
    [
        "hotel.updateStatusIfCurrent",
        () => hotels.updateStatusIfCurrent(ID, "UNDER_REVIEW", "PUBLISHED"),
    ],
    [
        "hotelReviewNote.create",
        () =>
            reviewNotes.create({
                hotelId: ID,
                adminUserId: ID,
                fromStatus: "UNDER_REVIEW",
                toStatus: "DRAFT",
                notes: "Corrigir o CNPJ.",
            }),
    ],
    ["auditLog.create", () => auditLogs.create(AUDIT_ENTRY)],
    [
        "auditLog.listForAdmin with every filter",
        () =>
            auditLogs.listForAdmin({
                userId: ID,
                action: "BLOCK",
                entityType: "HOTEL",
                entityId: ID,
                result: "SUCCESS",
                requestId: "req-123",
                createdFrom: new Date("2026-12-01T03:00:00.000Z"),
                createdBefore: new Date("2026-12-02T03:00:00.000Z"),
                skip: 0,
                take: 20,
            }),
    ],
    ["auditLog.listForAdmin without filters", () => auditLogs.listForAdmin()],
    [
        "auditLog.countForAdmin with an open-ended period",
        () =>
            auditLogs.countForAdmin({
                entityType: "RESERVATION",
                createdFrom: new Date("2026-12-01T03:00:00.000Z"),
            }),
    ],
    [
        "auditLog.create without snapshots, user or context",
        () =>
            auditLogs.create({
                userId: null,
                action: "CREATE",
                entityType: "HOTEL",
                entityId: ID,
                beforeData: null,
                afterData: undefined,
                reason: null,
                result: "SUCCESS",
                requestId: null,
                ipAddress: null,
                userAgent: null,
            }),
    ],
    ["hotelUnit.create", () => units.create(NEW_UNIT)],
    ["hotelUnit.findById", () => units.findById(ID)],
    ["hotelUnit.findByIdWithHotel", () => units.findByIdWithHotel(ID)],
    [
        "hotelUnit.listByHotel",
        () => units.listByHotel(ID, { skip: 10, take: 20 }),
    ],
    ["hotelUnit.listIdsByHotel", () => units.listIdsByHotel(ID)],
    ["hotelUnit.countByHotel", () => units.countByHotel(ID)],
    [
        "hotelUnit.updateFields",
        () =>
            units.updateFields(ID, {
                name: "Novo nome",
                checkInTime: new Date("1970-01-01T15:00:00.000Z"),
                overbookingPercentage: 0,
                isActive: false,
                updatedAt: new Date(),
            }),
    ],
    ["address.update", () => units.replaceAddress(ID, NEW_UNIT.address)],
    [
        "address.update of some fields",
        () =>
            units.updateAddressFields(ID, {
                latitude: "-23.561414",
                longitude: "-46.655881",
            }),
    ],
    [
        "address.updateMany coordinates if the address matches",
        () =>
            units.updateCoordinatesIfAddressMatches(ID, NEW_UNIT.address, {
                latitude: "-23.561414",
                longitude: "-46.655881",
            }),
    ],
    ["unitPhone.deleteMany", () => units.replacePhones(ID, ["11912345678"])],
    ["roomType.create", () => roomTypes.create(NEW_ROOM_TYPE)],
    ["roomType.findById", () => roomTypes.findById(ID)],
    ["roomType.findByIdWithHotel", () => roomTypes.findByIdWithHotel(ID)],
    [
        "roomType.listByHotel",
        () => roomTypes.listByHotel(ID, { skip: 10, take: 20 }),
    ],
    ["roomType.countByHotel", () => roomTypes.countByHotel(ID)],
    [
        "roomType.updateFields",
        () =>
            roomTypes.updateFields(ID, {
                name: "Suíte",
                areaM2: "40.00",
                defaultPrice: "400.00",
                isActive: false,
                updatedAt: new Date(),
            }),
    ],
    [
        "bedConfiguration.deleteMany",
        () => roomTypes.replaceBeds(ID, [{ bedType: "QUEEN", quantity: 2 }]),
    ],
    [
        "room.count (room type references)",
        () => roomTypes.hasRoomReferences(ID),
    ],
    ["bedConfiguration.deleteMany (delete)", () => roomTypes.deleteById(ID)],
    ["room.create", () => rooms.create(NEW_ROOM)],
    [
        "room.create without price",
        () => rooms.create({ ...NEW_ROOM, price: undefined }),
    ],
    ["room.findByIdWithAccess", () => rooms.findByIdWithAccess(ID)],
    ["room.listByUnit", () => rooms.listByUnit(ID, { skip: 10, take: 20 })],
    ["room.countByUnit", () => rooms.countByUnit(ID)],
    [
        "room.updateFields",
        () =>
            rooms.updateFields(ID, {
                number: "102",
                floor: 2,
                status: "MAINTENANCE",
                isAccessible: true,
                administrativeNotes: "Pintura.",
                isActive: false,
                updatedAt: new Date(),
            }),
    ],
    [
        "roomTypeHistory.updateMany",
        () => rooms.changeRoomType(ID, ID, new Date()),
    ],
    [
        "roomPriceHistory.updateMany",
        () => rooms.changePrice(ID, "310.00", new Date()),
    ],
    ["roomPriceHistory.count", () => rooms.hasHistory(ID)],
    ["roomTypeHistory.deleteMany", () => rooms.deleteById(ID)],
    [
        "roomPricePeriod.create",
        () =>
            roomPricePeriods.create({
                roomId: ID,
                startDate: new Date("2026-12-20T00:00:00.000Z"),
                endDate: new Date("2026-12-31T00:00:00.000Z"),
                price: "450.00",
            }),
    ],
    [
        "roomPricePeriod.findUnique (with access)",
        () => roomPricePeriods.findByIdWithAccess(ID),
    ],
    ["roomPricePeriod.findMany", () => roomPricePeriods.listByRoom(ID)],
    [
        "roomPricePeriod.findFirst (overlapping)",
        () =>
            roomPricePeriods.findOverlapping(ID, {
                startDate: new Date("2026-12-20T00:00:00.000Z"),
                endDate: new Date("2026-12-31T00:00:00.000Z"),
                excludeId: ID,
            }),
    ],
    [
        "roomPricePeriod.update",
        () =>
            roomPricePeriods.updateFields(ID, {
                startDate: new Date("2026-12-21T00:00:00.000Z"),
                endDate: new Date("2026-12-30T00:00:00.000Z"),
                price: "480.00",
                updatedAt: new Date(),
            }),
    ],
    ["roomPricePeriod.delete", () => roomPricePeriods.deleteById(ID)],
    [
        "amenity.create",
        () => amenities.create({ createdByUserId: ID, name: "Piscina" }),
    ],
    [
        "amenity.findMany (available)",
        () => amenities.listAvailableTo(ID, { skip: 10, take: 20 }),
    ],
    ["amenity.count (available)", () => amenities.countAvailableTo(ID)],
    ["amenity.findMany (active global)", () => amenities.listActiveGlobal()],
    [
        "amenity.findMany (by ids)",
        () => amenities.findIdsAvailableTo([ID], [ID]),
    ],
    ["amenity.findFirst", () => amenities.existsVisibleByName("Piscina", ID)],
    ["hotelAmenity.findMany", () => amenities.listAssociated("hotel", ID)],
    ["unitAmenity.findMany", () => amenities.listAssociated("unit", ID)],
    [
        "roomTypeAmenity.findMany",
        () => amenities.listAssociated("roomType", ID),
    ],
    ["roomAmenity.findMany", () => amenities.listAssociated("room", ID)],
    [
        "hotelAmenity.deleteMany",
        () => amenities.replaceAssociations("hotel", ID, [ID]),
    ],
    [
        "unitAmenity.deleteMany",
        () => amenities.replaceAssociations("unit", ID, [ID]),
    ],
    [
        "roomTypeAmenity.deleteMany",
        () => amenities.replaceAssociations("roomType", ID, [ID]),
    ],
    [
        "roomAmenity.deleteMany",
        () => amenities.replaceAssociations("room", ID, [ID]),
    ],
    ["acceptanceType.findMany", () => acceptances.listTypes()],
    ["hotelAcceptance.findMany", () => acceptances.listByHotel(ID)],
    [
        "hotelAcceptance.deleteMany",
        () =>
            acceptances.replaceAll(ID, [
                {
                    acceptanceTypeId: ID,
                    customLabel: null,
                    isAllowed: true,
                    details: null,
                },
            ]),
    ],
    [
        "hotelPolicy.create",
        () =>
            policies.create({
                hotelId: ID,
                type: "PARKING",
                title: "Estacionamento",
                description: "Gratuito.",
            }),
    ],
    ["hotelPolicy.findUnique", () => policies.findByIdWithHotel(ID)],
    ["hotelPolicy.findMany", () => policies.listByHotel(ID)],
    [
        "hotelPolicy.update",
        () =>
            policies.updateFields(ID, {
                type: "OTHER",
                title: "Novo",
                description: "Texto.",
                isActive: false,
                updatedAt: new Date(),
            }),
    ],
    [
        "systemSetting.findUnique",
        () => systemSettings.findByKey("MAX_OVERBOOKING_PERCENT"),
    ],
    [
        "passwordResetToken.create",
        () =>
            passwordResetTokens.create({
                userId: ID,
                tokenHash: "a".repeat(64),
                expiresAt: new Date(),
            }),
    ],
    [
        "passwordResetToken.findUnique by token hash",
        () => passwordResetTokens.findByTokenHash("a".repeat(64)),
    ],
    [
        "passwordResetToken.updateMany marking one active token as used",
        () =>
            passwordResetTokens.markUsedIfActive({
                id: ID,
                usedAt: new Date(),
            }),
    ],
    [
        "passwordResetToken.updateMany invalidating the active tokens of a user",
        () =>
            passwordResetTokens.invalidateActiveByUser({
                userId: ID,
                usedAt: new Date(),
            }),
    ],
    [
        "user.update of the password hash",
        () => users.update(ID, { passwordHash: "hash" }),
    ],
    ["user.findAdminViewById", () => users.findAdminViewById(ID)],
    [
        "user.listForAdmin with role and search",
        () =>
            users.listForAdmin({
                role: "MANAGER",
                q: "maria",
                skip: 0,
                take: 20,
            }),
    ],
    ["user.listForAdmin without filters", () => users.listForAdmin({})],
    [
        "user.listActiveIds by role",
        () => users.listActiveIds({ role: "ADMIN" }),
    ],
    ["user.listActiveIds by ids", () => users.listActiveIds({ ids: [ID] })],
    [
        "user.countForAdmin with role and search",
        () => users.countForAdmin({ role: "CUSTOMER", q: "silva" }),
    ],
    [
        "user.updateActiveIfCurrent",
        () => users.updateActiveIfCurrent(ID, true, false),
    ],
    [
        "hotelImage.findUnique by Cloudinary public id",
        () =>
            mediaReferences.isPublicIdReferenced("HOTEL", `hotels/${ID}/${ID}`),
    ],
    [
        "unitImage.findUnique by Cloudinary public id",
        () => mediaReferences.isPublicIdReferenced("UNIT", `units/${ID}/${ID}`),
    ],
    [
        "roomTypeImage.findUnique by Cloudinary public id",
        () =>
            mediaReferences.isPublicIdReferenced(
                "ROOM_TYPE",
                `room-types/${ID}/${ID}`,
            ),
    ],
    [
        "reviewMedia.findMany by Cloudinary public ids",
        () =>
            mediaReferences.listReferencedPublicIds("REVIEW", [
                `reviews/${ID}/${ID}`,
            ]),
    ],
    ["hotel.lockForUpdate", () => hotels.lockForUpdate(ID, prisma)],
    ["hotelImage.listByOwner", () => hotelImages.listByOwner(ID)],
    ["hotelImage.findById", () => hotelImages.findById(ID)],
    ["hotelImage.create", () => hotelImages.create(NEW_HOTEL_IMAGE)],
    [
        "hotelImage.updateFields",
        () => hotelImages.updateFields(ID, { position: 2, isCover: true }),
    ],
    ["hotelImage.clearCover", () => hotelImages.clearCover(ID)],
    ["hotelImage.delete", () => hotelImages.delete(ID)],
    ["unitImage.listByOwner", () => unitImages.listByOwner(ID)],
    ["unitImage.findById", () => unitImages.findById(ID)],
    [
        "unitImage.create",
        () =>
            unitImages.create({
                ...NEW_HOTEL_IMAGE,
                hotelId: undefined,
                unitId: ID,
                cloudinaryPublicId: `units/${ID}/${ID}`,
            }),
    ],
    [
        "unitImage.updateFields",
        () => unitImages.updateFields(ID, { position: 2, isCover: true }),
    ],
    ["unitImage.clearCover", () => unitImages.clearCover(ID)],
    ["unitImage.delete", () => unitImages.delete(ID)],
    ["roomTypeImage.listByOwner", () => roomTypeImages.listByOwner(ID)],
    ["roomTypeImage.findById", () => roomTypeImages.findById(ID)],
    [
        "roomTypeImage.create",
        () =>
            roomTypeImages.create({
                ...NEW_HOTEL_IMAGE,
                hotelId: undefined,
                isCover: undefined,
                roomTypeId: ID,
                cloudinaryPublicId: `room-types/${ID}/${ID}`,
            }),
    ],
    [
        "roomTypeImage.updateFields",
        () => roomTypeImages.updateFields(ID, { position: 2 }),
    ],
    ["roomTypeImage.delete", () => roomTypeImages.delete(ID)],
    [
        "publicCatalog.findPublishedHotel",
        () => publicCatalog.findPublishedHotel(ID),
    ],
    [
        "publicCatalog.findPublishedHotelId",
        () => publicCatalog.findPublishedHotelId(ID),
    ],
    [
        "publicCatalog.findPublishedUnit",
        () => publicCatalog.findPublishedUnit(ID),
    ],
    [
        "publicCatalog.findPublishedRoom",
        () => publicCatalog.findPublishedRoom(ID),
    ],
    ["availability.findPublicUnit", () => availability.findPublicUnit(ID)],
    ["availability.findPublicRooms", () => availability.findPublicRooms([ID])],
    [
        "availability.findUnavailableRoomIds by unit",
        () =>
            availability.findUnavailableRoomIds(
                { unitId: ID },
                STAY,
                AVAILABILITY_OPTIONS,
            ),
    ],
    [
        "availability.findUnavailableRoomIds by hotel",
        () =>
            availability.findUnavailableRoomIds(
                { hotelId: ID },
                STAY,
                AVAILABILITY_OPTIONS,
            ),
    ],
    [
        "availability.findUnavailableRoomIds by rooms excluding a reservation",
        () =>
            availability.findUnavailableRoomIds({ roomIds: [ID] }, STAY, {
                ...AVAILABILITY_OPTIONS,
                excludeReservationId: ID,
            }),
    ],
    [
        "availability.findAvailableRooms",
        () =>
            availability.findAvailableRooms(
                { unitId: ID, guests: 2 },
                STAY,
                AVAILABILITY_OPTIONS,
            ),
    ],
    ["availability.lockRooms", () => availability.lockRooms([ID], prisma)],
    ["overbooking.lockUnit", () => overbooking.lockUnit(ID, prisma)],
    [
        "overbooking.findUnitCapacity",
        () => overbooking.findUnitCapacity(ID, STAY),
    ],
    [
        "overbooking.findOccupyingStays",
        () =>
            overbooking.findOccupyingStays(ID, STAY, {
                ...AVAILABILITY_OPTIONS,
                excludeReservationId: ID,
            }),
    ],
    [
        "searchMetrics.findPublicUnitIds",
        () => searchMetrics.findPublicUnitIds([ID]),
    ],
    [
        "searchMetrics.findSearchOwnerId",
        () => searchMetrics.findSearchOwnerId(ID),
    ],
    [
        "searchMetrics.createImpressions",
        () =>
            searchMetrics.createImpressions([
                { unitId: ID, userId: null, searchId: null },
            ]),
    ],
    [
        "searchMetrics.createClick",
        () =>
            searchMetrics.createClick({
                unitId: ID,
                userId: ID,
                searchId: ID,
            }),
    ],
    ["searchHistory.findByUser", () => searchHistory.findByUser(ID)],
    [
        "searchHistory.findByUser with take",
        () => searchHistory.findByUser(ID, { take: 10 }),
    ],
    [
        "searchHistory.create",
        () =>
            searchHistory.create({
                userId: ID,
                destination: "Gramado, RS",
                checkIn: new Date("2027-03-10T00:00:00.000Z"),
                checkOut: new Date("2027-03-12T00:00:00.000Z"),
                guests: 2,
                filters: {},
            }),
    ],
    ["searchHistory.detachMetrics", () => searchHistory.detachMetrics([ID])],
    ["searchHistory.deleteMany", () => searchHistory.deleteMany([ID])],
    [
        "search.countImpressionsByUnit",
        () => search.countImpressionsByUnit([ID]),
    ],
    ["search.countClicksByUnit", () => search.countClicksByUnit([ID])],
    ["search.countFavoritesByHotel", () => search.countFavoritesByHotel([ID])],
    ["search.countFavoritesByRoom", () => search.countFavoritesByRoom([ID])],
    [
        "search.countCompletedStaysByRoom",
        () => search.countCompletedStaysByRoom([ID]),
    ],
    ["home.countCompletedStaysByRoom", () => home.countCompletedStaysByRoom()],
    ["home.findRoomCities", () => home.findRoomCities([ID])],
    [
        "managerDashboard.groupRoomsByStatus",
        () => managerDashboard.groupRoomsByStatus(DASHBOARD_SCOPE, STAY),
    ],
    [
        "managerDashboard.groupRoomsByStatus without filters",
        () => managerDashboard.groupRoomsByStatus({ userId: ID }, STAY),
    ],
    [
        "managerDashboard.listAnalyticsRooms",
        () => managerDashboard.listAnalyticsRooms(DASHBOARD_SCOPE, STAY),
    ],
    [
        "managerDashboard.countReservations",
        () =>
            managerDashboard.countReservations(DASHBOARD_SCOPE, STAY, [
                "CONFIRMED",
                "COMPLETED",
            ]),
    ],
    [
        "managerDashboard.countPendingPayments",
        () =>
            managerDashboard.countPendingPayments(
                DASHBOARD_SCOPE,
                STAY,
                AVAILABILITY_OPTIONS.now,
            ),
    ],
    [
        "managerDashboard.countCheckIns",
        () => managerDashboard.countCheckIns(DASHBOARD_SCOPE, STAY.checkIn),
    ],
    [
        "managerDashboard.groupTopRooms",
        () => managerDashboard.groupTopRooms(DASHBOARD_SCOPE, STAY),
    ],
    [
        "managerDashboard.findRoomLabels",
        () => managerDashboard.findRoomLabels([ID]),
    ],
    [
        "managerDashboard.summarizeReviews",
        () => managerDashboard.summarizeReviews(DASHBOARD_SCOPE),
    ],
    [
        "reviews.findReservationRoomForReview",
        () => reviews.findReservationRoomForReview(ID),
    ],
    [
        "reviews.create",
        () =>
            reviews.create({
                reservationRoomId: ID,
                userId: ID,
                overallScore: 5,
                comment: "Ótima estadia.",
                scores: [
                    { criterion: "CLEANLINESS", score: 5 },
                    { criterion: "LOCATION", score: 4 },
                    { criterion: "SERVICE", score: 5 },
                    { criterion: "COMFORT", score: 4 },
                    { criterion: "VALUE_FOR_MONEY", score: 3 },
                ],
            }),
    ],
    ["reviews.hide", () => reviews.hide(ID)],
    [
        "reviews.listVisibleByHotel",
        () => reviews.listVisibleByHotel(ID, { skip: 0, take: 20 }),
    ],
    ["reviews.countVisibleByHotel", () => reviews.countVisibleByHotel(ID)],
    [
        "reviews.listByHotelForManager",
        () => reviews.listByHotelForManager(ID, ID, { skip: 0, take: 20 }),
    ],
    ["reviews.countByHotel", () => reviews.countByHotel(ID)],
    ["reviews.averageScoresByHotel", () => reviews.averageScoresByHotel(ID)],
    ["reviews.summarizeByHotel", () => reviews.summarizeByHotel(ID)],
    ["reviews.listScoresByUnits", () => reviews.listScoresByUnits([ID])],
    ["reviewMedia.findReviewAuthor", () => reviewMedia.findReviewAuthor(ID)],
    ["reviewMedia.lockReview", () => reviewMedia.lockReview(ID, prisma)],
    ["reviewMedia.countByReview", () => reviewMedia.countByReview(ID)],
    [
        "reviewMedia.create a video",
        () =>
            reviewMedia.create({
                reviewId: ID,
                type: "VIDEO",
                cloudinaryPublicId: `reviews/${ID}/${ID}`,
                url: "https://res.cloudinary.com/demo/video/upload/a.mp4",
                format: "mp4",
                bytes: 2048,
                width: 1280,
                height: 720,
                durationSeconds: "9.50",
            }),
    ],
    [
        "reviewMedia.create a comment image",
        () =>
            reviewMedia.create({
                reviewId: ID,
                reviewCommentId: ID,
                type: "IMAGE",
                cloudinaryPublicId: `reviews/${ID}/${ID}`,
                url: "https://res.cloudinary.com/demo/image/upload/a.jpg",
                format: "jpg",
                bytes: 2048,
                width: 1600,
                height: 900,
                durationSeconds: null,
            }),
    ],
    [
        "reviewComments.createAuthorComment",
        () =>
            reviewComments.createAuthorComment({
                reviewId: ID,
                authorUserId: ID,
                content: "Voltei e gostei!",
            }),
    ],
    ["reviewReplies.findReviewHotel", () => reviewReplies.findReviewHotel(ID)],
    [
        "reviewReplies.findReplyForNotification",
        () => reviewReplies.findReplyForNotification(ID),
    ],
    ["reviewReplies.lockReview", () => reviewReplies.lockReview(ID, prisma)],
    ["reviewReplies.hasManagerReply", () => reviewReplies.hasManagerReply(ID)],
    [
        "reviewReplies.create",
        () =>
            reviewReplies.create({
                reviewId: ID,
                authorUserId: ID,
                content: "Obrigado pela visita!",
            }),
    ],
    [
        "notifications.listForUser",
        () =>
            notifications.listForUser(ID, {
                unreadOnly: true,
                skip: 0,
                take: 20,
            }),
    ],
    ["notifications.countForUser", () => notifications.countForUser(ID, true)],
    ["notifications.findForUser", () => notifications.findForUser(ID, ID)],
    ["notifications.markAsRead", () => notifications.markAsRead(ID, ID)],
    ["notifications.markAllAsRead", () => notifications.markAllAsRead(ID)],
    [
        "notifications.listExistingIds",
        () => notifications.listExistingIds([ID]),
    ],
    [
        "notifications.createManyIfAbsent",
        () =>
            notifications.createManyIfAbsent([
                {
                    id: ID,
                    userId: ID,
                    type: "HOTEL_APPROVED",
                    title: "Hotel aprovado",
                    message: "O hotel Hotel Mar foi aprovado e publicado.",
                    metadata: { hotelId: ID },
                },
            ]),
    ],
    ["reservations.findForPayment", () => reservations.findForPayment(ID)],
    [
        "promotions.create",
        () =>
            promotions.create({
                createdByUserId: ID,
                name: "Semana do mar",
                discountType: "PERCENTAGE",
                discountValue: "10.00",
                validFrom: STAY.checkIn,
                validUntil: STAY.checkOut,
                stayFrom: STAY.checkIn,
                stayUntil: STAY.checkOut,
                minimumNights: 1,
                minimumSubtotalAmount: null,
                usageLimit: null,
                isActive: true,
                targets: PROMOTION_TARGETS,
            }),
    ],
    ["promotions.findById", () => promotions.findById(ID)],
    [
        "promotions.update",
        () =>
            promotions.update(ID, {
                isActive: false,
                targets: PROMOTION_TARGETS,
            }),
    ],
    [
        "promotions.listManaged",
        () =>
            promotions.listManaged(
                { userId: ID, hotelId: ID },
                { skip: 0, take: 20 },
            ),
    ],
    ["promotions.countManaged", () => promotions.countManaged({ userId: ID })],
    ["promotions.findTargets", () => promotions.findTargets(PROMOTION_TARGETS)],
    ["payments.listOpen", () => payments.listOpen(ID)],
    ["payments.findByIntentId", () => payments.findByIntentId("pi_test")],
    ["payments.markPaidIfUnpaid", () => payments.markPaidIfUnpaid(ID)],
    [
        "refunds.createRequested",
        () =>
            refunds.createRequested([
                { paymentId: ID, reservationRoomId: ID, amount: "1100.00" },
            ]),
    ],
    ["refunds.findForProcessing", () => refunds.findForProcessing(ID)],
    ["refunds.markProcessingIfOpen", () => refunds.markProcessingIfOpen(ID)],
    [
        "refunds.markCompletedIfOpen",
        () => refunds.markCompletedIfOpen(ID, "re_test"),
    ],
    ["refunds.markFailedIfOpen", () => refunds.markFailedIfOpen(ID)],
    [
        "refunds.listRequestedIds",
        () =>
            refunds.listRequestedIds({
                createdBefore: STAY.checkIn,
                take: 100,
            }),
    ],
    ["payments.listPaidWithRefunds", () => payments.listPaidWithRefunds(ID)],
    [
        "stripeWebhookEvents.createProcessed",
        () =>
            stripeWebhookEvents.createProcessed({
                stripeEventId: "evt_test",
                type: "payment_intent.succeeded",
                payload: { id: "evt_test" },
                processedAt: STAY.checkIn,
            }),
    ],
    [
        "payments.createPending",
        () =>
            payments.createPending({
                reservationId: ID,
                method: "CREDIT_CARD",
                installments: 1,
                amount: "1100.00",
            }),
    ],
    [
        "payments.attachIntentIfPending",
        () => payments.attachIntentIfPending(ID, "pi_test"),
    ],
    [
        "payments.markCancelledIfPending",
        () => payments.markCancelledIfPending(ID),
    ],
    ["payments.markFailedIfPending", () => payments.markFailedIfPending(ID)],
    ["emailDeliveries.findState", () => emailDeliveries.findState(ID)],
    [
        "emailDeliveries.startAttempt",
        () =>
            emailDeliveries.startAttempt({
                id: ID,
                userId: ID,
                notificationId: ID,
                recipient: "ana@example.com",
                subject: "Assunto",
                attemptCount: 1,
            }),
    ],
    [
        "emailDeliveries.markSent",
        () =>
            emailDeliveries.markSent(ID, new Date("2026-12-09T12:00:00.000Z")),
    ],
    [
        "emailDeliveries.recordFailure",
        () =>
            emailDeliveries.recordFailure(ID, {
                status: "FAILED",
                lastError: "Error: SMTP down",
            }),
    ],
    ["jobExecutions.findState", () => jobExecutions.findState(ID)],
    [
        "jobExecutions.createProcessing",
        () =>
            jobExecutions.createProcessing({
                id: ID,
                type: "email.send",
                attempts: 1,
                payload: { template: "WELCOME" },
                correlationId: "req-shape",
                scheduledAt: new Date("2026-12-09T12:00:00.000Z"),
            }),
    ],
    ["jobExecutions.markProcessing", () => jobExecutions.markProcessing(ID, 1)],
    [
        "jobExecutions.markCompleted",
        () =>
            jobExecutions.markCompleted(
                ID,
                1,
                new Date("2026-12-09T12:00:00.000Z"),
            ),
    ],
    [
        "jobExecutions.markRetryScheduled",
        () =>
            jobExecutions.markRetryScheduled(ID, 1, {
                lastError: "Error: SMTP down",
                scheduledAt: new Date("2026-12-09T12:30:00.000Z"),
            }),
    ],
    [
        "jobExecutions.markDeadLettered",
        () =>
            jobExecutions.markDeadLettered(ID, 1, {
                lastError: "Error: SMTP down",
            }),
    ],
    [
        "jobExecutions.listForAdmin",
        () =>
            jobExecutions.listForAdmin({
                status: "DEAD_LETTERED",
                type: "email.send",
                skip: 0,
                take: 20,
            }),
    ],
    [
        "jobExecutions.countForAdmin",
        () => jobExecutions.countForAdmin({ status: "RETRY_SCHEDULED" }),
    ],
    ["jobExecutions.findForAdmin", () => jobExecutions.findForAdmin(ID)],
    [
        "jobExecutions.requeueIfDeadLettered",
        () =>
            jobExecutions.requeueIfDeadLettered(
                ID,
                new Date("2026-12-09T12:00:00.000Z"),
            ),
    ],
    [
        "jobExecutions.restoreDeadLettered",
        () => jobExecutions.restoreDeadLettered(ID, 3),
    ],
    ["reviewReports.hasReportBy", () => reviewReports.hasReportBy(ID, ID)],
    [
        "reviewReports.create",
        () =>
            reviewReports.create({
                reviewId: ID,
                reportedByUserId: ID,
                reason: "Conteúdo ofensivo.",
            }),
    ],
    [
        "reviewReports.listForAdmin",
        () =>
            reviewReports.listForAdmin({
                status: "PENDING",
                skip: 0,
                take: 20,
            }),
    ],
    [
        "reviewReports.countForAdmin",
        () => reviewReports.countForAdmin({ status: "ACCEPTED" }),
    ],
    [
        "reviewReports.findAdminViewById",
        () => reviewReports.findAdminViewById(ID),
    ],
    ["reviewReports.findById", () => reviewReports.findById(ID)],
    [
        "reviewReports.resolveIfPending",
        () =>
            reviewReports.resolveIfPending(ID, {
                status: "REJECTED",
                reviewedByUserId: ID,
                reviewedAt: STAY.checkIn,
            }),
    ],
    [
        "reviewReports.resolvePendingByReview",
        () =>
            reviewReports.resolvePendingByReview(ID, {
                status: "ACCEPTED",
                reviewedByUserId: ID,
                reviewedAt: STAY.checkIn,
            }),
    ],
    ["favoriteHotelLists.listByUser", () => favoriteHotelLists.listByUser(ID)],
    [
        "favoriteHotelLists.create",
        () => favoriteHotelLists.create({ userId: ID, name: "Viagens" }),
    ],
    [
        "favoriteHotelLists.findByIdForUser",
        () => favoriteHotelLists.findByIdForUser(ID, ID),
    ],
    [
        "favoriteHotelLists.findPublishedHotel",
        () => favoriteHotelLists.findPublishedHotel(ID),
    ],
    [
        "favoriteHotelLists.createItem",
        () => favoriteHotelLists.createItem({ listId: ID, hotelId: ID }),
    ],
    [
        "favoriteHotelLists.findItemInList",
        () => favoriteHotelLists.findItemInList(ID, ID),
    ],
    [
        "favoriteHotelLists.deleteItemInList",
        () => favoriteHotelLists.deleteItemInList(ID, ID),
    ],
    ["favoriteRoomLists.listByUser", () => favoriteRoomLists.listByUser(ID)],
    [
        "favoriteRoomLists.create",
        () => favoriteRoomLists.create({ userId: ID, name: "Viagens" }),
    ],
    [
        "favoriteRoomLists.findByIdForUser",
        () => favoriteRoomLists.findByIdForUser(ID, ID),
    ],
    [
        "favoriteRoomLists.findPublicRoom",
        () => favoriteRoomLists.findPublicRoom(ID),
    ],
    [
        "favoriteRoomLists.createItem",
        () => favoriteRoomLists.createItem({ listId: ID, roomId: ID }),
    ],
    [
        "favoriteRoomLists.findItemInList",
        () => favoriteRoomLists.findItemInList(ID, ID),
    ],
    [
        "favoriteRoomLists.deleteItemInList",
        () => favoriteRoomLists.deleteItemInList(ID, ID),
    ],
    [
        "reviewMedia.findUnique by Cloudinary public id",
        () =>
            mediaReferences.isPublicIdReferenced(
                "REVIEW",
                `reviews/${ID}/${ID}`,
            ),
    ],
    [
        "managerDashboard.listSoldNights",
        () => managerDashboard.listSoldNights(DASHBOARD_SCOPE, STAY),
    ],
    [
        "managerDashboard.findUnitCapacities",
        () => managerDashboard.findUnitCapacities(DASHBOARD_SCOPE, STAY),
    ],
    [
        "adminDashboard.groupNewUsersByRole",
        () => adminDashboard.groupNewUsersByRole(STAY.checkIn),
    ],
    [
        "adminDashboard.groupHotelsByStatus",
        () => adminDashboard.groupHotelsByStatus(),
    ],
    [
        "adminDashboard.countPendingReviewReports",
        () => adminDashboard.countPendingReviewReports(),
    ],
    [
        "adminDashboard.listSoldNights",
        () => adminDashboard.listSoldNights(STAY),
    ],
    [
        "adminDashboard.listAnalyticsHotels",
        () => adminDashboard.listAnalyticsHotels(),
    ],
    [
        "adminDashboard.listAnalyticsItems",
        () => adminDashboard.listAnalyticsItems(STAY),
    ],
    [
        "adminDashboard.listUnitCapacities",
        () => adminDashboard.listUnitCapacities(STAY),
    ],
    [
        "adminDashboard.findUnitCapacities",
        () => adminDashboard.findUnitCapacities([ID], STAY),
    ],
    [
        "analyticsAggregation.listHotels",
        () => analyticsAggregation.listHotels(),
    ],
    [
        "analyticsAggregation.listRoomTypes",
        () => analyticsAggregation.listRoomTypes(),
    ],
    [
        "analyticsAggregation.listCapacityUnits",
        () => analyticsAggregation.listCapacityUnits(STAY.checkIn),
    ],
    [
        "analyticsAggregation.listReservationItems",
        () => analyticsAggregation.listReservationItems(STAY.checkIn),
    ],
    [
        "analyticsAggregation.listSoldNights",
        () => analyticsAggregation.listSoldNights(STAY.checkIn),
    ],
    [
        "analyticsAggregation.listCompletedRefunds",
        () => analyticsAggregation.listCompletedRefunds(STAY.checkIn),
    ],
    [
        "analyticsAggregation.hasMetricsForDate",
        () => analyticsAggregation.hasMetricsForDate(STAY.checkIn),
    ],
    [
        "analyticsAggregation.upsertDailyMetrics",
        () =>
            analyticsAggregation.upsertDailyMetrics(STAY.checkIn, [
                {
                    scopeKey: "platform",
                    hotelId: null,
                    unitId: null,
                    roomTypeId: null,
                    grossRevenue: "0.00",
                    netRevenue: "0.00",
                    platformCommission: "0.00",
                    serviceFeeRevenue: "0.00",
                    refundsAmount: "0.00",
                    reservationsCount: 0,
                    cancellationsCount: 0,
                    noShowCount: 0,
                    completedStays: 0,
                    occupancyRate: "0.00",
                },
            ]),
    ],
    [
        "search.findCandidateUnits without filters or dates",
        () => search.findCandidateUnits({}, null),
    ],
    [
        "search.findCandidateUnits with every filter and dates",
        () =>
            search.findCandidateUnits(
                {
                    q: "Mar",
                    city: "Santos",
                    state: "SP",
                    neighborhood: "Gonzaga",
                    amenityIds: [ID],
                    acceptsPets: true,
                    accessible: true,
                    bedTypes: ["DOUBLE"],
                    minArea: "20.00",
                    maxArea: "40.00",
                    bounds: {
                        minLatitude: -24.1,
                        maxLatitude: -23.8,
                        minLongitude: -46.5,
                        maxLongitude: -46.2,
                    },
                },
                { range: STAY, now: AVAILABILITY_OPTIONS.now },
            ),
    ],
    [
        "blocks.unitBlocks.create",
        () =>
            blocks.unitBlocks.create({
                unitId: ID,
                startAt: STAY.checkIn,
                endAt: STAY.checkOut,
                reason: "Manutenção",
                createdByUserId: ID,
            }),
    ],
    [
        "blocks.unitBlocks.list",
        () => blocks.unitBlocks.list(ID, { skip: 0, take: 20 }),
    ],
    ["blocks.unitBlocks.count", () => blocks.unitBlocks.count(ID)],
    [
        "blocks.unitBlocks.findByIdWithAccess",
        () => blocks.unitBlocks.findByIdWithAccess(ID),
    ],
    [
        "blocks.unitBlocks.findOverlapping",
        () => blocks.unitBlocks.findOverlapping(ID, STAY),
    ],
    [
        "blocks.unitBlocks.updateEnd",
        () => blocks.unitBlocks.updateEnd(ID, STAY.checkOut),
    ],
    ["blocks.unitBlocks.deleteById", () => blocks.unitBlocks.deleteById(ID)],
    [
        "blocks.roomBlocks.create",
        () =>
            blocks.roomBlocks.create({
                roomId: ID,
                startAt: STAY.checkIn,
                endAt: STAY.checkOut,
                reason: "Manutenção",
                createdByUserId: ID,
            }),
    ],
    [
        "blocks.roomBlocks.list",
        () => blocks.roomBlocks.list(ID, { skip: 0, take: 20 }),
    ],
    ["blocks.roomBlocks.count", () => blocks.roomBlocks.count(ID)],
    [
        "blocks.roomBlocks.findByIdWithAccess",
        () => blocks.roomBlocks.findByIdWithAccess(ID),
    ],
    [
        "blocks.roomBlocks.findOverlapping",
        () => blocks.roomBlocks.findOverlapping(ID, STAY),
    ],
    [
        "blocks.roomBlocks.updateEnd",
        () => blocks.roomBlocks.updateEnd(ID, STAY.checkOut),
    ],
    ["blocks.roomBlocks.deleteById", () => blocks.roomBlocks.deleteById(ID)],
    ["blocks.listRoomIdsByUnit", () => blocks.listRoomIdsByUnit(ID)],
    [
        "blocks.unitBlocks.listOverlapping",
        () => blocks.unitBlocks.listOverlapping([ID], STAY),
    ],
    [
        "blocks.roomBlocks.listOverlapping",
        () => blocks.roomBlocks.listOverlapping([ID], STAY),
    ],
    ["blocks.listCalendarRooms", () => blocks.listCalendarRooms(ID)],
    [
        "blocks.listOccupyingReservationRooms",
        () =>
            blocks.listOccupyingReservationRooms(
                ID,
                STAY,
                AVAILABILITY_OPTIONS.now,
            ),
    ],
    [
        "blocks.countOccupyingReservations by unit",
        () =>
            blocks.countOccupyingReservations(
                { unitId: ID },
                STAY,
                AVAILABILITY_OPTIONS.now,
            ),
    ],
    [
        "blocks.countOccupyingReservations by room",
        () =>
            blocks.countOccupyingReservations(
                { roomId: ID },
                STAY,
                AVAILABILITY_OPTIONS.now,
            ),
        "pricing.findRoomsForPricing",
        () => pricing.findRoomsForPricing([ID], STAY),
    ],
    [
        "reservations.findRoomsForBooking",
        () => reservations.findRoomsForBooking([ID]),
    ],
    ["reservations.findByHoldId", () => reservations.findByHoldId(ID, ID)],
    [
        "reservations.findByIdWithHotel",
        () => reservations.findByIdWithHotel(ID),
    ],
    [
        "reservations.lockForUpdate",
        () => reservations.lockForUpdate(ID, prisma),
    ],
    [
        "reservations.findForSettlement",
        () => reservations.findForSettlement(ID),
    ],
    [
        "reservations.listOverdueIds",
        () => reservations.listOverdueIds(STAY.checkIn, 100),
    ],
    [
        "reservations.listForCheckInReminder",
        () =>
            reservations.listForCheckInReminder({
                from: STAY.checkIn,
                to: STAY.checkOut,
            }),
    ],
    [
        "reservations.findForExpiration",
        () => reservations.findForExpiration(ID),
    ],
    [
        "reservations.cancelPendingRooms",
        () =>
            reservations.cancelPendingRooms({
                reservationId: ID,
                cancelledAt: STAY.checkIn,
                reason: "Prazo de pagamento expirado.",
            }),
    ],
    [
        "reservations.findForCancellation",
        () => reservations.findForCancellation(ID),
    ],
    [
        "reservationRoom.updateMany cancelling an active room",
        () =>
            reservations.cancelRoomIfActive({
                reservationRoomId: ID,
                cancelledAt: STAY.checkIn,
                reason: "Mudança de planos",
                cancelledByUserId: ID,
            }),
    ],
    ["reservations.findForChange", () => reservations.findForChange(ID)],
    [
        "reservations.findAuditSnapshot",
        () => reservations.findAuditSnapshot(ID),
    ],
    [
        "reservationRoom.updateMany cancelling the rooms of a change",
        () =>
            reservations.cancelRoomsForChange({
                reservationRoomIds: [ID],
                cancelledAt: STAY.checkIn,
                reason: "Alteração da reserva.",
                cancelledByUserId: ID,
            }),
    ],
    [
        "reservations.applyStayChange with new rooms",
        () =>
            reservations.applyStayChange(ID, {
                checkIn: STAY.checkIn,
                checkOut: STAY.checkOut,
                status: "PENDING_PAYMENT",
                subtotalAmount: "200.00",
                discountAmount: "0.00",
                grossAmount: "200.00",
                serviceFee: "20.00",
                platformCommission: "20.00",
                totalAmount: "220.00",
                holdExpiresAt: STAY.checkIn,
                rooms: {
                    create: [
                        {
                            roomId: ID,
                            roomTypeNameSnapshot: "Standard",
                            roomNumberSnapshot: "101",
                            unitNameSnapshot: "Centro",
                            basePriceSnapshot: "100.00",
                            subtotalAmount: "200.00",
                            discountAmount: "0.00",
                            grossAmount: "200.00",
                            serviceFee: "20.00",
                            platformCommission: "20.00",
                            totalPrice: "220.00",
                            status: "PENDING_PAYMENT",
                            nights: {
                                create: [
                                    {
                                        stayDate: STAY.checkIn,
                                        appliedPrice: "100.00",
                                        priceSource: "ROOM_TYPE",
                                    },
                                ],
                            },
                            guests: {
                                create: [
                                    {
                                        fullName: "Ana Souza",
                                        cpf: "52998224725",
                                        birthDate: STAY.checkIn,
                                    },
                                ],
                            },
                        },
                    ],
                },
            }),
    ],
    [
        "guest.updateMany marking the replaced guests",
        () =>
            reservations.replaceGuests({
                reservationRoomIds: [ID],
                guests: [],
                replacedAt: STAY.checkIn,
            }),
    ],
    [
        "guest.createMany with the new guests",
        () =>
            prisma.guest.createMany({
                data: [
                    {
                        reservationRoomId: ID,
                        fullName: "Ana Souza",
                        cpf: "52998224725",
                        birthDate: STAY.checkIn,
                    },
                ],
            }),
    ],
    [
        "reservations.findForStatusChange",
        () => reservations.findForStatusChange(ID),
    ],
    [
        "reservation.updateMany guarded by the current status",
        () => reservations.updateStatusIfCurrent(ID, "CONFIRMED", "NO_SHOW"),
    ],
    [
        "reservationRoom.updateMany moving the confirmed rooms",
        () => reservations.updateRoomsStatus(ID, "CONFIRMED", "COMPLETED"),
    ],
    [
        "reservations.updateStatus",
        () => reservations.updateStatus(ID, "PARTIALLY_CANCELLED"),
    ],
    [
        "reservations.listByUser with a status",
        () =>
            reservations.listByUser(
                ID,
                { status: "CONFIRMED" },
                { skip: 0, take: 20 },
            ),
    ],
    ...["upcoming", "past", "cancelled"].map((tab) => [
        `reservations.listByUser in the ${tab} tab`,
        () =>
            reservations.listByUser(
                ID,
                {
                    tab,
                    today: new Date("2026-12-06T00:00:00.000Z"),
                    now: new Date("2026-12-06T15:00:00.000Z"),
                },
                { skip: 0, take: 20 },
            ),
    ]),
    [
        "reservations.countByUser in the cancelled tab with a status",
        () =>
            reservations.countByUser(ID, {
                status: "PENDING_PAYMENT",
                tab: "cancelled",
                today: new Date("2026-12-06T00:00:00.000Z"),
                now: new Date("2026-12-06T15:00:00.000Z"),
            }),
    ],
    [
        "reservations.countByUser without filters",
        () => reservations.countByUser(ID, {}),
    ],
    [
        "reservations.listByHotel with unit, period and status",
        () =>
            reservations.listByHotel(
                ID,
                {
                    status: "CONFIRMED",
                    unitId: ID,
                    from: STAY.checkIn,
                    to: STAY.checkOut,
                },
                { skip: 0, take: 20 },
            ),
    ],
    [
        "reservations.countByHotel without filters",
        () => reservations.countByHotel(ID, {}),
    ],
    [
        "reservations.create with rooms, nights and guests",
        () =>
            reservations.create({
                userId: ID,
                holdId: ID,
                code: "ABCD2345",
                checkIn: STAY.checkIn,
                checkOut: STAY.checkOut,
                status: "PENDING_PAYMENT",
                subtotalAmount: "200.00",
                discountAmount: "0.00",
                grossAmount: "200.00",
                serviceFee: "20.00",
                platformCommission: "20.00",
                totalAmount: "220.00",
                holdExpiresAt: STAY.checkIn,
                rooms: {
                    create: [
                        {
                            roomId: ID,
                            roomTypeNameSnapshot: "Standard",
                            roomNumberSnapshot: "101",
                            unitNameSnapshot: "Centro",
                            basePriceSnapshot: "100.00",
                            subtotalAmount: "200.00",
                            discountAmount: "0.00",
                            grossAmount: "200.00",
                            serviceFee: "20.00",
                            platformCommission: "20.00",
                            totalPrice: "220.00",
                            status: "PENDING_PAYMENT",
                            nights: {
                                create: [
                                    {
                                        stayDate: STAY.checkIn,
                                        appliedPrice: "100.00",
                                        priceSource: "ROOM_TYPE",
                                    },
                                ],
                            },
                            guests: {
                                create: [
                                    {
                                        fullName: "Ana Souza",
                                        cpf: "52998224725",
                                        birthDate: STAY.checkIn,
                                    },
                                ],
                            },
                        },
                    ],
                },
            }),
    ],
    [
        "$transaction with a callback",
        () =>
            transactions.run((client) =>
                client.hotel.findUnique({ where: { id: ID } }),
            ),
    ],
    [
        "promotions.listApplicable",
        () =>
            promotions.listApplicable({
                targetIds: {
                    hotelIds: [ID],
                    unitIds: [ID],
                    roomTypeIds: [ID],
                    roomIds: [ID],
                },
                today: STAY.checkIn,
                firstNight: STAY.checkIn,
                lastNight: STAY.checkOut,
            }),
    ],
    [
        "jobExecutions.groupByTypeAndStatus",
        () => jobExecutions.groupByTypeAndStatus(),
    ],
    ["payments.groupByStatus", () => payments.groupByStatus()],
    [
        "promotions.listPublicOffers",
        () => promotions.listPublicOffers({ today: STAY.checkIn, take: 8 }),
    ],
    [
        "reservations.listForAdmin with status and code",
        () =>
            reservations.listForAdmin(
                { status: "CONFIRMED", code: "ABCD" },
                { skip: 0, take: 20 },
            ),
    ],
    [
        "reservations.countForAdmin without filters",
        () => reservations.countForAdmin({}),
    ],
    ["reservations.findCustomer", () => reservations.findCustomer(ID)],
    [
        "payments.listForAdmin with status",
        () => payments.listForAdmin({ status: "PAID" }, { skip: 0, take: 20 }),
    ],
    ["payments.countForAdmin without status", () => payments.countForAdmin({})],
    [
        "payments.listByReservationForAdmin",
        () => payments.listByReservationForAdmin(ID),
    ],
    [
        "refunds.listForAdmin with status",
        () => refunds.listForAdmin({ status: "FAILED" }, { skip: 0, take: 20 }),
    ],
    ["refunds.countForAdmin without status", () => refunds.countForAdmin({})],
];

describe("repository queries are valid Prisma queries (no database needed)", () => {
    it.each(QUERIES)(
        "%s passes Prisma validation and reaches the database layer",
        async (name, run) => {
            await expect(run()).rejects.toThrow(DATABASE_REACHED);
        },
    );

    it("detects an unknown field in a select (the check is not vacuous)", async () => {
        const query = prisma.hotel.findUnique({
            where: { id: ID },
            select: { notAColumn: true },
        });

        await expect(query).rejects.toMatchObject({
            name: "PrismaClientValidationError",
        });
    });

    it("detects an unknown field in the data of a write", async () => {
        const query = hotels.create({ ...NEW_HOTEL, notAColumn: "x" });

        await expect(query).rejects.toMatchObject({
            name: "PrismaClientValidationError",
        });
    });

    it("detects a status that is not in the HotelStatus enum", async () => {
        const query = hotels.listForReview({ status: "ARCHIVED" });

        await expect(query).rejects.toMatchObject({
            name: "PrismaClientValidationError",
        });
    });
});
