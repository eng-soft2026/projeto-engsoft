import { createHash } from "node:crypto";

const UUID_VERSION = "8";
const UUID_VARIANT_MASK = 0x3;
const UUID_VARIANT_BITS = 0x8;
const UUID_SEGMENT_BOUNDARIES = Object.freeze([0, 8, 12, 16, 20, 32]);

export function createDeterministicUuid(...parts) {
    const digits = createHash("sha256")
        .update(parts.join(":"))
        .digest("hex")
        .slice(0, 32)
        .split("");
    digits[12] = UUID_VERSION;
    digits[16] = (
        (Number.parseInt(digits[16], 16) & UUID_VARIANT_MASK) |
        UUID_VARIANT_BITS
    ).toString(16);
    const hex = digits.join("");
    return UUID_SEGMENT_BOUNDARIES.slice(1)
        .map((end, index) => hex.slice(UUID_SEGMENT_BOUNDARIES[index], end))
        .join("-");
}
