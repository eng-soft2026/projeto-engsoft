import { buildAppUrl } from "../../../config/app-url.js";
import { accountTemplates } from "./account-templates.js";
import { adminTemplates } from "./admin-templates.js";
import { renderEmail } from "./email-layout.js";
import { hotelTemplates } from "./hotel-templates.js";
import { managerTemplates } from "./manager-templates.js";
import { paymentTemplates } from "./payment-templates.js";
import { reservationTemplates } from "./reservation-templates.js";

export const emailTemplates = Object.freeze({
    ...accountTemplates,
    ...reservationTemplates,
    ...paymentTemplates,
    ...hotelTemplates,
    ...adminTemplates,
    ...managerTemplates,
});

export function renderEmailTemplate(
    template,
    data,
    { recipientName, buildUrl = (path) => buildAppUrl(path) },
) {
    return renderEmail({
        ...emailTemplates[template].build(data, { buildUrl }),
        recipientName,
    });
}

export function resolveEmailExpiresAt(template, data) {
    const expiresAt = emailTemplates[template].resolveExpiresAt?.(data);
    return expiresAt ? new Date(expiresAt) : null;
}
