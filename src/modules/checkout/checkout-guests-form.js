import { z } from "zod";
import { guestSchema } from "../../schemas/guest-schemas.js";

export const EMPTY_GUEST = Object.freeze({
    fullName: "",
    cpf: "",
    birthDate: "",
});

export const DUPLICATED_CPF_MESSAGE =
    "Este CPF já foi informado para outro hóspede.";

const guestFieldsSchema = guestSchema.omit({ roomId: true });

export function formatRoomCapacityMessage(room) {
    return room.maxGuests === 1
        ? `O quarto ${room.number} comporta no máximo 1 hóspede.`
        : `O quarto ${room.number} comporta no máximo ${room.maxGuests} hóspedes.`;
}

export function formatMissingGuestMessage(room) {
    return `Informe ao menos um hóspede para o quarto ${room.number}.`;
}

export function buildCheckoutGuestsDefaultValues(rooms) {
    return {
        rooms: rooms.map((room) => ({
            roomId: room.id,
            guests: [{ ...EMPTY_GUEST }],
        })),
    };
}

function checkRoomOccupancy(room, guests, path, context) {
    if (guests.length === 0) {
        context.addIssue({
            code: "custom",
            message: formatMissingGuestMessage(room),
            path,
        });
        return;
    }
    if (guests.length > room.maxGuests) {
        context.addIssue({
            code: "custom",
            message: formatRoomCapacityMessage(room),
            path,
        });
    }
}

function checkDuplicatedCpfs(roomEntries, context) {
    const seenCpfs = new Set();
    roomEntries.forEach((entry, roomIndex) => {
        entry.guests.forEach((guest, guestIndex) => {
            if (seenCpfs.has(guest.cpf)) {
                context.addIssue({
                    code: "custom",
                    message: DUPLICATED_CPF_MESSAGE,
                    path: ["rooms", roomIndex, "guests", guestIndex, "cpf"],
                });
                return;
            }
            seenCpfs.add(guest.cpf);
        });
    });
}

export function createCheckoutGuestsFormSchema(rooms) {
    const roomsById = new Map(rooms.map((room) => [room.id, room]));
    return z
        .object({
            rooms: z.array(
                z.object({
                    roomId: z.string(),
                    guests: z.array(guestFieldsSchema),
                }),
            ),
        })
        .superRefine(({ rooms: roomEntries }, context) => {
            roomEntries.forEach((entry, roomIndex) => {
                const room = roomsById.get(entry.roomId);
                if (room) {
                    checkRoomOccupancy(
                        room,
                        entry.guests,
                        ["rooms", roomIndex, "guests"],
                        context,
                    );
                }
            });
            checkDuplicatedCpfs(roomEntries, context);
        });
}

export function toReservationGuests(values) {
    return values.rooms.flatMap(({ roomId, guests }) =>
        guests.map(({ fullName, cpf, birthDate }) => ({
            roomId,
            fullName,
            cpf,
            birthDate,
        })),
    );
}
