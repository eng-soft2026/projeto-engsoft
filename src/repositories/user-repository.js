import { getPrisma } from "../lib/prisma.js";

export const PUBLIC_USER_FIELDS = Object.freeze({
    id: true,
    name: true,
    email: true,
    cpf: true,
    role: true,
    isActive: true,
    createdAt: true,
    updatedAt: true,
});

export const ADMIN_USER_FIELDS = Object.freeze({
    id: true,
    name: true,
    email: true,
    role: true,
    isActive: true,
    createdAt: true,
    updatedAt: true,
});

function buildAdminListWhere({ role, q } = {}) {
    return {
        ...(role && { role }),
        ...(q && {
            OR: [{ name: { contains: q } }, { email: { contains: q } }],
        }),
    };
}

const CREDENTIAL_FIELDS = Object.freeze({
    ...PUBLIC_USER_FIELDS,
    passwordHash: true,
});

export function createUserRepository(getClient = getPrisma) {
    return Object.freeze({
        findById(id, client = getClient()) {
            return client.user.findUnique({
                where: { id },
                select: PUBLIC_USER_FIELDS,
            });
        },

        findAdminViewById(id, client = getClient()) {
            return client.user.findUnique({
                where: { id },
                select: ADMIN_USER_FIELDS,
            });
        },

        listForAdmin({ role, q, skip, take } = {}, client = getClient()) {
            return client.user.findMany({
                where: buildAdminListWhere({ role, q }),
                select: ADMIN_USER_FIELDS,
                orderBy: [{ createdAt: "desc" }, { id: "desc" }],
                ...(skip !== undefined && { skip }),
                ...(take !== undefined && { take }),
            });
        },

        listActiveIds({ ids, role } = {}, client = getClient()) {
            return client.user.findMany({
                where: {
                    isActive: true,
                    ...(ids && { id: { in: ids } }),
                    ...(role && { role }),
                },
                select: { id: true },
                orderBy: { id: "asc" },
            });
        },

        countForAdmin({ role, q } = {}, client = getClient()) {
            return client.user.count({
                where: buildAdminListWhere({ role, q }),
            });
        },

        async updateActiveIfCurrent(
            id,
            expectedIsActive,
            nextIsActive,
            client = getClient(),
        ) {
            const { count } = await client.user.updateMany({
                where: { id, isActive: expectedIsActive },
                data: { isActive: nextIsActive, updatedAt: new Date() },
            });
            return count === 1;
        },

        findByEmail(email) {
            return getClient().user.findUnique({
                where: { email },
                select: PUBLIC_USER_FIELDS,
            });
        },

        findByCpf(cpf) {
            return getClient().user.findUnique({
                where: { cpf },
                select: PUBLIC_USER_FIELDS,
            });
        },

        findCredentialsByEmail(email) {
            return getClient().user.findUnique({
                where: { email },
                select: CREDENTIAL_FIELDS,
            });
        },

        findCredentialsById(id) {
            return getClient().user.findUnique({
                where: { id },
                select: CREDENTIAL_FIELDS,
            });
        },

        async existsByEmailOrCpf({ email, cpf }) {
            const user = await getClient().user.findFirst({
                where: { OR: [{ email }, { cpf }] },
                select: { id: true },
            });
            return user !== null;
        },

        create(data) {
            return getClient().user.create({
                data,
                select: PUBLIC_USER_FIELDS,
            });
        },

        update(id, data, client = getClient()) {
            return client.user.update({
                where: { id },
                data,
                select: PUBLIC_USER_FIELDS,
            });
        },
    });
}

export const userRepository = createUserRepository();
