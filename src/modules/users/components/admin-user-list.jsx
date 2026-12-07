import { Users } from "lucide-react";
import { Badge } from "../../../components/ui/badge.jsx";
import { EmptyState } from "../../../components/ui/empty-state.jsx";
import { Pagination } from "../../../components/ui/pagination.jsx";
import { BUSINESS_TIME_ZONE } from "../../../constants/time-zone.js";
import { buildAdminUsersHref } from "../admin-user-filters.js";
import { getUserRoleLabel } from "../user-role-labels.js";
import { AdminUserActionButton } from "./admin-user-action-button.jsx";

const CREATED_AT_FORMAT = new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeZone: BUSINESS_TIME_ZONE,
});

function AdminUserItem({ user, currentUserId }) {
    return (
        <li className="rounded-card border-border bg-surface flex flex-col gap-3 border p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-1">
                <p className="text-foreground font-medium">
                    {user.name}
                    {user.id === currentUserId && (
                        <span className="text-muted-foreground font-normal">
                            {" "}
                            (você)
                        </span>
                    )}
                </p>
                <p className="text-muted-foreground text-sm break-all">
                    {user.email}
                </p>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Badge tone="info">{getUserRoleLabel(user.role)}</Badge>
                    <Badge tone={user.isActive ? "success" : "danger"}>
                        {user.isActive ? "Ativo" : "Inativo"}
                    </Badge>
                    <span className="text-muted-foreground">
                        Cadastrado em{" "}
                        <time dateTime={new Date(user.createdAt).toISOString()}>
                            {CREATED_AT_FORMAT.format(new Date(user.createdAt))}
                        </time>
                    </span>
                </div>
            </div>
            <AdminUserActionButton user={user} currentUserId={currentUserId} />
        </li>
    );
}

export function AdminUserList({
    items,
    filters,
    page,
    pageSize,
    total,
    currentUserId,
}) {
    if (total === 0) {
        return (
            <EmptyState
                icon={Users}
                title="Nenhum usuário encontrado"
                description="Ajuste ou limpe os filtros para ver outros usuários."
            />
        );
    }

    return (
        <div className="flex flex-col gap-4">
            <ul className="flex flex-col gap-3">
                {items.map((user) => (
                    <AdminUserItem
                        key={user.id}
                        user={user}
                        currentUserId={currentUserId}
                    />
                ))}
            </ul>
            <Pagination
                page={page}
                pageSize={pageSize}
                total={total}
                buildHref={(nextPage) => buildAdminUsersHref(filters, nextPage)}
            />
        </div>
    );
}
