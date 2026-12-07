import { beforeEach, describe, expect, it } from "vitest";
import { HOTEL_STATUSES } from "../../src/constants/hotel-statuses.js";
import { BUSINESS_TIME_ZONE } from "../../src/constants/time-zone.js";
import { USER_ROLES } from "../../src/constants/user-roles.js";
import { ERROR_CODES } from "../../src/lib/errors.js";
import { getPrisma } from "../../src/lib/prisma.js";
import { presentAggregateRating } from "../../src/modules/reviews/review-rating.js";
import { reviewRepository } from "../../src/repositories/review-repository.js";
import { adminDashboardService } from "../../src/services/admin-dashboard-service.js";
import { adminReviewReportService } from "../../src/services/admin-review-report-service.js";
import { managerDashboardService } from "../../src/services/manager-dashboard-service.js";
import { reservationHoldService } from "../../src/services/reservation-hold-service.js";
import { reservationService } from "../../src/services/reservation-service.js";
import { createReviewCommentService } from "../../src/services/review-comment-service.js";
import { reviewReplyService } from "../../src/services/review-reply-service.js";
import { reviewReportService } from "../../src/services/review-report-service.js";
import { reviewService } from "../../src/services/review-service.js";
import {
    calendarDateToDate,
    dateToCalendarDate,
    getCalendarDateInTimeZone,
} from "../../src/utils/calendar-date.js";
import { buildGuest } from "../helpers/factories/guest-factory.js";
import {
    buildReviewCommentInput,
    buildReviewInput,
    buildReviewReplyInput,
    buildReviewReportInput,
} from "../helpers/factories/review-factory.js";
import { resetDatabase, seedBaseData } from "./helpers/database.js";
import {
    createAdmin,
    createHotelWithUnit,
    createManager,
    createRoom,
    createRoomType,
    createUser,
} from "./helpers/fixtures.js";
import { flushRedis } from "./helpers/redis.js";

function addDays(calendarDate, days) {
    const date = calendarDateToDate(calendarDate);
    date.setUTCDate(date.getUTCDate() + days);
    return dateToCalendarDate(date);
}

async function createPublishedHotelWithRooms(owner) {
    const { hotel, unit } = await createHotelWithUnit(owner);
    const roomType = await createRoomType(owner, hotel.id, {
        name: "Standard",
        maxGuests: 2,
    });
    const first = await createRoom(owner, unit.id, roomType.id, {
        number: "101",
    });
    const second = await createRoom(owner, unit.id, roomType.id, {
        number: "102",
    });
    await getPrisma().hotel.update({
        where: { id: hotel.id },
        data: { status: HOTEL_STATUSES.PUBLISHED },
    });
    return { hotel, rooms: [first, second] };
}

async function bookStay(customer, roomIds, roomStatus) {
    const today = getCalendarDateInTimeZone(new Date(), BUSINESS_TIME_ZONE);
    const hold = await reservationHoldService.createHold(customer, {
        roomIds,
        checkIn: addDays(today, 10),
        checkOut: addDays(today, 12),
    });
    const { reservation } = await reservationService.createReservation(
        customer,
        {
            holdId: hold.holdId,
            guests: roomIds.map((roomId) => buildGuest({ roomId })),
        },
    );
    await getPrisma().reservationRoom.updateMany({
        where: { reservationId: reservation.id },
        data: { status: roomStatus },
    });
    await getPrisma().reservation.update({
        where: { id: reservation.id },
        data: { status: roomStatus, holdExpiresAt: null },
    });
    return getPrisma().reservationRoom.findMany({
        where: { reservationId: reservation.id },
        select: { id: true },
        orderBy: { roomNumberSnapshot: "asc" },
    });
}

describe("reviews against MySQL", () => {
    let owner;
    let customer;
    let hotel;
    let rooms;

    beforeEach(async () => {
        await resetDatabase();
        await seedBaseData();
        await flushRedis();
        owner = await createManager();
        customer = await createUser({ role: USER_ROLES.CUSTOMER });
        ({ hotel, rooms } = await createPublishedHotelWithRooms(owner));
    });

    it("stores one review per completed room and updates the hotel average", async () => {
        const [first, second] = await bookStay(
            customer,
            rooms.map((room) => room.id),
            "COMPLETED",
        );

        const { review } = await reviewService.createReview(
            customer,
            buildReviewInput({ reservationRoomId: first.id, overallScore: 5 }),
        );
        await reviewService.createReview(
            customer,
            buildReviewInput({ reservationRoomId: second.id, overallScore: 4 }),
        );

        expect(review.scores).toEqual(buildReviewInput().scores);
        expect(await getPrisma().reviewScore.count()).toBe(10);
        expect(
            presentAggregateRating(
                await reviewRepository.summarizeByHotel(hotel.id),
            ),
        ).toEqual({ average: 4.5, count: 2 });
        const dashboard = await managerDashboardService.getDashboard(owner, {
            hotelId: hotel.id,
        });
        expect(dashboard.reviews).toEqual({ average: 4.5, count: 2 });
    });

    it("refuses a second review and keeps the original (RN054)", async () => {
        const [first] = await bookStay(customer, [rooms[0].id], "COMPLETED");
        await reviewService.createReview(
            customer,
            buildReviewInput({ reservationRoomId: first.id, overallScore: 2 }),
        );

        await expect(
            reviewService.createReview(
                customer,
                buildReviewInput({
                    reservationRoomId: first.id,
                    overallScore: 5,
                }),
            ),
        ).rejects.toMatchObject({ code: ERROR_CODES.REVIEW_ALREADY_EXISTS });
        const stored = await getPrisma().review.findMany({
            select: { overallScore: true },
        });
        expect(stored).toEqual([{ overallScore: 2 }]);
    });

    it("refuses a stay that is not completed", async () => {
        const [first] = await bookStay(customer, [rooms[0].id], "CONFIRMED");

        await expect(
            reviewService.createReview(
                customer,
                buildReviewInput({ reservationRoomId: first.id }),
            ),
        ).rejects.toMatchObject({ code: ERROR_CODES.REVIEW_NOT_ALLOWED });
        expect(await getPrisma().review.count()).toBe(0);
    });

    it("hides the room of another customer with 404", async () => {
        const [first] = await bookStay(customer, [rooms[0].id], "COMPLETED");
        const stranger = await createUser({ role: USER_ROLES.CUSTOMER });

        await expect(
            reviewService.createReview(
                stranger,
                buildReviewInput({ reservationRoomId: first.id }),
            ),
        ).rejects.toMatchObject({
            code: ERROR_CODES.RESERVATION_ROOM_NOT_FOUND,
        });
    });

    it("stores one public manager reply per review (RN056)", async () => {
        const [first] = await bookStay(customer, [rooms[0].id], "COMPLETED");
        const { review } = await reviewService.createReview(
            customer,
            buildReviewInput({ reservationRoomId: first.id }),
        );
        const stranger = await createManager();

        await expect(
            reviewReplyService.addReply(
                stranger,
                review.id,
                buildReviewReplyInput(),
            ),
        ).rejects.toMatchObject({ code: ERROR_CODES.REVIEW_NOT_FOUND });

        const { reply } = await reviewReplyService.addReply(
            owner,
            review.id,
            buildReviewReplyInput({ content: "Obrigado pela visita!" }),
        );

        await expect(
            reviewReplyService.addReply(
                owner,
                review.id,
                buildReviewReplyInput(),
            ),
        ).rejects.toMatchObject({
            code: ERROR_CODES.REVIEW_REPLY_ALREADY_EXISTS,
        });
        expect(
            await getPrisma().reviewComment.findMany({
                select: { id: true, type: true, content: true },
            }),
        ).toEqual([
            {
                id: reply.id,
                type: "MANAGER_REPLY",
                content: "Obrigado pela visita!",
            },
        ]);
    });

    it("stores the author comment with its media and keeps the review intact (RN054, RN080)", async () => {
        const [first] = await bookStay(customer, [rooms[0].id], "COMPLETED");
        const { review } = await reviewService.createReview(
            customer,
            buildReviewInput({ reservationRoomId: first.id, overallScore: 3 }),
        );
        const assetId = "3f1c2a4e-8b7d-4c6a-9e21-5d0b7a1c9f33";
        const publicId = `reviews/${review.id}/${assetId}`;
        const cloudinaryGateway = {
            getResource: async ({ resourceType }) =>
                resourceType === "image"
                    ? {
                          publicId,
                          format: "jpg",
                          bytes: 204_800,
                          width: 1600,
                          height: 900,
                          duration: null,
                          secureUrl: `https://res.cloudinary.com/demo/image/upload/${publicId}.jpg`,
                      }
                    : null,
            destroy: async () => "ok",
        };
        const commentService = createReviewCommentService({
            cloudinaryGateway,
        });
        const stranger = await createUser({ role: USER_ROLES.CUSTOMER });

        await expect(
            commentService.addComment(
                stranger,
                review.id,
                buildReviewCommentInput(),
            ),
        ).rejects.toMatchObject({ code: ERROR_CODES.REVIEW_NOT_FOUND });

        const { comment } = await commentService.addComment(
            customer,
            review.id,
            buildReviewCommentInput({
                content: "Voltei e gostei!",
                assetIds: [assetId],
            }),
        );

        expect(comment.media).toHaveLength(1);
        expect(
            await getPrisma().reviewComment.findMany({
                select: { id: true, type: true, content: true },
            }),
        ).toEqual([
            {
                id: comment.id,
                type: "AUTHOR_COMMENT",
                content: "Voltei e gostei!",
            },
        ]);
        expect(
            await getPrisma().reviewMedia.findMany({
                select: { reviewId: true, reviewCommentId: true },
            }),
        ).toEqual([{ reviewId: review.id, reviewCommentId: comment.id }]);
        expect(
            await getPrisma().review.findUnique({
                where: { id: review.id },
                select: { overallScore: true, comment: true },
            }),
        ).toEqual({ overallScore: 3, comment: review.comment });
    });

    it("stores one pending report per review and manager (RN057)", async () => {
        const [first] = await bookStay(customer, [rooms[0].id], "COMPLETED");
        const { review } = await reviewService.createReview(
            customer,
            buildReviewInput({ reservationRoomId: first.id }),
        );
        const stranger = await createManager();

        await expect(
            reviewReportService.reportReview(
                stranger,
                review.id,
                buildReviewReportInput(),
            ),
        ).rejects.toMatchObject({ code: ERROR_CODES.REVIEW_NOT_FOUND });

        const { report } = await reviewReportService.reportReview(
            owner,
            review.id,
            buildReviewReportInput({ reason: "Conteúdo ofensivo." }),
        );

        await expect(
            reviewReportService.reportReview(
                owner,
                review.id,
                buildReviewReportInput(),
            ),
        ).rejects.toMatchObject({
            code: ERROR_CODES.REVIEW_REPORT_ALREADY_EXISTS,
        });
        expect(
            await getPrisma().reviewReport.findMany({
                select: {
                    id: true,
                    reportedByUserId: true,
                    reason: true,
                    status: true,
                    reviewedAt: true,
                },
            }),
        ).toEqual([
            {
                id: report.id,
                reportedByUserId: owner.id,
                reason: "Conteúdo ofensivo.",
                status: "PENDING",
                reviewedAt: null,
            },
        ]);
        expect(
            await getPrisma().review.findUnique({
                where: { id: review.id },
                select: { isHidden: true },
            }),
        ).toEqual({ isHidden: false });
    });

    it("hides an accepted review from the ratings and keeps a rejected one (RN108)", async () => {
        const [first, second] = await bookStay(
            customer,
            rooms.map((room) => room.id),
            "COMPLETED",
        );
        const { review: kept } = await reviewService.createReview(
            customer,
            buildReviewInput({ reservationRoomId: first.id, overallScore: 5 }),
        );
        const { review: hidden } = await reviewService.createReview(
            customer,
            buildReviewInput({ reservationRoomId: second.id, overallScore: 1 }),
        );
        const { report: keptReport } = await reviewReportService.reportReview(
            owner,
            kept.id,
            buildReviewReportInput(),
        );
        const { report: hiddenReport } = await reviewReportService.reportReview(
            owner,
            hidden.id,
            buildReviewReportInput(),
        );
        const admin = await createAdmin();
        expect(
            (await adminDashboardService.getDashboard()).reviewReports,
        ).toEqual({ pending: 2 });

        await adminReviewReportService.rejectReport(admin, keptReport.id, {
            reason: "Crítica legítima.",
        });
        const { report } = await adminReviewReportService.acceptReport(
            admin,
            hiddenReport.id,
            { reason: "Conteúdo ofensivo." },
        );

        expect(report).toMatchObject({
            status: "ACCEPTED",
            reviewedByUserId: admin.id,
            review: { id: hidden.id, isHidden: true },
        });
        await expect(
            adminReviewReportService.rejectReport(admin, hiddenReport.id, {
                reason: "Outra decisão.",
            }),
        ).rejects.toMatchObject({
            code: ERROR_CODES.REVIEW_REPORT_ALREADY_RESOLVED,
        });
        expect(
            presentAggregateRating(
                await reviewRepository.summarizeByHotel(hotel.id),
            ),
        ).toEqual({ average: 5, count: 1 });
        const pending = await adminReviewReportService.listReports(admin);
        expect(pending.total).toBe(0);
        expect(
            await getPrisma().auditLog.findMany({
                where: { entityType: "REVIEW_REPORT" },
                select: { action: true, entityId: true, reason: true },
                orderBy: { createdAt: "asc" },
            }),
        ).toEqual(
            expect.arrayContaining([
                {
                    action: "REJECT_REPORT",
                    entityId: keptReport.id,
                    reason: "Crítica legítima.",
                },
                {
                    action: "HIDE_REVIEW",
                    entityId: hiddenReport.id,
                    reason: "Conteúdo ofensivo.",
                },
            ]),
        );
    });
});
