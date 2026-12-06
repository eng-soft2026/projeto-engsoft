import { describe, expect, it } from "vitest";
import {
    buildCheckoutGuestsDefaultValues,
    createCheckoutGuestsFormSchema,
    DUPLICATED_CPF_MESSAGE,
    EMPTY_GUEST,
    formatMissingGuestMessage,
    formatRoomCapacityMessage,
    toReservationGuests,
} from "../../../src/modules/checkout/checkout-guests-form.js";
import { generateCpf } from "../../helpers/factories/user-factory.js";

const ROOMS = Object.freeze([
    { id: "room-a", number: "101", maxGuests: 1 },
    { id: "room-b", number: "102", maxGuests: 3 },
]);

function buildGuest(overrides = {}) {
    return {
        fullName: "Maria Silva",
        cpf: generateCpf(),
        birthDate: "1990-05-20",
        ...overrides,
    };
}

function issueMessages(result) {
    return result.error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
    }));
}

describe("checkout guests form", () => {
    const schema = createCheckoutGuestsFormSchema(ROOMS);

    it("starts every room with one empty guest", () => {
        expect(buildCheckoutGuestsDefaultValues(ROOMS)).toEqual({
            rooms: [
                { roomId: "room-a", guests: [EMPTY_GUEST] },
                { roomId: "room-b", guests: [EMPTY_GUEST] },
            ],
        });
    });

    it("accepts guests within the capacity and links each one to its room", () => {
        const first = buildGuest();
        const second = buildGuest({ fullName: "João Souza" });
        const third = buildGuest({ fullName: "Ana Souza" });
        const result = schema.safeParse({
            rooms: [
                { roomId: "room-a", guests: [first] },
                { roomId: "room-b", guests: [second, third] },
            ],
        });

        expect(result.success).toBe(true);
        expect(toReservationGuests(result.data)).toEqual([
            { roomId: "room-a", ...first },
            { roomId: "room-b", ...second },
            { roomId: "room-b", ...third },
        ]);
    });

    it("rejects an invalid CPF", () => {
        const result = schema.safeParse({
            rooms: [
                {
                    roomId: "room-a",
                    guests: [buildGuest({ cpf: "111.111.111-11" })],
                },
                { roomId: "room-b", guests: [buildGuest()] },
            ],
        });

        expect(issueMessages(result)).toEqual([
            { path: "rooms.0.guests.0.cpf", message: "CPF inválido." },
        ]);
    });

    it("rejects more guests than the room capacity and a room without guests", () => {
        const result = schema.safeParse({
            rooms: [
                { roomId: "room-a", guests: [buildGuest(), buildGuest()] },
                { roomId: "room-b", guests: [] },
            ],
        });

        expect(issueMessages(result)).toEqual([
            {
                path: "rooms.0.guests",
                message: formatRoomCapacityMessage(ROOMS[0]),
            },
            {
                path: "rooms.1.guests",
                message: formatMissingGuestMessage(ROOMS[1]),
            },
        ]);
    });

    it("rejects the same CPF in two rooms", () => {
        const cpf = generateCpf();
        const result = schema.safeParse({
            rooms: [
                { roomId: "room-a", guests: [buildGuest({ cpf })] },
                { roomId: "room-b", guests: [buildGuest({ cpf })] },
            ],
        });

        expect(issueMessages(result)).toEqual([
            {
                path: "rooms.1.guests.0.cpf",
                message: DUPLICATED_CPF_MESSAGE,
            },
        ]);
    });

    it("ignores a room it does not know", () => {
        const result = schema.safeParse({
            rooms: [{ roomId: "room-x", guests: [] }],
        });

        expect(result.success).toBe(true);
    });

    it("formats the capacity message", () => {
        expect(formatRoomCapacityMessage(ROOMS[0])).toBe(
            "O quarto 101 comporta no máximo 1 hóspede.",
        );
        expect(formatRoomCapacityMessage(ROOMS[1])).toBe(
            "O quarto 102 comporta no máximo 3 hóspedes.",
        );
    });
});
