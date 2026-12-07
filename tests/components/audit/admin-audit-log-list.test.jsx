import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
    AUDIT_ACTIONS,
    AUDIT_ENTITY_TYPES,
    AUDIT_RESULTS,
} from "../../../src/constants/audit.js";
import { formatAuditDateTime } from "../../../src/modules/audit/audit-labels.js";
import { AdminAuditFilterForm } from "../../../src/modules/audit/components/admin-audit-filter-form.jsx";
import { AdminAuditLogList } from "../../../src/modules/audit/components/admin-audit-log-list.jsx";

const ACTOR_ID = "11111111-1111-4111-8111-111111111111";
const ENTITY_ID = "22222222-2222-4222-8222-222222222222";

const ADMIN_LOG = Object.freeze({
    id: "log-1",
    action: AUDIT_ACTIONS.BLOCK,
    entityType: AUDIT_ENTITY_TYPES.HOTEL,
    entityId: ENTITY_ID,
    beforeData: { status: "PUBLISHED" },
    afterData: { status: "BLOCKED" },
    reason: "Fotos inadequadas",
    result: AUDIT_RESULTS.SUCCESS,
    requestId: "request-1",
    createdAt: "2026-11-10T15:30:45.000Z",
    actor: { id: ACTOR_ID, name: "Ana Admin", email: "ana@example.com" },
});

const SYSTEM_LOG = Object.freeze({
    id: "log-2",
    action: AUDIT_ACTIONS.CANCEL,
    entityType: AUDIT_ENTITY_TYPES.RESERVATION,
    entityId: ENTITY_ID,
    beforeData: null,
    afterData: null,
    reason: null,
    result: AUDIT_RESULTS.FAILURE,
    requestId: null,
    createdAt: "2026-11-11T02:00:00.000Z",
    actor: null,
});

function renderList(props = {}) {
    return render(
        <AdminAuditLogList
            items={[ADMIN_LOG, SYSTEM_LOG]}
            filters={{}}
            page={1}
            pageSize={20}
            total={2}
            {...props}
        />,
    );
}

describe("formatAuditDateTime", () => {
    it("formats in pt-BR in the business time zone", () => {
        expect(formatAuditDateTime("2026-11-10T15:30:45.000Z")).toBe(
            "10/11/2026, 12:30:45",
        );
    });
});

describe("AdminAuditLogList", () => {
    it("shows an empty state when there are no records", () => {
        renderList({ items: [], total: 0 });

        expect(
            screen.getByRole("heading", {
                name: "Nenhum registro de auditoria encontrado",
            }),
        ).toBeInTheDocument();
    });

    it("shows action, entity, actor, date, result, reason and states", () => {
        renderList();

        expect(screen.getByText("Bloqueio · Hotel")).toBeInTheDocument();
        expect(screen.getByText("Fotos inadequadas")).toBeInTheDocument();
        expect(screen.getByText("Sucesso")).toBeInTheDocument();
        expect(screen.getByText(/10\/11\/2026, 12:30:45/)).toBeInTheDocument();
        expect(screen.getByText(/Requisição request-1/)).toBeInTheDocument();
        expect(screen.getByText(/"BLOCKED"/)).toBeInTheDocument();
        expect(screen.getByRole("link", { name: "Ana Admin" })).toHaveAttribute(
            "href",
            `/admin/audit?actor=${ACTOR_ID}`,
        );
    });

    it("labels records without actor as system and hides empty states", () => {
        renderList({ items: [SYSTEM_LOG], total: 1 });

        expect(screen.getByText("Sistema")).toBeInTheDocument();
        expect(screen.getByText("Falha")).toBeInTheDocument();
        expect(
            screen.queryByText("Estados anterior e posterior"),
        ).not.toBeInTheDocument();
    });

    it("keeps the filters in the pagination links", () => {
        renderList({
            filters: { action: AUDIT_ACTIONS.BLOCK },
            total: 45,
        });

        expect(
            screen.getByRole("link", { name: "Próxima página" }),
        ).toHaveAttribute("href", "/admin/audit?action=BLOCK&page=2");
    });

    it("offers no write action", () => {
        renderList();

        expect(screen.queryByRole("button")).not.toBeInTheDocument();
        expect(document.querySelector("form")).toBeNull();
    });
});

describe("AdminAuditFilterForm", () => {
    it("submits the filters by GET to the audit screen with current values", () => {
        render(
            <AdminAuditFilterForm
                filters={{
                    actor: ACTOR_ID,
                    action: AUDIT_ACTIONS.BLOCK,
                    from: "2026-11-01",
                }}
            />,
        );

        const form = screen.getByRole("form", {
            name: "Filtrar registros de auditoria",
        });
        expect(form).toHaveAttribute("method", "get");
        expect(form).toHaveAttribute("action", "/admin/audit");
        expect(screen.getByLabelText("ID do ator")).toHaveValue(ACTOR_ID);
        expect(screen.getByLabelText("Ação")).toHaveValue(AUDIT_ACTIONS.BLOCK);
        expect(screen.getByLabelText("De")).toHaveValue("2026-11-01");
        expect(screen.getByLabelText("Entidade")).toHaveValue("");
        expect(
            screen.getByRole("link", { name: "Limpar filtros" }),
        ).toHaveAttribute("href", "/admin/audit");
    });

    it("starts empty without filters", () => {
        render(<AdminAuditFilterForm />);

        expect(screen.getByLabelText("ID do ator")).toHaveValue("");
        expect(screen.getByLabelText("Resultado")).toHaveValue("");
        expect(screen.getByLabelText("Até")).toHaveValue("");
    });

    it("fills every filter field", () => {
        render(
            <AdminAuditFilterForm
                filters={{
                    entity: AUDIT_ENTITY_TYPES.USER,
                    entityId: ENTITY_ID,
                    result: AUDIT_RESULTS.FAILURE,
                    requestId: "request-1",
                    to: "2026-11-30",
                }}
            />,
        );

        expect(screen.getByLabelText("Entidade")).toHaveValue(
            AUDIT_ENTITY_TYPES.USER,
        );
        expect(screen.getByLabelText("ID da entidade")).toHaveValue(ENTITY_ID);
        expect(screen.getByLabelText("Resultado")).toHaveValue(
            AUDIT_RESULTS.FAILURE,
        );
        expect(screen.getByLabelText("ID da requisição")).toHaveValue(
            "request-1",
        );
        expect(screen.getByLabelText("Até")).toHaveValue("2026-11-30");
    });
});
