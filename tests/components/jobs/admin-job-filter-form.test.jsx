import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AdminJobFilterForm } from "../../../src/modules/jobs/components/admin-job-filter-form.jsx";
import {
    ADMIN_JOB_STATUS_OPTIONS,
    ADMIN_JOB_TYPE_OPTIONS,
    DEFAULT_ADMIN_JOB_STATUS,
} from "../../../src/modules/jobs/admin-job-labels.js";

describe("AdminJobFilterForm", () => {
    it("starts with the default status and every type", () => {
        render(<AdminJobFilterForm />);

        expect(
            screen.getByRole("form", { name: "Filtrar jobs com erro" }),
        ).toHaveAttribute("action", "/admin/jobs");
        expect(screen.getByLabelText("Situação")).toHaveValue(
            DEFAULT_ADMIN_JOB_STATUS,
        );
        expect(screen.getByLabelText("Tipo")).toHaveValue("");
    });

    it("keeps the selected filters", () => {
        const status = ADMIN_JOB_STATUS_OPTIONS.at(-1).value;
        const type = ADMIN_JOB_TYPE_OPTIONS[0].value;

        render(<AdminJobFilterForm filters={{ status, type }} />);

        expect(screen.getByLabelText("Situação")).toHaveValue(status);
        expect(screen.getByLabelText("Tipo")).toHaveValue(type);
    });
});
