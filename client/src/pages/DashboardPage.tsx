import { useEffect, useState, type FormEvent } from "react";
import type { BookCategory, Dashboard } from "@progress-island/shared";
import { categoryColorCss } from "@progress-island/shared";
import { api } from "../api";
import { getCachedDashboard, setCachedDashboard } from "../dashboard-cache";
import { FieldView } from "../FieldView";
import { HomeCharts } from "../HomeCharts";

export function DashboardPage() {
  const cached = getCachedDashboard();
  const [data, setData] = useState<Dashboard | null>(cached);
  const [categories, setCategories] = useState<BookCategory[]>(cached?.categories ?? []);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Dashboard>("/api/dashboard")
      .then((dashboard) => {
        setCachedDashboard(dashboard);
        setData(dashboard);
        setCategories(dashboard.categories);
      })
      .catch((err: Error) => setError(err.message));
  }, []);

  if (error && !data) return <p className="banner danger">{error}</p>;
  if (!data) return <p>Loading home…</p>;

  async function saveCategories(path: string, init: RequestInit) {
    setError(null);
    try {
      await api(path, init);
      const dashboard = await api<Dashboard>("/api/dashboard");
      setCachedDashboard(dashboard);
      setData(dashboard);
      setCategories(dashboard.categories);
    } catch (err) {
      setError((err as Error).message);
      throw err;
    }
  }

  return (
    <div className="field-page">
      <FieldView resources={data.field} categories={categories} />
      <aside className="field-metrics">
        {!data.ai.configured && <p className="field-ai">Configure OpenRouter to enable AI. Tracking still works.</p>}
        <HomeCharts week={data.week} pace={data.pace} traction={data.traction} speed={data.speed} />
      </aside>
      <details className="field-editor">
        <summary>Categories</summary>
        <CategoryEditor
          categories={categories}
          error={error}
          onRename={(id, label) =>
            saveCategories(`/api/categories/${encodeURIComponent(id)}`, {
              method: "PATCH",
              body: JSON.stringify({ label }),
            })
          }
          onAdd={(label) =>
            saveCategories("/api/categories", {
              method: "POST",
              body: JSON.stringify({ label }),
            })
          }
          onRemove={(id) => saveCategories(`/api/categories/${encodeURIComponent(id)}`, { method: "DELETE" })}
        />
      </details>
    </div>
  );
}

function CategoryEditor({
  categories,
  error,
  onRename,
  onAdd,
  onRemove,
}: {
  categories: BookCategory[];
  error: string | null;
  onRename: (id: string, label: string) => Promise<void>;
  onAdd: (label: string) => Promise<void>;
  onRemove: (id: string) => Promise<void>;
}) {
  const [adding, setAdding] = useState("");

  async function add(event: FormEvent) {
    event.preventDefault();
    const label = adding.trim();
    if (!label) return;
    await onAdd(label);
    setAdding("");
  }

  return (
    <div className="stack">
      <p className="muted">
        Bar color follows the category. One mark is high priority and two marks are top. A workshop project uses one
        segment per task, filled when the task is Done.
      </p>
      {error && <p className="banner danger">{error}</p>}
      <ul className="category-editor">
        {categories.map((category) => (
          <li key={category.id}>
            <span className="region-swatch" style={{ background: categoryColorCss(category.color) }} />
            <CategoryName category={category} onRename={onRename} />
            <button
              className="text-btn"
              type="button"
              aria-label={`Remove ${category.label}`}
              onClick={() => void onRemove(category.id)}
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
      <form className="category-add" onSubmit={(event) => void add(event)}>
        <input
          value={adding}
          aria-label="New category"
          placeholder="New category"
          onChange={(event) => setAdding(event.target.value)}
        />
        <button className="btn" type="submit">
          Add
        </button>
      </form>
    </div>
  );
}

function CategoryName({
  category,
  onRename,
}: {
  category: BookCategory;
  onRename: (id: string, label: string) => Promise<void>;
}) {
  const [value, setValue] = useState(category.label);

  useEffect(() => {
    setValue(category.label);
  }, [category.label]);

  return (
    <input
      aria-label={`Rename ${category.label}`}
      value={value}
      onChange={(event) => setValue(event.target.value)}
      onBlur={(event) => {
        const next = event.currentTarget.value.trim();
        if (!next || next === category.label) {
          setValue(category.label);
          return;
        }
        setValue(next);
        void onRename(category.id, next).catch(() => setValue(category.label));
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
      }}
    />
  );
}
