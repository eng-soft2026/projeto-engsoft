import { describe, expect, it } from "vitest";
import { GUEST } from "../../src/constants/guest.js";
import {
    guestListSchema,
    guestSchema,
} from "../../src/schemas/guest-schemas.js";
import { buildGuest } from "../helpers/factories/index.js";

function firstIssue(schema, input) {
    const result = schema.safeParse(input);
    expect(result.success).toBe(false);
    return result.error.issues[0];
}

describe("guestSchema", () => {
    it("accepts a guest and normalizes the CPF and name", () => {
        const guest = buildGuest({
            fullName: "  Ana Souza  ",
            cpf: "529.982.247-25",
        });

        expect(guestSchema.parse(guest)).toEqual({
            ...guest,
            fullName: "Ana Souza",
            cpf: "52998224725",
        });
    });

    it("rejects a missing CPF", () => {
        const issue = firstIssue(guestSchema, buildGuest({ cpf: undefined }));

        expect(issue.path).toEqual(["cpf"]);
        expect(issue.message).toBe("Informe o CPF.");
    });

    it("rejects an invalid CPF with the INVALID_CPF code", () => {
        const issue = firstIssue(
            guestSchema,
            buildGuest({ cpf: "529.982.247-26" }),
        );

        expect(issue.path).toEqual(["cpf"]);
        expect(issue.message).toBe("CPF inválido.");
        expect(issue.params).toEqual({ errorCode: "INVALID_CPF" });
    });

    it.each([
        [undefined, "Informe um quarto válido para o hóspede."],
        ["room-1", "Informe um quarto válido para o hóspede."],
    ])("rejects a guest without a valid room (%s)", (roomId, message) => {
        const issue = firstIssue(guestSchema, buildGuest({ roomId }));

        expect(issue.path).toEqual(["roomId"]);
        expect(issue.message).toBe(message);
    });

    it.each([
        [undefined, "Informe o nome completo do hóspede."],
        [" A ", "O nome do hóspede deve ter pelo menos 2 caracteres."],
        [
            "A".repeat(GUEST.nameMaxLength + 1),
            "O nome do hóspede deve ter no máximo 150 caracteres.",
        ],
    ])("rejects the name %j", (fullName, message) => {
        const issue = firstIssue(guestSchema, buildGuest({ fullName }));

        expect(issue.path).toEqual(["fullName"]);
        expect(issue.message).toBe(message);
    });

    it.each([
        [undefined, "Informe a data de nascimento do hóspede."],
        [
            "20/05/1990",
            "Data de nascimento inválida. Use o formato AAAA-MM-DD.",
        ],
        [
            "1990-02-30",
            "Data de nascimento inválida. Use o formato AAAA-MM-DD.",
        ],
    ])("rejects the birth date %j", (birthDate, message) => {
        const issue = firstIssue(guestSchema, buildGuest({ birthDate }));

        expect(issue.path).toEqual(["birthDate"]);
        expect(issue.message).toBe(message);
    });
});

describe("guestListSchema", () => {
    it("accepts a list of guests", () => {
        const guests = [buildGuest(), buildGuest()];

        expect(guestListSchema.parse(guests)).toEqual(guests);
    });

    it.each([
        [undefined, "Informe os hóspedes."],
        [[], "Informe ao menos um hóspede."],
    ])("rejects the list %j", (input, message) => {
        expect(firstIssue(guestListSchema, input).message).toBe(message);
    });

    it("rejects more guests than a reservation can hold", () => {
        const guests = Array.from({ length: GUEST.maxPerReservation + 1 }, () =>
            buildGuest(),
        );

        expect(firstIssue(guestListSchema, guests).message).toBe(
            `Informe no máximo ${GUEST.maxPerReservation} hóspedes.`,
        );
    });

    it("rejects the same CPF twice in a reservation", () => {
        const guests = [
            buildGuest({ cpf: "529.982.247-25" }),
            buildGuest({ cpf: "52998224725" }),
        ];

        const issue = firstIssue(guestListSchema, guests);

        expect(issue.path).toEqual([1, "cpf"]);
        expect(issue.message).toBe(
            "Este CPF já foi informado para outro hóspede.",
        );
    });
});
