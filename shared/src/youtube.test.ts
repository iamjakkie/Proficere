import { describe, expect, it } from "vitest";
import {
  fieldFigure,
  formatWatchTime,
  parseYoutubeUrl,
  watchComplete,
  watchFill,
  watchSegments,
  watchTotals,
} from "./index.js";

describe("youtube links and watch time", () => {
  it("reads a video, a playlist, and a channel", () => {
    expect(parseYoutubeUrl("https://www.youtube.com/watch?v=dQw4w9wgGcQ")).toEqual({
      kind: "video",
      id: "dQw4w9wgGcQ",
      url: "https://www.youtube.com/watch?v=dQw4w9wgGcQ",
    });
    expect(parseYoutubeUrl("https://youtu.be/dQw4w9wgGcQ")?.kind).toBe("video");
    expect(parseYoutubeUrl("https://www.youtube.com/watch?v=dQw4w9wgGcQ&list=PLabc1234567")?.kind).toBe("video");
    expect(parseYoutubeUrl("https://www.youtube.com/playlist?list=PLabc1234567")).toEqual({
      kind: "playlist",
      id: "PLabc1234567",
      url: "https://www.youtube.com/playlist?list=PLabc1234567",
    });
    expect(parseYoutubeUrl("https://www.youtube.com/@3blue1brown")?.kind).toBe("channel");
    expect(parseYoutubeUrl("https://www.youtube.com/channel/UC1234567890123456789012")?.id).toBe(
      "UC1234567890123456789012",
    );
    expect(parseYoutubeUrl("https://example.edu/course")).toBeNull();
  });

  it("tracks furthest watch time in seconds and prints minutes", () => {
    expect(formatWatchTime(75)).toBe("1:15");
    expect(formatWatchTime(3723)).toBe("1:02:03");
    expect(watchFill(30, 120)).toBe(0.25);
    expect(watchFill(30, null)).toBe(0);
    expect(watchComplete(119, 120)).toBe(true);
    expect(watchComplete(100, 120)).toBe(false);
    expect(watchSegments([{ watchedSeconds: 60, durationSeconds: 120 }])).toEqual([0.5]);
    expect(watchSegments([])).toEqual([0]);
    expect(
      watchTotals([
        { watchedSeconds: 30, durationSeconds: 60 },
        { watchedSeconds: 10, durationSeconds: 40 },
      ]),
    ).toEqual({ watchedSeconds: 40, durationSeconds: 100 });
    expect(fieldFigure("video", [0.5], false, { watchedSeconds: 75, durationSeconds: 150 })).toBe("1:15/2:30");
  });
});
