import { describe, expect, it } from "vitest";
import { playlistPageFromHtml, playlistVideosFromHtml } from "./youtube.js";

describe("playlist page titles", () => {
  it("reads video ids, titles, and lengths from the public playlist data", () => {
    const html = `{"playlistVideoRenderer":{"videoId":"dQw4w9wgGcQ","title":{"runs":[{"text":"First lecture"}]},"lengthSeconds":"125"}}
    {"playlistVideoRenderer":{"videoId":"oHg5SJYRHA0","title":{"simpleText":"Second lecture"},"lengthText":{"simpleText":"3:04"}}}`;
    expect(playlistVideosFromHtml(html)).toEqual([
      { youtubeId: "dQw4w9wgGcQ", title: "First lecture", durationSeconds: 125 },
      { youtubeId: "oHg5SJYRHA0", title: "Second lecture", durationSeconds: 184 },
    ]);
  });

  it("reads the current lockup playlist layout and its continuation", () => {
    const data = {
      contents: {
        itemSectionRenderer: {
          contents: [
            {
              lockupViewModel: {
                contentId: "doFowk4xj7Q",
                contentType: "LOCKUP_CONTENT_TYPE_VIDEO",
                metadata: { lockupMetadataViewModel: { title: { content: "Wordle solver" } } },
                contentImage: {
                  thumbnailViewModel: {
                    overlays: [
                      {
                        thumbnailBottomOverlayViewModel: {
                          badges: [{ thumbnailBadgeViewModel: { text: "6:08:52" } }],
                        },
                      },
                    ],
                  },
                },
              },
            },
          ],
        },
      },
      continuation: {
        continuationCommand: {
          token: "next-page",
          request: "CONTINUATION_REQUEST_TYPE_BROWSE",
        },
      },
    };
    const html = `<script>var ytInitialData = ${JSON.stringify(data)};</script>
      "INNERTUBE_API_KEY":"test-key"
      "INNERTUBE_CONTEXT_CLIENT_VERSION":"2.20261222.00.00"`;
    expect(playlistPageFromHtml(html)).toEqual({
      videos: [{ youtubeId: "doFowk4xj7Q", title: "Wordle solver", durationSeconds: 22132 }],
      continuation: "next-page",
      apiKey: "test-key",
      clientVersion: "2.20261222.00.00",
    });
  });

  it("returns nothing when the page has no playlist videos", () => {
    expect(playlistVideosFromHtml("<html><body>Sign in</body></html>")).toEqual([]);
  });
});
