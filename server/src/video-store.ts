import { v4 as uuid } from "uuid";
import {
  AppError,
  cleanPriority,
  parseYoutubeUrl,
  watchComplete,
  type Priority,
  type Video,
  type VideoItem,
  type VideoKind,
  type VideoStatus,
} from "@progress-island/shared";
import type { Db } from "./db.js";
import { listCategories, nowIso } from "./store.js";
import { fetchPlaylistVideos, fetchYoutubeDuration, fetchYoutubeTitle, type PlaylistVideo } from "./youtube.js";

function cleanAssignedCategory(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed || null;
}

function requireKnownCategory(db: Db, category: string | null): string | null {
  const value = category?.trim() || null;
  if (value && !listCategories(db).some((item) => item.id === value)) {
    throw new AppError("Unknown category.", "category", 400);
  }
  return value;
}

function mapVideo(row: Record<string, unknown>): Video {
  const kind = row.kind;
  const status = row.status;
  return {
    id: String(row.id),
    title: String(row.title),
    url: String(row.url),
    kind: kind === "playlist" || kind === "channel" ? kind : "video",
    youtubeId: String(row.youtube_id),
    note: (row.note as string | null) ?? null,
    category: cleanAssignedCategory(row.category),
    priority: cleanPriority(row.priority),
    parentId: (row.parent_id as string | null) ?? null,
    durationSeconds: row.duration_seconds == null ? null : Number(row.duration_seconds),
    watchedSeconds: Number(row.watched_seconds) || 0,
    status: status === "in_progress" || status === "completed" ? status : "not_started",
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapVideoItem(row: Record<string, unknown>): VideoItem {
  return {
    id: String(row.id),
    videoId: String(row.video_id),
    youtubeId: String(row.youtube_id),
    position: Number(row.position) || 0,
    title: String(row.title),
    durationSeconds: row.duration_seconds == null ? null : Number(row.duration_seconds),
    watchedSeconds: Number(row.watched_seconds) || 0,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function statusFor(watchedSeconds: number, durationSeconds: number | null): VideoStatus {
  if (watchComplete(watchedSeconds, durationSeconds)) return "completed";
  if (watchedSeconds > 0) return "in_progress";
  return "not_started";
}

export function listVideos(db: Db): Video[] {
  return (
    db.prepare("SELECT * FROM videos WHERE parent_id IS NULL ORDER BY updated_at DESC").all() as Record<string, unknown>[]
  ).map(mapVideo);
}

export function listChildVideos(db: Db, parentId: string): Video[] {
  return (
    db.prepare("SELECT * FROM videos WHERE parent_id = ? ORDER BY updated_at DESC").all(parentId) as Record<
      string,
      unknown
    >[]
  ).map(mapVideo);
}

export function getVideo(db: Db, id: string): Video {
  const row = db.prepare("SELECT * FROM videos WHERE id = ?").get(id) as Record<string, unknown> | undefined;
  if (!row) throw new AppError("Video not found.", "not_found", 404);
  return mapVideo(row);
}

export function listVideoItems(db: Db, videoId: string): VideoItem[] {
  return (
    db
      .prepare("SELECT * FROM video_items WHERE video_id = ? ORDER BY position ASC, created_at ASC")
      .all(videoId) as Record<string, unknown>[]
  ).map(mapVideoItem);
}

export async function createVideo(
  db: Db,
  input: { title?: string | null; url: string; note?: string | null; parentId?: string | null },
  fetchImpl: typeof fetch = fetch,
): Promise<Video> {
  const target = parseYoutubeUrl(input.url.trim());
  if (!target) throw new AppError("Enter a YouTube video, playlist, or channel link.", "invalid_url", 400);
  let parentId: string | null = null;
  if (input.parentId) {
    const parent = getVideo(db, input.parentId);
    if (parent.kind !== "channel") throw new AppError("Attach a video or playlist to a channel.", "validation", 400);
    if (target.kind === "channel") throw new AppError("A channel cannot be attached to another channel.", "validation", 400);
    parentId = parent.id;
  }
  const given = input.title?.trim() ?? "";
  const fetched = given ? null : await fetchYoutubeTitle(target.url, fetchImpl);
  const title = given || fetched || "";
  if (!title) throw new AppError("A video needs a title.", "validation", 400);
  const id = uuid();
  const ts = nowIso();
  db.prepare(
    `INSERT INTO videos (id, title, url, kind, youtube_id, note, parent_id, watched_seconds, status, priority, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0, 'not_started', 'none', ?, ?)`,
  ).run(id, title, target.url, target.kind, target.id, input.note?.trim() || null, parentId, ts, ts);
  if (target.kind === "video") {
    const duration = await fetchYoutubeDuration(target.id, fetchImpl);
    if (duration) {
      db.prepare("UPDATE videos SET duration_seconds = ?, updated_at = ? WHERE id = ?").run(duration, nowIso(), id);
    }
  }
  if (target.kind === "playlist") {
    await refreshPlaylistFromYoutube(db, id, fetchImpl);
  }
  return getVideo(db, id);
}

/** Load the public playlist videos when the shelf row has none yet. */
export async function refreshPlaylistFromYoutube(
  db: Db,
  videoId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<VideoItem[]> {
  const video = getVideo(db, videoId);
  if (video.kind !== "playlist") return listVideoItems(db, videoId);
  if (listVideoItems(db, videoId).length) return listVideoItems(db, videoId);
  try {
    const found = await fetchPlaylistVideos(video.youtubeId, fetchImpl);
    if (found.length) {
      await syncPlaylistItems(db, videoId, found, fetchImpl);
      for (const item of listVideoItems(db, videoId)) {
        if (item.durationSeconds && item.durationSeconds > 0) continue;
        const duration = await fetchYoutubeDuration(item.youtubeId, fetchImpl);
        if (!duration) continue;
        db.prepare("UPDATE video_items SET duration_seconds = ?, updated_at = ? WHERE id = ?").run(
          duration,
          nowIso(),
          item.id,
        );
      }
      refreshPlaylistProgress(db, videoId);
    }
  } catch {
    // Opening the playlist retries the public list.
  }
  return listVideoItems(db, videoId);
}

export function deleteVideo(db: Db, id: string): void {
  getVideo(db, id);
  const remove = db.transaction(() => {
    const children = listChildVideos(db, id);
    for (const child of children) {
      db.prepare("DELETE FROM video_items WHERE video_id = ?").run(child.id);
      db.prepare("DELETE FROM videos WHERE id = ?").run(child.id);
    }
    db.prepare("DELETE FROM video_items WHERE video_id = ?").run(id);
    db.prepare("DELETE FROM videos WHERE id = ?").run(id);
  });
  remove();
}

export function updateVideo(db: Db, id: string, patch: { title?: string; note?: string | null }): Video {
  const current = getVideo(db, id);
  const title = patch.title?.trim() || current.title;
  const note = patch.note === undefined ? current.note : patch.note?.trim() || null;
  db.prepare("UPDATE videos SET title = ?, note = ?, updated_at = ? WHERE id = ?").run(title, note, nowIso(), id);
  return getVideo(db, id);
}

export function setVideoCategory(db: Db, id: string, category: string | null): Video {
  getVideo(db, id);
  const value = requireKnownCategory(db, category);
  db.prepare("UPDATE videos SET category = ?, updated_at = ? WHERE id = ?").run(value, nowIso(), id);
  return getVideo(db, id);
}

export function setVideoPriority(db: Db, id: string, priority: Priority): Video {
  getVideo(db, id);
  db.prepare("UPDATE videos SET priority = ?, updated_at = ? WHERE id = ?").run(priority, nowIso(), id);
  return getVideo(db, id);
}

export async function syncPlaylistItems(
  db: Db,
  videoId: string,
  items: PlaylistVideo[],
  fetchImpl: typeof fetch = fetch,
): Promise<VideoItem[]> {
  const video = getVideo(db, videoId);
  if (video.kind !== "playlist") throw new AppError("Only a playlist stores a video list.", "validation", 400);
  const existing = listVideoItems(db, videoId);
  const byYoutube = new Map(existing.map((item) => [item.youtubeId, item]));
  const resolved: PlaylistVideo[] = [];
  for (const item of items) {
    const given = item.title.trim();
    const title = given || (await fetchYoutubeTitle(`https://www.youtube.com/watch?v=${item.youtubeId}`, fetchImpl)) || "";
    resolved.push({ ...item, title });
  }
  const ts = nowIso();
  const write = db.transaction(() => {
    resolved.forEach((item, index) => {
      const title = item.title.trim();
      if (!item.youtubeId || !title) return;
      const current = byYoutube.get(item.youtubeId);
      if (current) {
        const duration = item.durationSeconds && item.durationSeconds > 0 ? item.durationSeconds : current.durationSeconds;
        db.prepare(
          "UPDATE video_items SET position = ?, title = ?, duration_seconds = ?, updated_at = ? WHERE id = ?",
        ).run(index, title, duration, ts, current.id);
        return;
      }
      db.prepare(
        `INSERT INTO video_items (id, video_id, youtube_id, position, title, duration_seconds, watched_seconds, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`,
      ).run(uuid(), videoId, item.youtubeId, index, title, item.durationSeconds && item.durationSeconds > 0 ? item.durationSeconds : null, ts, ts);
    });
  });
  write();
  refreshPlaylistProgress(db, videoId);
  return listVideoItems(db, videoId);
}

export function recordVideoWatch(
  db: Db,
  id: string,
  input: { watchedSeconds: number; durationSeconds?: number | null; youtubeId?: string | null },
): { video: Video; items: VideoItem[] } {
  const video = getVideo(db, id);
  const watched = Math.max(0, Math.floor(input.watchedSeconds));
  const duration = input.durationSeconds && input.durationSeconds > 0 ? Math.floor(input.durationSeconds) : null;
  if (video.kind === "video") {
    const nextDuration = duration ?? video.durationSeconds;
    const nextWatched = nextDuration ? Math.min(Math.max(video.watchedSeconds, watched), nextDuration) : Math.max(video.watchedSeconds, watched);
    db.prepare(
      "UPDATE videos SET watched_seconds = ?, duration_seconds = ?, status = ?, updated_at = ? WHERE id = ?",
    ).run(nextWatched, nextDuration, statusFor(nextWatched, nextDuration), nowIso(), id);
    return { video: getVideo(db, id), items: [] };
  }
  if (video.kind !== "playlist") throw new AppError("Open a video or playlist to save watch time.", "validation", 400);
  const youtubeId = input.youtubeId?.trim() ?? "";
  if (!youtubeId) throw new AppError("Name the playlist video that was watched.", "validation", 400);
  const item = listVideoItems(db, id).find((row) => row.youtubeId === youtubeId);
  if (!item) throw new AppError("That playlist video is not stored yet.", "not_found", 404);
  const nextDuration = duration ?? item.durationSeconds;
  const nextWatched = nextDuration ? Math.min(Math.max(item.watchedSeconds, watched), nextDuration) : Math.max(item.watchedSeconds, watched);
  db.prepare("UPDATE video_items SET watched_seconds = ?, duration_seconds = ?, updated_at = ? WHERE id = ?").run(
    nextWatched,
    nextDuration,
    nowIso(),
    item.id,
  );
  refreshPlaylistProgress(db, id);
  return { video: getVideo(db, id), items: listVideoItems(db, id) };
}

function refreshPlaylistProgress(db: Db, videoId: string): void {
  const items = listVideoItems(db, videoId);
  const watched = items.reduce((sum, item) => sum + item.watchedSeconds, 0);
  const duration = items.every((item) => item.durationSeconds && item.durationSeconds > 0)
    ? items.reduce((sum, item) => sum + (item.durationSeconds ?? 0), 0)
    : null;
  const status: VideoStatus =
    items.length > 0 && items.every((item) => watchComplete(item.watchedSeconds, item.durationSeconds))
      ? "completed"
      : watched > 0
        ? "in_progress"
        : "not_started";
  db.prepare("UPDATE videos SET watched_seconds = ?, duration_seconds = ?, status = ?, updated_at = ? WHERE id = ?").run(
    watched,
    duration,
    status,
    nowIso(),
    videoId,
  );
}

export function videoWatchParts(db: Db, video: Video): { watchedSeconds: number; durationSeconds: number | null }[] {
  if (video.kind === "video") return [{ watchedSeconds: video.watchedSeconds, durationSeconds: video.durationSeconds }];
  if (video.kind === "playlist") {
    const items = listVideoItems(db, video.id);
    if (!items.length) return [];
    return items.map((item) => ({ watchedSeconds: item.watchedSeconds, durationSeconds: item.durationSeconds }));
  }
  const children = listChildVideos(db, video.id);
  if (!children.length) return [];
  return children.flatMap((child) => videoWatchParts(db, child));
}

export type { VideoKind };
