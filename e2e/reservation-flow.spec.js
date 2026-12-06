import { expect, test } from "@playwright/test";
import { BUSINESS_TIME_ZONE } from "../src/constants/time-zone.js";
import { RESERVATION_STATUSES } from "../src/constants/reservation-statuses.js";
import { USER_ROLES } from "../src/constants/user-roles.js";
import { UNAVAILABLE_ROOMS_MESSAGE } from "../src/modules/checkout/checkout-messages.js";
import {
    calendarDateToDate,
    dateToCalendarDate,
    getCalendarDateInTimeZone,
} from "../src/utils/calendar-date.js";
import { loginAs, loginWith } from "./support/auth.js";
import { createPublishedCatalog } from "./support/catalog.js";
import {
    disconnectE2eDatabase,
    listRoomReservations,
} from "./support/database.js";
import { E2E_RIVAL_CUSTOMER, getE2eUser } from "./support/test-users.js";

const FLOW_TIMEOUT_MS = 120_000;
const MS_PER_DAY = 86_400_000;
const CHECK_IN_OFFSET_DAYS = 30;
const STAY_NIGHTS = 2;
const PENDING_PAYMENT_LABEL = "Aguardando pagamento";
const RESERVATION_HEADING = /^Reserva \S+$/;

test.describe.configure({ timeout: FLOW_TIMEOUT_MS });

test.afterAll(async () => {
    await disconnectE2eDatabase();
});

function addDays(calendarDate, days) {
    return dateToCalendarDate(
        new Date(
            calendarDateToDate(calendarDate).getTime() + days * MS_PER_DAY,
        ),
    );
}

function buildStay() {
    const today = getCalendarDateInTimeZone(new Date(), BUSINESS_TIME_ZONE);
    const checkIn = addDays(today, CHECK_IN_OFFSET_DAYS);
    return { checkIn, checkOut: addDays(checkIn, STAY_NIGHTS) };
}

function buildRoomPath(roomId, { checkIn, checkOut }) {
    const query = new URLSearchParams({ checkIn, checkOut });
    return `/rooms/${roomId}?${query}`;
}

async function searchForHotel(page, hotelName, { checkIn, checkOut }) {
    await page.goto("/");
    const form = page.getByRole("search", { name: "Buscar hotéis" });
    await form.getByLabel("Destino").fill(hotelName);
    await form.getByLabel("Check-in").fill(checkIn);
    await form.getByLabel("Check-out").fill(checkOut);
    await form.getByLabel("Adultos").fill("1");
    await form.getByRole("button", { name: "Pesquisar" }).click();
    await expect(page).toHaveURL(/\/search\?/);
}

async function addRoomAndOpenCheckout(page) {
    await page.getByRole("button", { name: "Reservar" }).click();
    await page.getByRole("link", { name: "Ir para o checkout" }).click();
    await expect(page).toHaveURL(/\/checkout/);
}

async function fillGuest(page, guest) {
    await page.getByLabel("Nome completo").fill(guest.name);
    await page.getByLabel("CPF").fill(guest.cpf);
    await page.getByLabel("Data de nascimento").fill("1990-05-20");
}

function confirmReservation(page) {
    return page.getByRole("button", { name: "Confirmar reserva" }).click();
}

function reservationOutcome(page) {
    return page
        .getByRole("heading", { name: RESERVATION_HEADING })
        .or(page.getByText(UNAVAILABLE_ROOMS_MESSAGE))
        .first();
}

async function readReservationCode(page) {
    const heading = page.getByRole("heading", { name: RESERVATION_HEADING });
    const text = await heading.textContent();
    return text.replace("Reserva ", "").trim();
}

test("customer searches, reserves and sees the pending reservation", async ({
    page,
}) => {
    const manager = getE2eUser(USER_ROLES.MANAGER);
    const catalog = await createPublishedCatalog({ ownerEmail: manager.email });
    const stay = buildStay();
    const customer = await loginAs(page, USER_ROLES.CUSTOMER);

    await searchForHotel(page, catalog.names.hotel, stay);
    await page.getByRole("link", { name: catalog.names.hotel }).click();
    await expect(page).toHaveURL(new RegExp(`/units/${catalog.unitId}`));

    await page
        .getByRole("link", {
            name: `Quarto ${catalog.roomNumber} · ${catalog.names.roomType}`,
        })
        .click();
    await expect(page).toHaveURL(new RegExp(`/rooms/${catalog.roomId}`));

    await addRoomAndOpenCheckout(page);
    await fillGuest(page, customer);
    await confirmReservation(page);

    await expect(
        page.getByRole("heading", { name: RESERVATION_HEADING }),
    ).toBeVisible();
    await expect(page.getByRole("timer")).toBeVisible();
    const code = await readReservationCode(page);

    await page.goto("/reservations");
    const item = page
        .getByRole("listitem")
        .filter({ hasText: `Código ${code}` });
    await expect(item).toContainText(PENDING_PAYMENT_LABEL);
    await item
        .getByRole("link", {
            name: `${catalog.names.hotel} · ${catalog.names.unit}`,
        })
        .click();

    await expect(
        page.getByRole("heading", { level: 1, name: catalog.names.hotel }),
    ).toBeVisible();
    await expect(page.getByText(`Código ${code}`)).toBeVisible();
    await expect(page.getByText(PENDING_PAYMENT_LABEL).first()).toBeVisible();

    const reservations = await listRoomReservations(catalog.roomId);
    expect(reservations).toEqual([
        expect.objectContaining({
            reservation: {
                code,
                status: RESERVATION_STATUSES.PENDING_PAYMENT,
                user: { email: customer.email },
            },
        }),
    ]);
});

test("two customers racing for the same room: only one reserves it", async ({
    browser,
}) => {
    const manager = getE2eUser(USER_ROLES.MANAGER);
    const catalog = await createPublishedCatalog({ ownerEmail: manager.email });
    const stay = buildStay();
    const customers = [getE2eUser(USER_ROLES.CUSTOMER), E2E_RIVAL_CUSTOMER];
    const contexts = await Promise.all(
        customers.map(() => browser.newContext()),
    );

    try {
        const pages = await Promise.all(
            contexts.map((context) => context.newPage()),
        );
        for (const [index, page] of pages.entries()) {
            await loginWith(page, customers[index]);
            await page.goto(buildRoomPath(catalog.roomId, stay));
            await addRoomAndOpenCheckout(page);
            await fillGuest(page, customers[index]);
        }

        await Promise.all(pages.map((page) => confirmReservation(page)));
        await Promise.all(
            pages.map((page) => expect(reservationOutcome(page)).toBeVisible()),
        );

        const winners = [];
        for (const [index, page] of pages.entries()) {
            const heading = page.getByRole("heading", {
                name: RESERVATION_HEADING,
            });
            if (await heading.isVisible()) {
                winners.push(customers[index]);
            } else {
                await expect(
                    page.getByText(UNAVAILABLE_ROOMS_MESSAGE).first(),
                ).toBeVisible();
            }
        }
        expect(winners).toHaveLength(1);

        const reservations = await listRoomReservations(catalog.roomId);
        expect(reservations).toEqual([
            expect.objectContaining({
                reservation: expect.objectContaining({
                    status: RESERVATION_STATUSES.PENDING_PAYMENT,
                    user: { email: winners[0].email },
                }),
            }),
        ]);
    } finally {
        await Promise.all(contexts.map((context) => context.close()));
    }
});
