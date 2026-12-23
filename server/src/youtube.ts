import { AppError, parseYoutubeUrl } from "@progress-island/shared";

const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36";
const PLAYLIST_PAGE_LIMIT = 20;
const PLAYLIST_VIDEO_LIMIT = 500;

export type YoutubeOembed = {
  title: string;
};

export type PlaylistVideo = {
  youtubeId: string;
  title: string;
  durationSeconds: number | null;
};

type PlaylistPage = {
  videos: PlaylistVideo[];
  continuation: string | null;
  apiKey: string | null;
  clientVersion: string | null;
};

/** Public length of one YouTube video, in seconds. Null when the page withholds it. */
export async function fetchYoutubeDuration(videoId: string, fetchImpl: typeof fetch = fetch): Promise<number | null> {
  let response: Response;
  try {
    response = await fetchImpl(`https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`, {
      redirect: "follow",
      signal: AbortSignal.timeout(8000),
      headers: { Accept: "text/html", "User-Agent": BROWSER_UA },
    });
  } catch {
    return null;
  }
  if (!response.ok) return null;
  const html = await response.text();
  const length = html.match(/"lengthSeconds":"(\d+)"/)?.[1];
  const seconds = length ? Number(length) : 0;
  return Number.isInteger(seconds) && seconds > 0 ? seconds : null;
}

/** Public title for a YouTube link. Nothing is invented when YouTube withholds it. */
export async function fetchYoutubeTitle(url: string, fetchImpl: typeof fetch = fetch): Promise<string | null> {
  const target = parseYoutubeUrl(url);
  if (!target) return null;
  let response: Response;
  try {
    const oembed = new URL("https://www.youtube.com/oembed");
    oembed.searchParams.set("url", target.url);
    oembed.searchParams.set("format", "json");
    response = await fetchImpl(oembed, {
      redirect: "follow",
      signal: AbortSignal.timeout(8000),
      headers: { Accept: "application/json", "User-Agent": BROWSER_UA },
    });
  } catch {
    return null;
  }
  if (!response.ok) return null;
  const body = (await response.json().catch(() => null)) as { title?: unknown } | null;
  const title = typeof body?.title === "string" ? body.title.replace(/\s+/g, " ").trim() : "";
  return title.length >= 1 && title.length <= 180 ? title : null;
}

/** Video titles and lengths that are actually on the public playlist page. */
export function playlistVideosFromHtml(html: string): PlaylistVideo[] {
  return playlistPageFromHtml(html).videos;
}

export function playlistPageFromHtml(html: string): PlaylistPage {
  const videos: PlaylistVideo[] = [];
  const data = ytInitialData(html);
  if (data) collectPlaylistVideos(data, videos);
  if (!videos.length) collectLegacyPlaylistVideos(html, videos);
  return {
    videos,
    continuation: data ? continuationToken(data) : null,
    apiKey: html.match(/"INNERTUBE_API_KEY":"([^"]+)"/)?.[1] ?? null,
    clientVersion: html.match(/"INNERTUBE_CONTEXT_CLIENT_VERSION":"([^"]+)"/)?.[1] ?? null,
  };
}

export async function fetchPlaylistVideos(playlistId: string, fetchImpl: typeof fetch = fetch): Promise<PlaylistVideo[]> {
  let response: Response;
  try {
    response = await fetchImpl(`https://www.youtube.com/playlist?list=${encodeURIComponent(playlistId)}`, {
      redirect: "follow",
      signal: AbortSignal.timeout(12000),
      headers: { Accept: "text/html", "User-Agent": BROWSER_UA },
    });
  } catch {
    throw new AppError(
      "Could not read that playlist. Open it here and the player can list the videos.",
      "playlist_blocked",
      400,
    );
  }
  if (!response.ok) {
    throw new AppError(
      "YouTube did not share that playlist. Open it here and the player can list the videos.",
      "playlist_blocked",
      400,
    );
  }
  const first = playlistPageFromHtml(await response.text());
  const videos = [...first.videos];
  let token = first.continuation;
  let pages = 1;
  while (token && first.apiKey && pages < PLAYLIST_PAGE_LIMIT && videos.length < PLAYLIST_VIDEO_LIMIT) {
    const next = await fetchPlaylistContinuation(token, first.apiKey, first.clientVersion, fetchImpl);
    if (!next) break;
    for (const video of next.videos) {
      if (videos.some((item) => item.youtubeId === video.youtubeId)) continue;
      videos.push(video);
      if (videos.length >= PLAYLIST_VIDEO_LIMIT) break;
    }
    if (!next.continuation || next.continuation === token) break;
    token = next.continuation;
    pages += 1;
  }
  return videos;
}

async function fetchPlaylistContinuation(
  token: string,
  apiKey: string,
  clientVersion: string | null,
  fetchImpl: typeof fetch,
): Promise<PlaylistPage | null> {
  let response: Response;
  try {
    response = await fetchImpl(`https://www.youtube.com/youtubei/v1/browse?key=${encodeURIComponent(apiKey)}`, {
      method: "POST",
      redirect: "follow",
      signal: AbortSignal.timeout(12000),
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "User-Agent": BROWSER_UA,
        Origin: "https://www.youtube.com",
      },
      body: JSON.stringify({
        context: {
          client: {
            clientName: "WEB",
            clientVersion: clientVersion || "2.20240101.00.00",
            hl: "en",
          },
        },
        continuation: token,
      }),
    });
  } catch {
    return null;
  }
  if (!response.ok) return null;
  const body = await response.json().catch(() => null);
  if (!body) return null;
  const videos: PlaylistVideo[] = [];
  collectPlaylistVideos(body, videos);
  return {
    videos,
    continuation: continuationToken(body),
    apiKey,
    clientVersion,
  };
}

function ytInitialData(html: string): unknown | null {
  const match = html.match(/var ytInitialData = (\{.*?\});<\/script>/s);
  if (!match?.[1]) return null;
  try {
    return JSON.parse(match[1]) as unknown;
  } catch {
    return null;
  }
}

function collectPlaylistVideos(node: unknown, videos: PlaylistVideo[]): void {
  if (videos.length >= PLAYLIST_VIDEO_LIMIT || node == null) return;
  if (Array.isArray(node)) {
    for (const item of node) collectPlaylistVideos(item, videos);
    return;
  }
  if (typeof node !== "object") return;
  const record = node as Record<string, unknown>;
  if (record.playlistVideoRenderer && typeof record.playlistVideoRenderer === "object") {
    pushLegacy(record.playlistVideoRenderer as Record<string, unknown>, videos);
  }
  if (record.lockupViewModel && typeof record.lockupViewModel === "object") {
    pushLockup(record.lockupViewModel as Record<string, unknown>, videos);
  }
  for (const value of Object.values(record)) collectPlaylistVideos(value, videos);
}

function collectLegacyPlaylistVideos(html: string, videos: PlaylistVideo[]): void {
  let from = 0;
  while (videos.length < PLAYLIST_VIDEO_LIMIT) {
    const start = html.indexOf('"playlistVideoRenderer"', from);
    if (start < 0) break;
    const block = html.slice(start, start + 2500);
    from = start + 24;
    const youtubeId = block.match(/"videoId":"([A-Za-z0-9_-]{11})"/)?.[1];
    const title = decodeJson(
      block.match(/"title":\{"runs":\[\{"text":"((?:\\.|[^"\\])*)"\}\]/)?.[1] ??
        block.match(/"title":\{"simpleText":"((?:\\.|[^"\\])*)"\}/)?.[1] ??
        "",
    );
    if (!youtubeId || title.length < 1) continue;
    if (videos.some((item) => item.youtubeId === youtubeId)) continue;
    const length = block.match(/"lengthSeconds":"(\d+)"/)?.[1];
    const clock = block.match(/"lengthText":\{"simpleText":"([^"]+)"/)?.[1];
    videos.push({
      youtubeId,
      title: title.slice(0, 180),
      durationSeconds: length ? Number(length) : clockSeconds(clock),
    });
  }
}

function pushLegacy(renderer: Record<string, unknown>, videos: PlaylistVideo[]): void {
  const youtubeId = typeof renderer.videoId === "string" ? renderer.videoId : "";
  const title = textOf(renderer.title);
  if (!/^[A-Za-z0-9_-]{11}$/.test(youtubeId) || !title) return;
  if (videos.some((item) => item.youtubeId === youtubeId)) return;
  const length = typeof renderer.lengthSeconds === "string" ? Number(renderer.lengthSeconds) : null;
  videos.push({
    youtubeId,
    title: title.slice(0, 180),
    durationSeconds: length && length > 0 ? length : clockSeconds(textOf(renderer.lengthText) || undefined),
  });
}

function pushLockup(lockup: Record<string, unknown>, videos: PlaylistVideo[]): void {
  if (lockup.contentType && lockup.contentType !== "LOCKUP_CONTENT_TYPE_VIDEO") return;
  const youtubeId = typeof lockup.contentId === "string" ? lockup.contentId : "";
  const metadata = lockup.metadata as Record<string, unknown> | undefined;
  const view = metadata?.lockupMetadataViewModel as Record<string, unknown> | undefined;
  const title = textOf(view?.title);
  if (!/^[A-Za-z0-9_-]{11}$/.test(youtubeId) || !title) return;
  if (videos.some((item) => item.youtubeId === youtubeId)) return;
  videos.push({
    youtubeId,
    title: title.slice(0, 180),
    durationSeconds: lockupDuration(lockup),
  });
}

function lockupDuration(lockup: Record<string, unknown>): number | null {
  const image = lockup.contentImage as Record<string, unknown> | undefined;
  const thumb = image?.thumbnailViewModel as Record<string, unknown> | undefined;
  const overlays = Array.isArray(thumb?.overlays) ? thumb.overlays : [];
  for (const overlay of overlays) {
    if (!overlay || typeof overlay !== "object") continue;
    const bottom = (overlay as Record<string, unknown>).thumbnailBottomOverlayViewModel as
      | Record<string, unknown>
      | undefined;
    const badges = Array.isArray(bottom?.badges) ? bottom.badges : [];
    for (const badge of badges) {
      if (!badge || typeof badge !== "object") continue;
      const view = (badge as Record<string, unknown>).thumbnailBadgeViewModel as Record<string, unknown> | undefined;
      const seconds = clockSeconds(typeof view?.text === "string" ? view.text : undefined);
      if (seconds) return seconds;
    }
  }
  return null;
}

function continuationToken(node: unknown): string | null {
  if (node == null) return null;
  if (Array.isArray(node)) {
    for (const item of node) {
      const token = continuationToken(item);
      if (token) return token;
    }
    return null;
  }
  if (typeof node !== "object") return null;
  const record = node as Record<string, unknown>;
  const command = record.continuationCommand as Record<string, unknown> | undefined;
  if (
    command &&
    typeof command.token === "string" &&
    command.token &&
    (command.request == null || command.request === "CONTINUATION_REQUEST_TYPE_BROWSE")
  ) {
    return command.token;
  }
  for (const value of Object.values(record)) {
    const token = continuationToken(value);
    if (token) return token;
  }
  return null;
}

function textOf(value: unknown): string {
  if (!value) return "";
  if (typeof value === "string") return value.replace(/\s+/g, " ").trim();
  if (typeof value !== "object") return "";
  const record = value as Record<string, unknown>;
  if (typeof record.content === "string") return record.content.replace(/\s+/g, " ").trim();
  if (typeof record.simpleText === "string") return record.simpleText.replace(/\s+/g, " ").trim();
  if (Array.isArray(record.runs)) {
    return record.runs
      .map((run) => (run && typeof run === "object" && typeof (run as { text?: unknown }).text === "string" ? (run as { text: string }).text : ""))
      .join("")
      .replace(/\s+/g, " ")
      .trim();
  }
  return "";
}

function decodeJson(value: string): string {
  try {
    return JSON.parse(`"${value}"`) as string;
  } catch {
    return value.replace(/\\u0026/g, "&").replace(/\\"/g, '"').replace(/\s+/g, " ").trim();
  }
}

function clockSeconds(value: string | undefined): number | null {
  if (!value) return null;
  const parts = value.split(":").map((part) => Number(part));
  if (!parts.length || parts.some((part) => !Number.isInteger(part) || part < 0)) return null;
  const seconds = parts.reduce((sum, part) => sum * 60 + part, 0);
  return seconds > 0 ? seconds : null;
}
