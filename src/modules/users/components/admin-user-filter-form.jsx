import Link from "next/link";
import { Button } from "../../../components/ui/button.jsx";
import { FormField } from "../../../components/ui/form-field.jsx";
import { Input } from "../../../components/ui/input.jsx";
import { Select } from "../../../components/ui/select.jsx";
import { ADMIN_USER_SEARCH_MAX_LENGTH } from "../../../schemas/user-schemas.js";
import { ADMIN_USERS_PATH } from "../admin-user-filters.js";
import { USER_ROLE_OPTIONS } from "../user-role-labels.js";

const CLEAR_LINK_CLASS =
    "inline-flex h-10 items-center justify-center rounded-control border border-border bg-surface px-4 text-sm font-medium text-foreground hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

export function AdminUserFilterForm({ filters = {} }) {
    return (
        <form
            method="get"
            action={ADMIN_USERS_PATH}
            aria-label="Filtrar usuários"
            className="rounded-card border-border bg-surface flex flex-col gap-4 border p-4"
        >
            <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Buscar por nome ou e-mail">
                    <Input
                        id="admin-user-filter-q"
                        type="search"
                        name="q"
                        maxLength={ADMIN_USER_SEARCH_MAX_LENGTH}
                        defaultValue={filters.q ?? ""}
                    />
                </FormField>
                <FormField label="Papel">
                    <Select
                        id="admin-user-filter-role"
                        name="role"
                        placeholder="Todos"
                        options={USER_ROLE_OPTIONS}
                        defaultValue={filters.role ?? ""}
                    />
                </FormField>
            </div>
            <div className="flex flex-wrap gap-2">
                <Button type="submit">Filtrar</Button>
                <Link href={ADMIN_USERS_PATH} className={CLEAR_LINK_CLASS}>
                    Limpar filtros
                </Link>
            </div>
        </form>
    );
}
