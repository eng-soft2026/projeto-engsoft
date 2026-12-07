import { USER_ROLES } from "../../../../constants/user-roles.js";
import { requirePageRole } from "../../../../modules/auth/guards.js";
import { readAdminUsersQuery } from "../../../../modules/users/admin-user-filters.js";
import { AdminUserFilterForm } from "../../../../modules/users/components/admin-user-filter-form.jsx";
import { AdminUserList } from "../../../../modules/users/components/admin-user-list.jsx";
import { adminUserService } from "../../../../services/admin-user-service.js";

export const metadata = { title: "Usuários | Reserva de Hotéis" };

export default async function AdminUsersPage({ searchParams }) {
    const admin = await requirePageRole([USER_ROLES.ADMIN]);
    const { filters, page, pageSize } = readAdminUsersQuery(await searchParams);
    const result = await adminUserService.listUsers(admin, {
        ...filters,
        page,
        pageSize,
    });

    return (
        <>
            <header className="flex flex-col gap-1">
                <h1 className="text-foreground text-2xl font-semibold">
                    Usuários
                </h1>
                <p className="text-muted-foreground text-sm">
                    Clientes, gestores de hotel e administradores. Desativar ou
                    reativar uma conta exige motivo e fica registrado na
                    auditoria.
                </p>
            </header>
            <AdminUserFilterForm filters={filters} />
            <AdminUserList
                items={result.items}
                filters={filters}
                page={page}
                pageSize={pageSize}
                total={result.total}
                currentUserId={admin.id}
            />
        </>
    );
}
