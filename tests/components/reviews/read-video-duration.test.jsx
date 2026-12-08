import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readVideoDuration } from "../../../src/modules/reviews/review-media-files.js";

const OBJECT_URL = "blob:http://localhost/video";

function captureCreatedVideo() {
    const createElement = document.createElement.bind(document);
    let created = null;
    vi.spyOn(document, "createElement").mockImplementation((tagName) => {
        const element = createElement(tagName);
        if (tagName === "video") {
            created = element;
        }
        return element;
    });
    return () => created;
}

describe("readVideoDuration", () => {
    beforeEach(() => {
        URL.createObjectURL = vi.fn(() => OBJECT_URL);
        URL.revokeObjectURL = vi.fn();
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("reads the duration from the video metadata and frees the URL", async () => {
        const getVideo = captureCreatedVideo();
        const file = new File(["video"], "a.mp4", { type: "video/mp4" });

        const pending = readVideoDuration(file);
        const video = getVideo();
        Object.defineProperty(video, "duration", { value: 7.5 });
        video.dispatchEvent(new Event("loadedmetadata"));

        await expect(pending).resolves.toBe(7.5);
        expect(URL.createObjectURL).toHaveBeenCalledWith(file);
        expect(URL.revokeObjectURL).toHaveBeenCalledWith(OBJECT_URL);
    });

    it("answers null when the video cannot be read", async () => {
        const getVideo = captureCreatedVideo();

        const pending = readVideoDuration(
            new File(["x"], "a.mov", { type: "video/quicktime" }),
        );
        getVideo().dispatchEvent(new Event("error"));

        await expect(pending).resolves.toBeNull();
        expect(URL.revokeObjectURL).toHaveBeenCalledWith(OBJECT_URL);
    });
});
