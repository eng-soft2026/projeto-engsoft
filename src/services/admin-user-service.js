import { AUDIT_ACTIONS, AUDIT_ENTITY_TYPES } from "../constants/audit.js";
import { DEFAULT_PAGE_SIZE } from "../constants/pagination.js";
import { USER_ROLES } from "../constants/user-roles.js";
import {
    ConflictError,
    ERROR_CODES,
    ForbiddenError,
    NotFoundError,
} from "../lib/errors.js";
import { buildPageMeta, getSkipTake } from "../lib/pagination.js";
import { transactionRunner as defaultTransactionRunner } from "../lib/transaction.js";
import {
    auditLogger as defaultAuditLogger,
    normalizeAuditReason,
} from "../modules/audit/audit-logger.js";
import { userRepository as defaultUserRepository } from "../repositories/user-repository.js";

function assertAdmin(user) {
    if (user.role !== USER_ROLES.ADMIN) {
        throw new ForbiddenError(
            "Você não tem permissão para acessar este recurso.",
        );
    }
}

function createUserNotFoundError() {
    return new NotFoundError(
        ERROR_CODES.USER_NOT_FOUND,
        "Usuário não encontrado.",
    );
}

function createInvalidUserStatusError() {
    return new ConflictError(
        ERROR_CODES.INVALID_USER_STATUS,
        "Esta ação não é permitida no status atual do usuário.",
    );
}

function createCannotDeactivateSelfError() {
    return new ConflictError(
        ERROR_CODES.CANNOT_DEACTIVATE_SELF,
        "Você não pode desativar a sua própria conta.",
    );
}

export function createAdminUserService({
    userRepository,
    auditLogger,
    transactionRunner,
}) {
    async function listUsers(
        admin,
        { role, q, page = 1, pageSize = DEFAULT_PAGE_SIZE } = {},
    ) {
        assertAdmin(admin);
        const skipTake = getSkipTake({ page, pageSize });
        const [items, total] = await Promise.all([
            userRepository.listForAdmin({ role, q, ...skipTake }),
            userRepository.countForAdmin({ role, q }),
        ]);
        return { items, ...buildPageMeta({ page, pageSize, total }) };
    }

    async function changeActiveStatus({
        admin,
        userId,
        nextIsActive,
        auditAction,
        reason,
        context,
    }) {
        assertAdmin(admin);
        const normalizedReason = normalizeAuditReason(reason);
        if (!nextIsActive && userId === admin.id) {
            throw createCannotDeactivateSelfError();
        }

        return transactionRunner.run(async (client) => {
            const user = await userRepository.findAdminViewById(userId, client);
            if (!user) {
                throw createUserNotFoundError();
            }
            if (user.isActive === nextIsActive) {
                throw createInvalidUserStatusError();
            }

            const wasUpdated = await userRepository.updateActiveIfCurrent(
                userId,
                user.isActive,
                nextIsActive,
                client,
            );
            if (!wasUpdated) {
                throw createInvalidUserStatusError();
            }

            await auditLogger.recordAdminAction(
                {
                    admin,
                    action: auditAction,
                    entityType: AUDIT_ENTITY_TYPES.USER,
                    entityId: userId,
                    beforeData: { isActive: user.isActive },
                    afterData: { isActive: nextIsActive },
                    reason: normalizedReason,
                    context,
                },
                client,
            );

            return userRepository.findAdminViewById(userId, client);
        });
    }

    function deactivateUser(admin, userId, { reason }, context) {
        return changeActiveStatus({
            admin,
            userId,
            nextIsActive: false,
            auditAction: AUDIT_ACTIONS.DEACTIVATE,
            reason,
            context,
        });
    }

    function reactivateUser(admin, userId, { reason }, context) {
        return changeActiveStatus({
            admin,
            userId,
            nextIsActive: true,
            auditAction: AUDIT_ACTIONS.REACTIVATE,
            reason,
            context,
        });
    }

    return Object.freeze({ listUsers, deactivateUser, reactivateUser });
}

export const adminUserService = createAdminUserService({
    userRepository: defaultUserRepository,
    auditLogger: defaultAuditLogger,
    transactionRunner: defaultTransactionRunner,
});
