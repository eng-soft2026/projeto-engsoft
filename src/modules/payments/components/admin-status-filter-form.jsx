import { Button } from "../../../components/ui/button.jsx";
import { FormField } from "../../../components/ui/form-field.jsx";
import { Select } from "../../../components/ui/select.jsx";

export function AdminStatusFilterForm({ action, label, id, options, status }) {
    return (
        <form
            method="get"
            action={action}
            aria-label={label}
            className="rounded-card border-border bg-surface flex flex-col gap-4 border p-4 sm:flex-row sm:items-end"
        >
            <FormField label="Status" className="sm:w-72">
                <Select
                    id={id}
                    name="status"
                    placeholder="Todos os status"
                    options={options}
                    defaultValue={status ?? ""}
                />
            </FormField>
            <Button type="submit">Filtrar</Button>
        </form>
    );
}
