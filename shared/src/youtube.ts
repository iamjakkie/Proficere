import { z } from "zod";

export const videoKinds = ["video", "playlist", "channel"] as const;
export const VideoKindSchema = z.enum(videoKinds);
export type VideoKind = (typeof videoKinds)[number];

export const videoStatuses = ["not_started", "in_progress", "completed"] as const;
export const VideoStatusSchema = z.enum(videoStatuses);
export type VideoStatus = z.infer<typeof VideoStatusSchema>;

export const VideoSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  url: z.string(),
  kind: VideoKindSchema,
  youtubeId: z.string(),
  note: z.string().nullable(),
  category: z.string().nullable(),
  priority: z.enum(["none", "high", "top"]),
  parentId: z.string().uuid().nullable(),
  durationSeconds: z.number().int().nullable(),
  watchedSeconds: z.number().int().min(0),
  status: VideoStatusSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Video = z.infer<typeof VideoSchema>;

export const VideoItemSchema = z.object({
  id: z.string().uuid(),
  videoId: z.string().uuid(),
  youtubeId: z.string(),
  position: z.number().int(),
  title: z.string(),
  durationSeconds: z.number().int().nullable(),
  watchedSeconds: z.number().int().min(0),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type VideoItem = z.infer<typeof VideoItemSchema>;

export type YoutubeTarget = {
  kind: VideoKind;
  id: string;
  url: string;
};

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const PLAYLIST_ID = /^[A-Za-z0-9_-]{10,80}$/;
const CHANNEL_ID = /^UC[A-Za-z0-9_-]{22}$/;

function youtubeHost(hostname: string): boolean {
  const host = hostname.replace(/^www\./, "").toLowerCase();
  return host === "youtube.com" || host === "m.youtube.com" || host === "youtu.be" || host === "youtube-nocookie.com";
}

/** A YouTube video, playlist, or channel. A watch link stays one video even when it also names a playlist. */
export function parseYoutubeUrl(url: string): YoutubeTarget | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
  if (!youtubeHost(parsed.hostname)) return null;

  const host = parsed.hostname.replace(/^www\./, "").toLowerCase();
  const parts = parsed.pathname.split("/").filter(Boolean);

  if (host === "youtu.be") {
    const id = parts[0] ?? "";
    if (!VIDEO_ID.test(id)) return null;
    return { kind: "video", id, url: `https://www.youtube.com/watch?v=${id}` };
  }

  if (parts[0] === "playlist") {
    const list = parsed.searchParams.get("list") ?? "";
    if (!PLAYLIST_ID.test(list)) return null;
    return { kind: "playlist", id: list, url: `https://www.youtube.com/playlist?list=${list}` };
  }

  const watchId = parsed.searchParams.get("v") ?? "";
  if ((parts[0] === "watch" || parts.length === 0) && VIDEO_ID.test(watchId)) {
    return { kind: "video", id: watchId, url: `https://www.youtube.com/watch?v=${watchId}` };
  }

  if ((parts[0] === "embed" || parts[0] === "shorts" || parts[0] === "live" || parts[0] === "v") && VIDEO_ID.test(parts[1] ?? "")) {
    const id = parts[1]!;
    return { kind: "video", id, url: `https://www.youtube.com/watch?v=${id}` };
  }

  if (parts[0] === "channel" && CHANNEL_ID.test(parts[1] ?? "")) {
    const id = parts[1]!;
    return { kind: "channel", id, url: `https://www.youtube.com/channel/${id}` };
  }

  if (parts[0]?.startsWith("@") && parts[0].length > 1) {
    const handle = parts[0];
    return { kind: "channel", id: handle, url: `https://www.youtube.com/${handle}` };
  }

  if ((parts[0] === "c" || parts[0] === "user") && parts[1]) {
    return { kind: "channel", id: `${parts[0]}/${parts[1]}`, url: `https://www.youtube.com/${parts[0]}/${parts[1]}` };
  }

  return null;
}

/** Seconds as m:ss, or h:mm:ss once the length reaches an hour. */
export function formatWatchTime(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = seconds % 60;
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}

/** Furthest watched second over the known length. Unknown length stays at 0. */
export function watchFill(watchedSeconds: number, durationSeconds: number | null | undefined): number {
  if (!durationSeconds || durationSeconds <= 0) return 0;
  const watched = Math.max(0, watchedSeconds);
  return Math.min(1, watched / durationSeconds);
}

export function watchComplete(watchedSeconds: number, durationSeconds: number | null | undefined): boolean {
  if (!durationSeconds || durationSeconds <= 0) return false;
  return watchedSeconds >= durationSeconds - 1;
}

export type WatchPart = {
  watchedSeconds: number;
  durationSeconds: number | null;
};

/** One segment per video. A playlist or channel with no videos yet is one empty segment. */
export function watchSegments(parts: WatchPart[]): number[] {
  if (!parts.length) return [0];
  return parts.map((part) => watchFill(part.watchedSeconds, part.durationSeconds));
}

export function watchTotals(parts: WatchPart[]): { watchedSeconds: number; durationSeconds: number } {
  let watchedSeconds = 0;
  let durationSeconds = 0;
  for (const part of parts) {
    const duration = part.durationSeconds && part.durationSeconds > 0 ? part.durationSeconds : 0;
    durationSeconds += duration;
    watchedSeconds += duration ? Math.min(Math.max(0, part.watchedSeconds), duration) : 0;
  }
  return { watchedSeconds, durationSeconds };
}
