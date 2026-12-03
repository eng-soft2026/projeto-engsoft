import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import {
    AUDIT_ACTIONS,
    AUDIT_ENTITY_TYPES,
    AUDIT_RESULTS,
} from "../src/constants/audit.js";
import { HOTEL_STATUSES } from "../src/constants/hotel-statuses.js";
import { USER_ROLES } from "../src/constants/user-roles.js";
import { loginAs } from "./support/auth.js";
import { disconnectE2eDatabase, listAuditEntries } from "./support/database.js";

const APPROVAL_REASON = "Cadastro conferido e aprovado no teste e2e.";
const FLOW_TIMEOUT_MS = 120_000;

test.describe.configure({ timeout: FLOW_TIMEOUT_MS });

test.afterAll(async () => {
    await disconnectE2eDatabase();
});

function isHotelCreation(response) {
    return (
        response.request().method() === "POST" &&
        new URL(response.url()).pathname === "/api/hotels"
    );
}

async function createHotel(page, hotelName) {
    await page.goto("/manager/hotels/new");
    await page.getByLabel("Nome do hotel").fill(hotelName);
    await page
        .getByLabel("Descrição")
        .fill("Hotel criado pelo teste e2e de aprovação.");
    await page.getByLabel("Categoria").fill("Pousada");
    await page.getByLabel("CNPJ").fill("11222333000181");
    await page.getByLabel("E-mail do hotel").fill("hotel.e2e@example.com");

    const responsePromise = page.waitForResponse(isHotelCreation);
    await page.getByRole("button", { name: "Cadastrar hotel" }).click();
    const response = await responsePromise;
    expect(response.status()).toBe(201);
    const { data } = await response.json();
    await expect(page).toHaveURL(/\/manager\/hotels$/);
    return data.id;
}

async function createUnit(page, hotelPath, unitName) {
    await page.goto(`${hotelPath}/units/new`);
    await page.getByLabel("Telefone 1").fill("11912345678");
    await page.getByLabel("CEP").fill("01310100");
    await page.getByLabel("UF").selectOption("SP");
    await page.getByLabel("Logradouro").fill("Avenida Paulista");
    await page.getByLabel(/^Número\W*$/).fill("1000");
    await page.getByLabel("Bairro").fill("Bela Vista");
    await page.getByLabel("Cidade").fill("São Paulo");
    await page.getByLabel(/^Nome\W*$/).fill(unitName);
    await page.getByLabel(/^E-mail\W*$/).fill("unidade.e2e@example.com");
    await page.getByLabel("Check-in").fill("14:00");
    await page.getByLabel("Check-out").fill("12:00");
    await page.getByRole("button", { name: "Cadastrar unidade" }).click();

    await expect(page).toHaveURL(new RegExp(`${hotelPath}/units$`));
    await expect(page.getByRole("link", { name: unitName })).toBeVisible();
}

async function createRoomType(page, hotelPath, roomTypeName) {
    await page.goto(`${hotelPath}/room-types/new`);
    await page.getByLabel(/^Nome\W*$/).fill(roomTypeName);
    await page
        .getByLabel("Descrição")
        .fill("Quarto de casal criado pelo teste e2e.");
    await page.getByLabel("Capacidade (hóspedes)").fill("2");
    await page.getByLabel("Área (m²)").fill("25,50");
    await page.getByLabel("Preço padrão (R$)").fill("350,00");
    await page.getByLabel("Tipo de cama 1").selectOption({ label: "Casal" });
    await page.getByRole("button", { name: "Cadastrar tipo" }).click();

    await expect(page).toHaveURL(new RegExp(`${hotelPath}/room-types$`));
    await expect(page.getByRole("link", { name: roomTypeName })).toBeVisible();
}

async function createRoom(page, hotelPath, roomTypeName) {
    await page.goto(`${hotelPath}/rooms`);
    await page.getByRole("link", { name: "Cadastrar quarto" }).click();
    await page
        .getByLabel("Tipo de acomodação")
        .selectOption({ label: roomTypeName });
    await page.getByLabel(/^Número\W*$/).fill("101");
    await page.getByLabel("Andar").fill("1");
    await page.getByRole("button", { name: "Cadastrar quarto" }).click();

    await expect(page).toHaveURL(new RegExp(`${hotelPath}/rooms`));
    await expect(page.getByRole("link", { name: "Quarto 101" })).toBeVisible();
}

async function submitHotelForReview(page, hotelPath) {
    await page.goto(hotelPath);
    await page.getByRole("button", { name: "Enviar para análise" }).click();
    await page
        .getByRole("dialog")
        .getByRole("button", { name: "Enviar para análise" })
        .click();

    await expect(page.getByText("Em análise", { exact: true })).toBeVisible();
}

async function approveHotel(page, hotelName) {
    await page.goto("/admin/hotels");
    await page.getByRole("link", { name: hotelName }).click();
    await page.getByRole("button", { name: "Aprovar" }).click();

    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Motivo").fill(APPROVAL_REASON);
    await dialog.getByRole("button", { name: "Aprovar e publicar" }).click();

    await expect(dialog).toBeHidden();
    await expect(page.getByText("Publicado", { exact: true })).toBeVisible();
}

test("manager registers a hotel and admin approves it", async ({ page }) => {
    const suffix = randomUUID().slice(0, 8);
    const hotelName = `Hotel E2E ${suffix}`;
    const roomTypeName = `Suíte E2E ${suffix}`;

    await loginAs(page, USER_ROLES.MANAGER);
    const hotelId = await createHotel(page, hotelName);
    const hotelPath = `/manager/hotels/${hotelId}`;

    const publicHotelPath = `/api/public/hotels/${hotelId}`;
    expect((await page.request.get(publicHotelPath)).status()).toBe(404);

    await createUnit(page, hotelPath, `Unidade E2E ${suffix}`);
    await createRoomType(page, hotelPath, roomTypeName);
    await createRoom(page, hotelPath, roomTypeName);
    await submitHotelForReview(page, hotelPath);

    await page.context().clearCookies();
    const admin = await loginAs(page, USER_ROLES.ADMIN);
    await approveHotel(page, hotelName);

    const publicResponse = await page.request.get(publicHotelPath);
    expect(publicResponse.status()).toBe(200);
    const { data: publicHotel } = await publicResponse.json();
    expect(publicHotel.name).toBe(hotelName);

    const auditEntries = await listAuditEntries({
        entityType: AUDIT_ENTITY_TYPES.HOTEL,
        entityId: hotelId,
    });
    expect(auditEntries).toEqual([
        expect.objectContaining({
            action: AUDIT_ACTIONS.APPROVE,
            reason: APPROVAL_REASON,
            result: AUDIT_RESULTS.SUCCESS,
            beforeData: { status: HOTEL_STATUSES.UNDER_REVIEW },
            afterData: { status: HOTEL_STATUSES.PUBLISHED },
            user: { email: admin.email },
        }),
    ]);
});
