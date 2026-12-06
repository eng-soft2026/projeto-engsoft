import { describe, expect, it } from "vitest";
import { ERROR_CODES, ValidationError } from "../../../src/lib/errors.js";
import {
    assignGuestsToRooms,
    calculateAgeAt,
    isChildGuest,
} from "../../../src/modules/reservations/guest-rules.js";
import { buildGuest } from "../../helpers/factories/index.js";

const ROOM_A = {
    id: "11111111-1111-4111-8111-111111111111",
    number: "101",
    maxGuests: 2,
};
const ROOM_B = {
    id: "22222222-2222-4222-8222-222222222222",
    number: "102",
    maxGuests: 3,
};
const CHECK_IN = "2026-12-20";
const TODAY = "2026-12-05";

const catchError = (callback) => {
    try {
        callback();
    } catch (error) {
        return error;
    }
    return null;
};

const expectInvalidGuestData = (input, message) => {
    const error = catchError(() => assignGuestsToRooms(input));

    expect(error).toBeInstanceOf(ValidationError);
    expect(error.code).toBe(ERROR_CODES.INVALID_GUEST_DATA);
    expect(error.message).toBe(message);
};

const stay = (guests, rooms = [ROOM_A, ROOM_B]) => ({
    guests,
    rooms,
    checkIn: CHECK_IN,
    today: TODAY,
});

describe("calculateAgeAt", () => {
    it.each([
        ["2000-12-20", "2026-12-20", 26],
        ["2000-12-21", "2026-12-20", 25],
        ["2000-11-30", "2026-12-20", 26],
        ["2024-02-29", "2025-02-28", 0],
        ["2024-02-29", "2025-03-01", 1],
    ])("is %s at %s → %i", (birthDate, date, age) => {
        expect(calculateAgeAt(birthDate, date)).toBe(age);
    });
});

describe("isChildGuest", () => {
    it.each([
        ["2013-12-20", false],
        ["2013-12-21", true],
        ["2014-12-20", true],
        ["2026-12-01", true],
        ["1990-05-20", false],
    ])("classifies a guest born on %s (child: %s)", (birthDate, isChild) => {
        expect(isChildGuest(birthDate, CHECK_IN)).toBe(isChild);
    });
});

describe("assignGuestsToRooms", () => {
    it("groups guests by room in room order and flags children", () => {
        const adult = buildGuest({ roomId: ROOM_B.id });
        const child = buildGuest({
            roomId: ROOM_A.id,
            birthDate: "2020-01-10",
        });
        const baby = buildGuest({ roomId: ROOM_A.id, birthDate: "2026-11-01" });

        const result = assignGuestsToRooms(stay([adult, child, baby]));

        expect(result).toEqual([
            {
                roomId: ROOM_A.id,
                guests: [
                    {
                        fullName: child.fullName,
                        cpf: child.cpf,
                        birthDate: child.birthDate,
                        isChild: true,
                    },
                    {
                        fullName: baby.fullName,
                        cpf: baby.cpf,
                        birthDate: baby.birthDate,
                        isChild: true,
                    },
                ],
            },
            {
                roomId: ROOM_B.id,
                guests: [
                    {
                        fullName: adult.fullName,
                        cpf: adult.cpf,
                        birthDate: adult.birthDate,
                        isChild: false,
                    },
                ],
            },
        ]);
    });

    it("accepts a room filled to its capacity", () => {
        const guests = [
            buildGuest({ roomId: ROOM_A.id }),
            buildGuest({ roomId: ROOM_A.id }),
        ];

        const [room] = assignGuestsToRooms(stay(guests, [ROOM_A]));

        expect(room.guests).toHaveLength(2);
    });

    it("rejects a room over capacity, counting children", () => {
        const guests = [
            buildGuest({ roomId: ROOM_A.id }),
            buildGuest({ roomId: ROOM_A.id }),
            buildGuest({ roomId: ROOM_A.id, birthDate: "2025-06-01" }),
        ];

        expectInvalidGuestData(
            stay(guests, [ROOM_A]),
            "O quarto 101 comporta no máximo 2 hóspedes.",
        );
    });

    it("rejects a guest linked to a room outside the reservation", () => {
        const guests = [
            buildGuest({ roomId: ROOM_A.id }),
            buildGuest({ roomId: "33333333-3333-4333-8333-333333333333" }),
        ];

        expectInvalidGuestData(
            stay(guests, [ROOM_A]),
            "O hóspede 2 não está ligado a um quarto da reserva.",
        );
    });

    it("rejects a room without guests", () => {
        expectInvalidGuestData(
            stay([buildGuest({ roomId: ROOM_A.id })]),
            "Informe ao menos um hóspede para o quarto 102.",
        );
    });

    it("rejects a birth date in the future", () => {
        expectInvalidGuestData(
            stay(
                [buildGuest({ roomId: ROOM_A.id, birthDate: "2026-12-06" })],
                [ROOM_A],
            ),
            "A data de nascimento do hóspede 1 não pode estar no futuro.",
        );
    });

    it("rejects a guest older than the maximum age", () => {
        expectInvalidGuestData(
            stay(
                [buildGuest({ roomId: ROOM_A.id, birthDate: "1905-01-01" })],
                [ROOM_A],
            ),
            "A data de nascimento do hóspede 1 é inválida.",
        );
    });

    it("accepts a guest born today", () => {
        const [room] = assignGuestsToRooms(
            stay(
                [buildGuest({ roomId: ROOM_A.id, birthDate: TODAY })],
                [ROOM_A],
            ),
        );

        expect(room.guests[0].isChild).toBe(true);
    });
});
