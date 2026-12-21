import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { BookCategory, FollowAlong, Priority } from "@progress-island/shared";
import { githubRepo } from "@progress-island/shared";
import { api } from "../api";
import { CategorySelect } from "../CategorySelect";
import { PrioritySelect } from "../PrioritySelect";

type FollowAlongRow = FollowAlong & { stepCount: number; doneCount: number };

function progressLabel(item: FollowAlongRow): string {
  if (item.stepCount > 0) return `${item.doneCount} of ${item.stepCount} done`;
  if (item.status === "completed") return "Finished";
  if (item.status === "in_progress") return "In progress";
  return "Not started";
}

export function FollowAlongsPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState<FollowAlongRow[]>([]);
  const [categories, setCategories] = useState<BookCategory[]>([]);
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<{ followAlongs: FollowAlongRow[] }>("/api/follow-alongs")
      .then((data) => setItems(data.followAlongs))
      .catch((err: Error) => setError(err.message));
    api<{ categories: BookCategory[] }>("/api/categories")
      .then((data) => setCategories(data.categories))
      .catch((err: Error) => setError(err.message));
  }, []);

  async function assignCategory(item: FollowAlongRow, category: string | null) {
    setError(null);
    const data = await api<{ followAlong: FollowAlong }>(`/api/follow-alongs/${item.id}/category`, {
      method: "PUT",
      body: JSON.stringify({ category }),
    });
    setItems((current) => current.map((row) => (row.id === item.id ? { ...row, ...data.followAlong } : row)));
  }

  async function assignPriority(item: FollowAlongRow, priority: Priority) {
    setError(null);
    const data = await api<{ followAlong: FollowAlong }>(`/api/follow-alongs/${item.id}/priority`, {
      method: "PUT",
      body: JSON.stringify({ priority }),
    });
    setItems((current) => current.map((row) => (row.id === item.id ? { ...row, ...data.followAlong } : row)));
  }

  async function removeItem(item: FollowAlongRow) {
    if (!window.confirm(`Delete ${item.title}? Its steps are removed with it.`)) return;
    setError(null);
    try {
      await api(`/api/follow-alongs/${item.id}`, { method: "DELETE" });
      setItems((current) => current.filter((row) => row.id !== item.id));
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function addItem(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      const data = await api<{ followAlong: FollowAlong }>("/api/follow-alongs", {
        method: "POST",
        body: JSON.stringify({ title: title.trim(), url: url.trim() }),
      });
      navigate(`/follow-alongs/${data.followAlong.id}`);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <div className="stack">
      <section className="card follow-shelf">
        <h1>Follow-alongs</h1>
        <p className="muted">
          GitHub repos and other links you work through. Paste a title and URL. A public README can offer its headings
          for confirmation. Nothing is stored as a step until you confirm. Open launches the real page in a new tab, and
          the files stay there. The category sets the bar color on Home. Priority is a mark on that row: none, high, or
          top.
        </p>
        {error && <p className="banner danger">{error}</p>}
        <form className="stack" onSubmit={(event) => void addItem(event)}>
          <label>
            Title
            <input
              aria-label="Follow-along title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              required
            />
          </label>
          <label>
            URL
            <input
              aria-label="Follow-along URL"
              value={url}
              placeholder="https://github.com/"
              onChange={(event) => setUrl(event.target.value)}
              required
            />
          </label>
          {githubRepo(url.trim()) && (
            <p className="muted">This GitHub link can read README headings for confirmation.</p>
          )}
          <button className="btn primary" type="submit">
            Add follow-along
          </button>
        </form>
        {items.length === 0 ? (
          <p>No follow-alongs yet.</p>
        ) : (
          <ul className="shelf-list">
            {items.map((item) => (
              <li key={item.id}>
                <Link to={`/follow-alongs/${item.id}`}>{item.title}</Link>
                <span className="source-tag">{githubRepo(item.url) ? "GitHub" : "Link"}</span>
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
