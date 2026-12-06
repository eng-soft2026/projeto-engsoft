import AxeBuilder from "@axe-core/playwright";
import { expect } from "@playwright/test";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];
const BLOCKING_IMPACTS = new Set(["serious", "critical"]);

export const A11Y_EXCEPTIONS = [];

function isAllowedViolation(violation, node) {
    return A11Y_EXCEPTIONS.some(
        (exception) =>
            exception.ruleId === violation.id &&
            (!exception.selector ||
                node.target.join(" ") === exception.selector),
    );
}

function listBlockingViolations(violations) {
    return violations
        .filter((violation) => BLOCKING_IMPACTS.has(violation.impact))
        .flatMap((violation) =>
            violation.nodes
                .filter((node) => !isAllowedViolation(violation, node))
                .map((node) => ({
                    ruleId: violation.id,
                    impact: violation.impact,
                    help: violation.help,
                    target: node.target.join(" "),
                })),
        );
}

export async function expectNoSeriousViolations(page) {
    const { violations } = await new AxeBuilder({ page })
        .withTags(WCAG_TAGS)
        .analyze();

    expect(listBlockingViolations(violations)).toEqual([]);
}
