import { z } from "zod";
import { JOB_TYPES } from "../../modules/jobs/job-queues.js";
import { mediaCleanupService as defaultMediaCleanupService } from "../../services/media-cleanup-service.js";

export function createMediaCleanupHandler({
    mediaCleanupService = defaultMediaCleanupService,
} = {}) {
    return Object.freeze({
        type: JOB_TYPES.MEDIA_CLEANUP,
        payloadSchema: z.object({}).strict(),
        async handle() {
            await mediaCleanupService.removeOrphanUploads();
        },
    });
}
