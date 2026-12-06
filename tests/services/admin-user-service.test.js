import { describe, expect, it, vi } from "vitest";
import { ForbiddenError, ValidationError } from "../../src/lib/errors.js";
import { createAdminUserService } from "../../src/services/admin-user-service.js";

const USER_ID = "7a1c9f33-8b7d-4c6a-9e21-3f1c2a4e5d0b";
const TRANSACTION_CLIENT = Object.freeze({ id: "transaction-client" });
const ADMIN = Object.freeze({ id: "admin-1", role: "ADMIN" });
const MANAGER = Object.freeze({ id: "manager-1", role: "MANAGER" });
const CONTEXT = Object.freeze({
    requestId: "req-1",
    ipAddress: "203.0.113.7",
    userAgent: "Mozilla/5.0",
});

function buildUser(overrides = {}) {
    return {
        id: USER_ID,
        name: "Maria Silva",
        email: "maria@example.com",
        role: "CUSTOMER",
        isActive: true,
        createdAt: new Date("2026-11-01T12:00:00Z"),
        updatedAt: new Date("2026-11-01T12:00:00Z"),
        ...overrides,
    };
}

function createWorld({ storedUser = buildUser(), wasUpdated = true } = {}) {
    const userRepository = {
        listForAdmin: vi.fn().mockResolvedValue([buildUser()]),
        countForAdmin: vi.fn().mockResolvedValue(21),
        findAdminViewById: vi
            .fn()
            .mockResolvedValueOnce(storedUser)
            .mockResolvedValue(
                storedUser && {
                    ...storedUser,
                    isActive: !storedUser.isActive,
                },
            ),
        updateActiveIfCurrent: vi.fn().mockResolvedValue(wasUpdated),
    };
    const auditLogger = { recordAdminAction: vi.fn().mockResolvedValue({}) };
    const transactionRunner = {
        run: vi.fn((work) => work(TRANSACTION_CLIENT)),
    };
    const service = createAdminUserService({
        userRepository,
        auditLogger,
        transactionRunner,
    });
    return { service, userRepository, auditLogger, transactionRunner };
}

describe("adminUserService.listUsers", () => {
    it("lists users with filters and page metadata", async () => {
        const world = createWorld();

        const result = await world.service.listUsers(ADMIN, {
            role: "MANAGER",
            q: "maria",
            page: 2,
            pageSize: 10,
        });

        expect(world.userRepository.listForAdmin).toHaveBeenCalledWith({
            role: "MANAGER",
            q: "maria",
            skip: 10,
            take: 10,
        });
        expect(world.userRepository.countForAdmin).toHaveBeenCalledWith({
            role: "MANAGER",
            q: "maria",
        });
        expect(result.items).toEqual([buildUser()]);
        expect(result).toMatchObject({ page: 2, pageSize: 10, total: 21 });
    });

    it("refuses a user that is not an administrator", async () => {
        const world = createWorld();

        await expect(world.service.listUsers(MANAGER, {})).rejects.toThrow(
            ForbiddenError,
        );
        expect(world.userRepository.listForAdmin).not.toHaveBeenCalled();
    });
});

describe.each([
    {
        method: "deactivateUser",
        action: "DEACTIVATE",
        storedIsActive: true,
        nextIsActive: false,
    },
    {
        method: "reactivateUser",
        action: "REACTIVATE",
        storedIsActive: false,
        nextIsActive: true,
    },
])(
    "adminUserService.$method",
    ({ method, action, storedIsActive, nextIsActive }) => {
        function createActionWorld(options = {}) {
            return createWorld({
                storedUser: buildUser({ isActive: storedIsActive }),
                ...options,
            });
        }

        it("changes the status and returns the updated user", async () => {
            const world = createActionWorld();

            const user = await world.service[method](
                ADMIN,
                USER_ID,
                { reason: "  Motivo.  " },
                CONTEXT,
            );

            expect(user.isActive).toBe(nextIsActive);
            expect(
                world.userRepository.updateActiveIfCurrent,
            ).toHaveBeenCalledWith(
                USER_ID,
                storedIsActive,
                nextIsActive,
                TRANSACTION_CLIENT,
            );
        });

        it("records the audit log in the same transaction", async () => {
            const world = createActionWorld();

            await world.service[method](
                ADMIN,
                USER_ID,
                { reason: "  Motivo.  " },
                CONTEXT,
            );

            expect(world.auditLogger.recordAdminAction).toHaveBeenCalledWith(
                {
                    admin: ADMIN,
                    action,
                    entityType: "USER",
                    entityId: USER_ID,
                    beforeData: { isActive: storedIsActive },
                    afterData: { isActive: nextIsActive },
                    reason: "Motivo.",
                    context: CONTEXT,
                },
                TRANSACTION_CLIENT,
            );
        });

        it.each([undefined, "", "   "])(
            "refuses the reason %j (RN108)",
            async (reason) => {
                const world = createActionWorld();

                await expect(
                    world.service[method](ADMIN, USER_ID, { reason }, CONTEXT),
                ).rejects.toThrow(ValidationError);
                expect(world.transactionRunner.run).not.toHaveBeenCalled();
            },
        );

        it("refuses a user that is not an administrator", async () => {
            const world = createActionWorld();

            await expect(
                world.service[method](
                    MANAGER,
                    USER_ID,
                    { reason: "Motivo." },
                    CONTEXT,
                ),
            ).rejects.toThrow(ForbiddenError);
            expect(world.transactionRunner.run).not.toHaveBeenCalled();
        });

        it("answers 404 for an unknown user", async () => {
            const world = createWorld({ storedUser: null });

            await expect(
                world.service[method](
                    ADMIN,
                    USER_ID,
                    { reason: "Motivo." },
                    CONTEXT,
                ),
            ).rejects.toMatchObject({
                name: "NotFoundError",
                code: "USER_NOT_FOUND",
            });
            expect(world.auditLogger.recordAdminAction).not.toHaveBeenCalled();
        });

        it("refuses a user already in the target status", async () => {
            const world = createWorld({
                storedUser: buildUser({ isActive: nextIsActive }),
            });

            await expect(
                world.service[method](
                    ADMIN,
                    USER_ID,
                    { reason: "Motivo." },
                    CONTEXT,
                ),
            ).rejects.toMatchObject({
                name: "ConflictError",
                code: "INVALID_USER_STATUS",
            });
            expect(
                world.userRepository.updateActiveIfCurrent,
            ).not.toHaveBeenCalled();
            expect(world.auditLogger.recordAdminAction).not.toHaveBeenCalled();
        });

        it("refuses when another admin changed the status meanwhile", async () => {
            const world = createActionWorld({ wasUpdated: false });

            await expect(
                world.service[method](
                    ADMIN,
                    USER_ID,
                    { reason: "Motivo." },
                    CONTEXT,
                ),
            ).rejects.toMatchObject({ code: "INVALID_USER_STATUS" });
            expect(world.auditLogger.recordAdminAction).not.toHaveBeenCalled();
        });

        it("propagates an audit failure so the transaction rolls back", async () => {
            const world = createActionWorld();
            const failure = new Error("audit down");
            world.auditLogger.recordAdminAction.mockRejectedValueOnce(failure);

            await expect(
                world.service[method](
                    ADMIN,
                    USER_ID,
                    { reason: "Motivo." },
                    CONTEXT,
                ),
            ).rejects.toBe(failure);
        });
    },
);

describe("adminUserService.deactivateUser self-deactivation", () => {
    it("refuses an administrator deactivating itself", async () => {
        const world = createWorld({
            storedUser: buildUser({ id: ADMIN.id, role: "ADMIN" }),
        });

        await expect(
            world.service.deactivateUser(
                ADMIN,
                ADMIN.id,
                { reason: "Motivo." },
                CONTEXT,
            ),
        ).rejects.toMatchObject({
            name: "ConflictError",
            code: "CANNOT_DEACTIVATE_SELF",
        });
        expect(world.transactionRunner.run).not.toHaveBeenCalled();
    });

    it("lets an administrator deactivate another administrator", async () => {
        const world = createWorld({
            storedUser: buildUser({ role: "ADMIN" }),
        });

        const user = await world.service.deactivateUser(
            ADMIN,
            USER_ID,
            { reason: "Motivo." },
            CONTEXT,
        );

        expect(user.isActive).toBe(false);
    });
});
