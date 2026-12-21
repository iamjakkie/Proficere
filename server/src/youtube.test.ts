import { describe, expect, it } from "vitest";
import { playlistVideosFromHtml } from "./youtube.js";

describe("playlist page titles", () => {
  it("reads video ids, titles, and lengths from the public playlist data", () => {
    const html = `{"playlistVideoRenderer":{"videoId":"dQw4w9wgGcQ","title":{"runs":[{"text":"First lecture"}]},"lengthSeconds":"125"}}
    {"playlistVideoRenderer":{"videoId":"oHg5SJYRHA0","title":{"simpleText":"Second lecture"},"lengthText":{"simpleText":"3:04"}}}`;
    expect(playlistVideosFromHtml(html)).toEqual([
      { youtubeId: "dQw4w9wgGcQ", title: "First lecture", durationSeconds: 125 },
      { youtubeId: "oHg5SJYRHA0", title: "Second lecture", durationSeconds: 184 },
    ]);
  });

  it("returns nothing when the page has no playlist videos", () => {
    expect(playlistVideosFromHtml("<html><body>Sign in</body></html>")).toEqual([]);
  });
});
