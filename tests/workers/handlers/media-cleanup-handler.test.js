import { describe, expect, it, vi } from "vitest";
import { createMediaCleanupHandler } from "../../../src/workers/handlers/media-cleanup-handler.js";

function buildHandler() {
    const mediaCleanupService = {
        removeOrphanUploads: vi.fn(async () => ({
            removedCount: 1,
            failedCount: 0,
        })),
    };
    return {
        mediaCleanupService,
        handler: createMediaCleanupHandler({ mediaCleanupService }),
    };
}

describe("createMediaCleanupHandler", () => {
    it("removes the orphan uploads", async () => {
        const { handler, mediaCleanupService } = buildHandler();

        await handler.handle({});

        expect(handler.type).toBe("media.cleanup");
        expect(mediaCleanupService.removeOrphanUploads).toHaveBeenCalledTimes(
            1,
        );
    });

    it("lets a failure reach the worker so the job is retried", async () => {
        const { handler, mediaCleanupService } = buildHandler();
        mediaCleanupService.removeOrphanUploads.mockRejectedValue(
            new Error("Cloudinary down"),
        );

        await expect(handler.handle({})).rejects.toThrow("Cloudinary down");
    });

    it("accepts only an empty payload", () => {
        const { handler } = buildHandler();

        expect(handler.payloadSchema.safeParse({}).success).toBe(true);
        expect(handler.payloadSchema.safeParse({ id: "x" }).success).toBe(
            false,
        );
    });
});
