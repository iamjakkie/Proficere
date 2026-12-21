import { AppError, parseYoutubeUrl } from "@progress-island/shared";

const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36";

export type YoutubeOembed = {
  title: string;
};

export type PlaylistVideo = {
  youtubeId: string;
  title: string;
  durationSeconds: number | null;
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
  const videos: PlaylistVideo[] = [];
  let from = 0;
  while (videos.length < 500) {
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
  return videos;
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
  return playlistVideosFromHtml(await response.text());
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
  return parts.reduce((sum, part) => sum * 60 + part, 0);
}
