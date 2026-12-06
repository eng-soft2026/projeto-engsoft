import { randomUUID } from "node:crypto";
import { HOTEL_STATUSES } from "../../src/constants/hotel-statuses.js";
import { timeOfDayToDate } from "../../src/utils/time-of-day.js";
import { getE2ePrisma } from "./database.js";

const ROOM_NUMBER = "101";

export async function createPublishedCatalog({ ownerEmail }) {
    const prisma = getE2ePrisma();
    const suffix = randomUUID().slice(0, 8);
    const names = {
        hotel: `Hotel Reserva E2E ${suffix}`,
        unit: `Unidade Reserva E2E ${suffix}`,
        roomType: `Suíte Reserva E2E ${suffix}`,
    };

    const hotel = await prisma.hotel.create({
        data: {
            owner: { connect: { email: ownerEmail } },
            name: names.hotel,
            description: "Hotel publicado pelo teste e2e de reserva.",
            category: "Pousada",
            cnpj: "11222333000181",
            email: "hotel.reserva.e2e@example.com",
            status: HOTEL_STATUSES.PUBLISHED,
            units: {
                create: {
                    name: names.unit,
                    email: "unidade.reserva.e2e@example.com",
                    checkInTime: timeOfDayToDate("14:00"),
                    checkOutTime: timeOfDayToDate("12:00"),
                    address: {
                        create: {
                            zipCode: "01310100",
                            street: "Avenida Paulista",
                            number: "1000",
                            neighborhood: "Bela Vista",
                            city: "São Paulo",
                            state: "SP",
                        },
                    },
                },
            },
            roomTypes: {
                create: {
                    name: names.roomType,
                    description: "Quarto de casal do teste e2e de reserva.",
                    maxGuests: 2,
                    areaM2: "25.50",
                    defaultPrice: "350.00",
                },
            },
        },
        select: {
            id: true,
            units: { select: { id: true } },
            roomTypes: { select: { id: true } },
        },
    });

    const [unit] = hotel.units;
    const [roomType] = hotel.roomTypes;
    const room = await prisma.room.create({
        data: {
            unitId: unit.id,
            roomTypeId: roomType.id,
            number: ROOM_NUMBER,
            floor: 1,
            typeHistory: {
                create: [{ roomTypeId: roomType.id, validFrom: new Date() }],
            },
        },
        select: { id: true, number: true },
    });

    return {
        names,
        hotelId: hotel.id,
        unitId: unit.id,
        roomId: room.id,
        roomNumber: room.number,
    };
}
