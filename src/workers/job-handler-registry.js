import { JOB_REDACTED_VALUE } from "../constants/job-execution.js";
import { JOB_QUEUE_NAMES } from "../modules/jobs/job-queues.js";

function assertValidHandler(handler) {
    if (!JOB_QUEUE_NAMES.includes(handler.type)) {
        throw new Error(`Unknown job type: ${handler.type}`);
    }
    if (typeof handler.payloadSchema?.safeParseAsync !== "function") {
        throw new Error(`Job handler ${handler.type} needs a payloadSchema`);
    }
    if (typeof handler.handle !== "function") {
        throw new Error(`Job handler ${handler.type} needs a handle function`);
    }
}

export function createJobHandlerRegistry(handlers) {
    const handlersByType = new Map();
    for (const handler of handlers) {
        assertValidHandler(handler);
        if (handlersByType.has(handler.type)) {
            throw new Error(`Duplicate job handler: ${handler.type}`);
        }
        handlersByType.set(handler.type, handler);
    }

    return Object.freeze({
        types: Object.freeze([...handlersByType.keys()]),
        get: (type) => handlersByType.get(type),
    });
}

function maskPath(target, path) {
    const keys = path.split(".");
    const lastKey = keys.pop();
    const parent = keys.reduce((current, key) => current?.[key], target);
    const canMask =
        parent !== null &&
        typeof parent === "object" &&
        Object.hasOwn(parent, lastKey);
    if (canMask) {
        parent[lastKey] = JOB_REDACTED_VALUE;
    }
}

export function maskSensitiveFields(payload, sensitiveFields = []) {
    const masked = structuredClone(payload);
    for (const path of sensitiveFields) {
        maskPath(masked, path);
    }
    return masked;
}
