import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import type { BookCategory, Video, VideoItem } from "@progress-island/shared";
import { formatWatchTime } from "@progress-island/shared";
import { api } from "../api";
import { CategorySelect } from "../CategorySelect";

type VideoRow = Video & { durationSeconds: number | null };

function itemProgress(item: VideoItem): string {
  if (item.durationSeconds && item.durationSeconds > 0) {
    return `${formatWatchTime(item.watchedSeconds)} / ${formatWatchTime(item.durationSeconds)}`;
  }
  if (item.watchedSeconds > 0) return formatWatchTime(item.watchedSeconds);
  return "Not started";
}

function progressLabel(item: VideoRow): string {
  if (item.durationSeconds && item.durationSeconds > 0) {
    return `${formatWatchTime(item.watchedSeconds)} / ${formatWatchTime(item.durationSeconds)}`;
  }
  if (item.watchedSeconds > 0) return formatWatchTime(item.watchedSeconds);
  return "Not started";
}

export function VideoPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [item, setItem] = useState<VideoRow | null>(null);
  const [children, setChildren] = useState<VideoRow[]>([]);
  const [playlistItems, setPlaylistItems] = useState<VideoItem[]>([]);
  const [categories, setCategories] = useState<BookCategory[]>([]);
  const [category, setCategory] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [childTitle, setChildTitle] = useState("");
  const [childUrl, setChildUrl] = useState("");
  const [error, setError] = useState<string | null>(null);

  function load() {
    if (!id) return;
    api<{ video: VideoRow; children: VideoRow[]; items: VideoItem[] }>(`/api/videos/${id}`)
      .then((data) => {
        setItem(data.video);
        setChildren(data.children);
        setPlaylistItems(data.items ?? []);
        setCategory(data.video.category);
        setNote(data.video.note ?? "");
      })
      .catch((err: Error) => setError(err.message));
  }

  useEffect(() => {
    load();
  }, [id]);

  useEffect(() => {
    api<{ categories: BookCategory[] }>("/api/categories")
      .then((data) => setCategories(data.categories))
      .catch(() => setCategories([]));
  }, []);

  async function assignCategory(next: string | null) {
    if (!item) return;
    setCategory(next);
    setError(null);
    try {
      const data = await api<{ video: Video }>(`/api/videos/${item.id}/category`, {
        method: "PUT",
        body: JSON.stringify({ category: next }),
      });
      setItem((current) => (current ? { ...current, ...data.video } : current));
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function saveNote() {
    if (!item) return;
    setError(null);
    const data = await api<{ video: Video }>(`/api/videos/${item.id}`, {
      method: "PATCH",
      body: JSON.stringify({ note }),
    });
    setItem((current) => (current ? { ...current, ...data.video } : current));
  }

  async function removeItem() {
    if (!item) return;
    if (!window.confirm(`Delete ${item.title}? Its watch time is removed with it.`)) return;
    setError(null);
    try {
      await api(`/api/videos/${item.id}`, { method: "DELETE" });
      navigate("/videos");
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function addChild(event: FormEvent) {
    event.preventDefault();
    if (!item) return;
    setError(null);
    try {
      await api("/api/videos", {
        method: "POST",
        body: JSON.stringify({ title: childTitle.trim() || null, url: childUrl.trim(), parentId: item.id }),
      });
      setChildTitle("");
      setChildUrl("");
      load();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  if (error && !item) return <p className="banner danger">{error}</p>;
  if (!item) return <p>Loading video…</p>;

  return (
    <div className="stack">
      <p>
        <Link to="/videos">Videos</Link>
      </p>
      <section className="card video-shelf">
        <h1>{item.title}</h1>
        <p className="row-actions">
          <span className="source-tag">{item.kind === "channel" ? "Channel" : item.kind === "playlist" ? "Playlist" : "Video"}</span>
          <CategorySelect label="Category" categories={categories} value={category} onChange={(next) => void assignCategory(next)} />
        </p>
        <p className="row-actions">
          {item.kind === "video" && (
            <Link className="btn primary" to={`/videos/${item.id}/watch`}>
              Watch
            </Link>
          )}
          {item.kind === "playlist" && playlistItems[0] && (
            <Link className="btn primary" to={`/videos/${item.id}/watch?item=${playlistItems[0].youtubeId}`}>
              Watch first
            </Link>
          )}
          <a className="btn" href={item.url} target="_blank" rel="noreferrer">
            Open
          </a>
          <button className="btn ghost" type="button" onClick={() => void removeItem()}>
            Delete
          </button>
          <span className="muted">{progressLabel(item)}</span>
        </p>
        {error && <p className="banner danger">{error}</p>}
        {item.kind === "playlist" && (
          <>
            <p className="muted">
              Each video opens on its own. Progress is the watched length of these videos over their combined length.
            </p>
            {playlistItems.length === 0 ? (
              <p>YouTube did not share the video list yet. Open this page again in a moment.</p>
            ) : (
              <ul className="shelf-list">
                {playlistItems.map((entry) => (
                  <li key={entry.id}>
                    <Link to={`/videos/${item.id}/watch?item=${entry.youtubeId}`}>{entry.title}</Link>
                    <span className="muted">{itemProgress(entry)}</span>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
        {item.kind === "channel" && (
          <>
            <p className="muted">
              Attach a playlist or a video you mean to watch. The channel is not scraped for every upload. Progress is the
              watched length of the attached items.
            </p>
            <form className="stack" onSubmit={(event) => void addChild(event)}>
              <label>
                Title
                <input
                  aria-label="Attached video title"
                  value={childTitle}
                  onChange={(event) => setChildTitle(event.target.value)}
                  placeholder="Leave blank to use the YouTube title"
                />
              </label>
              <label>
                URL
                <input
                  aria-label="Attached video URL"
                  value={childUrl}
                  onChange={(event) => setChildUrl(event.target.value)}
                  placeholder="https://www.youtube.com/"
                  required
                />
              </label>
              <button className="btn primary" type="submit">
                Attach
              </button>
            </form>
            {children.length === 0 ? (
              <p>No playlists or videos attached yet.</p>
            ) : (
              <ul className="shelf-list">
                {children.map((child) => (
                  <li key={child.id}>
                    <Link to={child.kind === "playlist" ? `/videos/${child.id}` : `/videos/${child.id}/watch`}>
                      {child.title}
                    </Link>
                    <span className="source-tag">{child.kind === "playlist" ? "Playlist" : "Video"}</span>
                    <span className="muted">{progressLabel(child)}</span>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
        <label className="stack">
          Note
          <textarea aria-label="Video note" rows={4} value={note} onChange={(event) => setNote(event.target.value)} />
        </label>
        <p className="row-actions">
          <button className="btn" type="button" onClick={() => void saveNote()}>
            Save note
          </button>
        </p>
      </section>
    </div>
  );
}
