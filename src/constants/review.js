import {
    ReviewCommentType,
    ReviewCriterion,
    ReviewReportStatus,
} from "../generated/prisma/enums.ts";

export const REVIEW_CRITERIA = Object.freeze({ ...ReviewCriterion });

export const REVIEW_SCORE_MIN = 1;

export const REVIEW_SCORE_MAX = 5;

export const REVIEW_COMMENT_MAX_LENGTH = 2000;

export const REVIEW_COMMENT_TYPES = Object.freeze({ ...ReviewCommentType });

export const REVIEW_REPORT_REASON_MAX_LENGTH = 1000;

export const REVIEW_REPORT_STATUSES = Object.freeze({ ...ReviewReportStatus });

export const REVIEW_CRITERION_FIELDS = Object.freeze({
    cleanliness: REVIEW_CRITERIA.CLEANLINESS,
    location: REVIEW_CRITERIA.LOCATION,
    service: REVIEW_CRITERIA.SERVICE,
    comfort: REVIEW_CRITERIA.COMFORT,
    valueForMoney: REVIEW_CRITERIA.VALUE_FOR_MONEY,
});
