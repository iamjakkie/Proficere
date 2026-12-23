import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { BookCategory, Priority, Video } from "@progress-island/shared";
import { formatWatchTime, parseYoutubeUrl } from "@progress-island/shared";
import { api } from "../api";
import { CategorySelect } from "../CategorySelect";
import { PrioritySelect } from "../PrioritySelect";

type VideoRow = Video & { durationSeconds: number | null };

function kindLabel(kind: Video["kind"]): string {
  if (kind === "playlist") return "Playlist";
  if (kind === "channel") return "Channel";
  return "Video";
}

function progressLabel(item: VideoRow): string {
  if (item.durationSeconds && item.durationSeconds > 0) {
    return `${formatWatchTime(item.watchedSeconds)} / ${formatWatchTime(item.durationSeconds)}`;
  }
  if (item.watchedSeconds > 0) return formatWatchTime(item.watchedSeconds);
  return "Not started";
}

export function VideosPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState<VideoRow[]>([]);
  const [categories, setCategories] = useState<BookCategory[]>([]);
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const target = parseYoutubeUrl(url.trim());

  useEffect(() => {
    api<{ videos: VideoRow[] }>("/api/videos")
      .then((data) => setItems(data.videos))
      .catch((err: Error) => setError(err.message));
    api<{ categories: BookCategory[] }>("/api/categories")
      .then((data) => setCategories(data.categories))
      .catch((err: Error) => setError(err.message));
  }, []);

  async function assignCategory(item: VideoRow, category: string | null) {
    setError(null);
    const data = await api<{ video: Video }>(`/api/videos/${item.id}/category`, {
      method: "PUT",
      body: JSON.stringify({ category }),
    });
    setItems((current) => current.map((row) => (row.id === item.id ? { ...row, ...data.video } : row)));
  }

  async function assignPriority(item: VideoRow, priority: Priority) {
    setError(null);
    const data = await api<{ video: Video }>(`/api/videos/${item.id}/priority`, {
      method: "PUT",
      body: JSON.stringify({ priority }),
    });
    setItems((current) => current.map((row) => (row.id === item.id ? { ...row, ...data.video } : row)));
  }

  async function removeItem(item: VideoRow) {
    if (!window.confirm(`Delete ${item.title}? Its watch time is removed with it.`)) return;
    setError(null);
    try {
      await api(`/api/videos/${item.id}`, { method: "DELETE" });
      setItems((current) => current.filter((row) => row.id !== item.id));
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function addItem(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      const data = await api<{ video: Video }>("/api/videos", {
        method: "POST",
        body: JSON.stringify({ title: title.trim() || null, url: url.trim() }),
      });
      navigate(data.video.kind === "video" ? `/videos/${data.video.id}/watch` : `/videos/${data.video.id}`);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <div className="stack">
      <section className="card video-shelf">
        <h1>Videos</h1>
        <p className="muted">
          YouTube videos, playlists, and channels. A video opens in the player here. A playlist lists its videos so you
          can open each one; progress is the watched length over the combined length. A channel stays one link; attach the
          playlists and videos you mean to watch. The files stay on YouTube. The category sets the bar color on Home.
        </p>
        {error && <p className="banner danger">{error}</p>}
        <form className="stack" onSubmit={(event) => void addItem(event)}>
          <label>
            Title
            <input
              aria-label="Video title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Leave blank to use the YouTube title"
            />
          </label>
          <label>
            URL
            <input
              aria-label="Video URL"
              value={url}
              placeholder="https://www.youtube.com/"
              onChange={(event) => setUrl(event.target.value)}
              required
            />
          </label>
          {target?.kind === "video" && <p className="muted">This link is one video. The player will save how far you watch.</p>}
          {target?.kind === "playlist" && (
            <p className="muted">
              This playlist stores its videos. Open each one separately. Progress is watched time over the combined length.
            </p>
          )}
          {target?.kind === "channel" && (
            <p className="muted">This channel stays one link. Attach playlists or videos instead of taking every upload.</p>
          )}
          <button className="btn primary" type="submit">
            Add video
          </button>
        </form>
        {items.length === 0 ? (
          <p>No videos yet.</p>
        ) : (
          <ul className="shelf-list">
            {items.map((item) => (
              <li key={item.id}>
                <Link to={`/videos/${item.id}`}>{item.title}</Link>
                <span className="source-tag">{kindLabel(item.kind)}</span>
                <CategorySelect
                  label={`Category for ${item.title}`}
                  categories={categories}
                  value={item.category}
                  onChange={(category) => void assignCategory(item, category)}
                />
                <PrioritySelect
                  label={`Priority for ${item.title}`}
                  value={item.priority}
                  onChange={(priority) => void assignPriority(item, priority)}
                />
                <span className="muted">{progressLabel(item)}</span>
                <button className="btn ghost" type="button" onClick={() => void removeItem(item)}>
                  Delete
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
