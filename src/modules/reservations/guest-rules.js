import { GUEST } from "../../constants/guest.js";
import { ERROR_CODES, ValidationError } from "../../lib/errors.js";

function invalidGuestData(message) {
    return new ValidationError(message, ERROR_CODES.INVALID_GUEST_DATA);
}

function splitCalendarDate(value) {
    return value.split("-").map(Number);
}

export function calculateAgeAt(birthDate, date) {
    const [birthYear, birthMonth, birthDay] = splitCalendarDate(birthDate);
    const [year, month, day] = splitCalendarDate(date);
    const hasHadBirthday =
        month > birthMonth || (month === birthMonth && day >= birthDay);
    return year - birthYear - (hasHadBirthday ? 0 : 1);
}

export function isChildGuest(birthDate, checkIn) {
    return calculateAgeAt(birthDate, checkIn) <= GUEST.childMaxAge;
}

function assertValidBirthDate(guest, position, { checkIn, today }) {
    if (guest.birthDate > today) {
        throw invalidGuestData(
            `A data de nascimento do hóspede ${position} não pode estar no futuro.`,
        );
    }

    if (calculateAgeAt(guest.birthDate, checkIn) > GUEST.maxAge) {
        throw invalidGuestData(
            `A data de nascimento do hóspede ${position} é inválida.`,
        );
    }
}

function groupGuestsByRoom(guests, rooms, stay) {
    const guestsByRoomId = new Map(rooms.map((room) => [room.id, []]));

    guests.forEach((guest, index) => {
        const position = index + 1;
        const roomGuests = guestsByRoomId.get(guest.roomId);
        if (!roomGuests) {
            throw invalidGuestData(
                `O hóspede ${position} não está ligado a um quarto da reserva.`,
            );
        }

        assertValidBirthDate(guest, position, stay);
        roomGuests.push(guest);
    });

    return guestsByRoomId;
}

function assertRoomOccupancy(room, roomGuests) {
    if (roomGuests.length === 0) {
        throw invalidGuestData(
            `Informe ao menos um hóspede para o quarto ${room.number}.`,
        );
    }

    if (roomGuests.length > room.maxGuests) {
        throw invalidGuestData(
            `O quarto ${room.number} comporta no máximo ${room.maxGuests} hóspedes.`,
        );
    }
}

export function assignGuestsToRooms({ guests, rooms, checkIn, today }) {
    const guestsByRoomId = groupGuestsByRoom(guests, rooms, { checkIn, today });

    return rooms.map((room) => {
        const roomGuests = guestsByRoomId.get(room.id);
        assertRoomOccupancy(room, roomGuests);

        return {
            roomId: room.id,
            guests: roomGuests.map(({ fullName, cpf, birthDate }) => ({
                fullName,
                cpf,
                birthDate,
                isChild: isChildGuest(birthDate, checkIn),
            })),
        };
    });
}
