import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import type { BookCategory, FollowAlong, FollowAlongStep } from "@progress-island/shared";
import { githubRepo, parseLessonList } from "@progress-island/shared";
import { api } from "../api";
import { CategorySelect } from "../CategorySelect";

export function FollowAlongPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [item, setItem] = useState<FollowAlong | null>(null);
  const [steps, setSteps] = useState<FollowAlongStep[]>([]);
  const [paste, setPaste] = useState("");
  const [preview, setPreview] = useState<string[] | null>(null);
  const [notes, setNotes] = useState<string[]>([]);
  const [categories, setCategories] = useState<BookCategory[]>([]);
  const [category, setCategory] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const autoReadFor = useRef<string | null>(null);

  function load() {
    if (!id) return;
    api<{ followAlong: FollowAlong; steps: FollowAlongStep[] }>(`/api/follow-alongs/${id}`)
      .then((data) => {
        setItem(data.followAlong);
        setSteps(data.steps);
        setCategory(data.followAlong.category);
        setNote(data.followAlong.note ?? "");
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

  useEffect(() => {
    if (!item || steps.length > 0 || autoReadFor.current === item.id) return;
    if (!githubRepo(item.url)) return;
    autoReadFor.current = item.id;
    void tryRead();
  }, [item, steps.length]);

  function showPaste() {
    setError(null);
    const titles = parseLessonList(paste);
    if (!titles.length) {
      setPreview(null);
      setError("No step titles were found in that paste. Nothing was saved.");
      return;
    }
    setPreview(titles);
  }

  async function tryRead() {
    if (!item) return;
    setBusy(true);
    setError(null);
    try {
      const data = await api<{ titles: string[]; notes?: string[] }>("/api/follow-alongs/preview", {
        method: "POST",
        body: JSON.stringify({ url: item.url }),
      });
      setNotes(data.notes ?? []);
      if (!data.titles.length) {
        setPreview(null);
        return;
      }
      setPreview(data.titles);
      setPaste(data.titles.join("\n"));
    } catch (err) {
      setPreview(null);
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function removeItem() {
    if (!item) return;
    if (!window.confirm(`Delete ${item.title}? Its steps are removed with it.`)) return;
    setError(null);
    try {
      await api(`/api/follow-alongs/${item.id}`, { method: "DELETE" });
      navigate("/follow-alongs");
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function confirm() {
    if (!item || !preview?.length) return;
    setError(null);
    const data = await api<{ steps: FollowAlongStep[]; followAlong: FollowAlong }>(
      `/api/follow-alongs/${item.id}/steps/confirm`,
      {
        method: "POST",
        body: JSON.stringify({ titles: preview, category }),
      },
    );
    setSteps(data.steps);
    setItem(data.followAlong);
    setCategory(data.followAlong.category);
    setPreview(null);
    setNotes([]);
    setPaste("");
  }

  async function assignCategory(next: string | null) {
    if (!item) return;
    setCategory(next);
    setError(null);
    try {
      const data = await api<{ followAlong: FollowAlong }>(`/api/follow-alongs/${item.id}/category`, {
        method: "PUT",
        body: JSON.stringify({ category: next }),
      });
      setItem(data.followAlong);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function saveNote() {
    if (!item) return;
    setError(null);
    const data = await api<{ followAlong: FollowAlong }>(`/api/follow-alongs/${item.id}`, {
      method: "PATCH",
      body: JSON.stringify({ note }),
    });
    setItem(data.followAlong);
  }

  async function setStatus(status: FollowAlong["status"]) {
    if (!item) return;
    setError(null);
    const data = await api<{ followAlong: FollowAlong }>(`/api/follow-alongs/${item.id}`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
    setItem(data.followAlong);
  }

  async function mark(step: FollowAlongStep, done: boolean) {
    if (!item) return;
    const data = await api<{ step: FollowAlongStep }>(`/api/follow-alongs/${item.id}/steps/${step.id}`, {
      method: "PATCH",
      body: JSON.stringify({ done }),
    });
    setSteps((current) => current.map((row) => (row.id === step.id ? data.step : row)));
    load();
  }

  if (error && !item) return <p className="banner danger">{error}</p>;
  if (!item) return <p>Loading follow-along…</p>;

  const doneCount = steps.filter((step) => step.done).length;
  const repo = githubRepo(item.url);

  return (
    <div className="stack">
      <p>
        <Link to="/follow-alongs">Follow-alongs</Link>
      </p>
      <section className="card follow-shelf">
        <h1>{item.title}</h1>
        <p className="row-actions">
          <span className="source-tag">{repo ? "GitHub" : "Link"}</span>
          <CategorySelect
            label="Category"
            categories={categories}
            value={category}
            onChange={(next) => void assignCategory(next)}
          />
        </p>
        <p className="row-actions">
          <a className="btn primary" href={item.url} target="_blank" rel="noreferrer">
            Open
          </a>
          <button className="btn ghost" type="button" onClick={() => void removeItem()}>
            Delete
          </button>
          <span className="muted">Opens the real page in a new tab. The files stay there.</span>
        </p>
        {steps.length > 0 && (
          <p>
            {doneCount} of {steps.length} steps done
            {doneCount === steps.length ? " · Finished" : ""}
          </p>
        )}
        {steps.length === 0 && (
          <p className="row-actions">
            {item.status === "completed" ? (
              <button className="btn" type="button" onClick={() => void setStatus("in_progress")}>
                Still working
              </button>
            ) : (
              <>
                {item.status !== "in_progress" && (
                  <button className="btn" type="button" onClick={() => void setStatus("in_progress")}>
                    In progress
                  </button>
                )}
                <button className="btn good" type="button" onClick={() => void setStatus("completed")}>
                  Mark finished
                </button>
              </>
            )}
            <span className="muted">
              {item.status === "completed" ? "Finished." : item.status === "in_progress" ? "In progress." : "Not started."}
            </span>
          </p>
        )}
        {error && <p className="banner danger">{error}</p>}
        {steps.length === 0 && (
          <p>
            {busy
              ? "Reading the public README…"
              : "No steps stored yet. A GitHub README can offer its headings for confirmation. Set the category here, then confirm. Otherwise paste a list, or leave this as one item."}
          </p>
        )}
        {notes.length > 0 && steps.length === 0 && !preview && <p className="muted">{notes.join(" · ")}</p>}
        <ul className="lesson-list">
          {steps.map((step) => (
            <li key={step.id}>
              <span>{step.title}</span>
              <span className="row-actions">
                <button className={step.done ? "btn good" : "btn"} type="button" onClick={() => void mark(step, true)}>
                  Done
                </button>
                <button className={step.done ? "btn" : "btn primary"} type="button" onClick={() => void mark(step, false)}>
                  Still here
                </button>
              </span>
            </li>
          ))}
        </ul>
        <label className="stack">
          Note
          <textarea aria-label="Follow-along note" rows={4} value={note} onChange={(event) => setNote(event.target.value)} />
        </label>
        <p className="row-actions">
          <button className="btn" type="button" onClick={() => void saveNote()}>
            Save note
          </button>
        </p>
        <label className="stack">
          Step list
          <textarea
            aria-label="Step list"
            rows={6}
            value={paste}
            placeholder={"One step per line\n1. Clone the repo\n2. Run the first notebook"}
            onChange={(event) => setPaste(event.target.value)}
          />
        </label>
        <p className="row-actions">
          <button className="btn" type="button" onClick={showPaste}>
            Preview pasted steps
          </button>
          <button className="btn" type="button" disabled={busy} onClick={() => void tryRead()}>
            {busy ? "Reading page…" : repo ? "Read README headings" : "Try to read headings"}
          </button>
        </p>
        {preview && (
          <div className="card">
            <h2>Confirm these steps</h2>
            <p className="muted">
              Edit the list before it is stored. The category above is saved with this list. Nothing is stored until you
              confirm.
            </p>
            {notes.length > 0 && <p className="muted">{notes.join(" · ")}</p>}
            <textarea
              aria-label="Step preview"
              rows={Math.min(12, Math.max(4, preview.length))}
              value={preview.join("\n")}
              onChange={(event) => setPreview(parseLessonList(event.target.value))}
            />
            <button className="btn primary" type="button" disabled={preview.length === 0} onClick={() => void confirm()}>
              Confirm steps
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
