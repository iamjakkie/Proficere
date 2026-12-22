import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import type { Book, Chapter, IslandState, OutlineChapter } from "@progress-island/shared";
import { isFrontMatter, shelfPageNow, shelfReadingPlan } from "@progress-island/shared";
import { ApiError, api } from "../api";
import { OutlineEditor, type OutlineRow } from "../OutlineEditor";

type SourceInfo = {
  id: string;
  provenanceLabel: string;
};

type ChapterExam = {
  chapterId: string;
  projectId: string;
  title: string;
  status: string;
  passed: boolean | null;
};

type UnmatchedChapter = {
  existingId: string;
  title: string;
  status: string;
};

function examPath(bookId: string, chapterId: string, exams: ChapterExam[]): string {
  const exam = exams.find((item) => item.chapterId === chapterId);
  if (exam) return `/projects?project=${exam.projectId}`;
  return `/projects?book=${bookId}&chapters=${chapterId}`;
}

function examLabel(exam: ChapterExam): string {
  if (exam.passed === true) return `${exam.title} · Passed`;
  if (exam.passed === false) return `${exam.title} · Failed`;
  return exam.title;
}

function ChapterExamLinks({
  bookId,
  chapterId,
  exams,
  enabled,
}: {
  bookId: string;
  chapterId: string;
  exams: ChapterExam[];
  enabled: boolean;
}) {
  if (!enabled) return null;
  const matches = exams.filter((exam) => exam.chapterId === chapterId);
  if (matches.length === 0) {
    return (
      <Link className="btn" to={examPath(bookId, chapterId, exams)}>
        Start exam
      </Link>
    );
  }
  return (
    <>
      {matches.map((exam) => (
        <Link key={exam.projectId} className="btn" to={`/projects?project=${exam.projectId}`}>
          {examLabel(exam)}
        </Link>
      ))}
    </>
  );
}

function pageLabel(chapter: Pick<Chapter, "pageStart" | "pageEnd">): string {
  if (chapter.pageStart && chapter.pageEnd) return `pages ${chapter.pageStart}–${chapter.pageEnd}`;
  if (chapter.pageStart) return `pages ${chapter.pageStart}`;
  if (chapter.pageEnd) return `pages through ${chapter.pageEnd}`;
  return "page range unknown";
}

function attachExistingIds(
  outline: OutlineChapter[],
  keep: { existingId: string; incomingTitle: string }[],
): OutlineRow[] {
  const used = new Set<string>();
  return outline.map((row) => {
    const match = keep.find(
      (item) =>
        !used.has(item.existingId) &&
        item.incomingTitle.trim().toLowerCase() === row.title.trim().toLowerCase(),
    );
    if (!match) return row;
    used.add(match.existingId);
    return { ...row, existingId: match.existingId };
  });
}

export function BookPage() {
  const { id } = useParams();
  const location = useLocation();
  const arrived = (location.state as { importMessage?: string } | null)?.importMessage ?? null;
  const [book, setBook] = useState<Book | null>(null);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [source, setSource] = useState<SourceInfo | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(arrived);
  const [chapterNotice, setChapterNotice] = useState<{
    id: string;
    message: string;
    examChapterId: string | null;
    examTitle: string | null;
  } | null>(null);
  const [exams, setExams] = useState<ChapterExam[]>([]);
  const [examsOn, setExamsOn] = useState(false);
  const [, setIsland] = useState<IslandState | null>(null);
  const [paste, setPaste] = useState("");
  const [consent, setConsent] = useState(false);
  const [draft, setDraft] = useState<OutlineRow[] | null>(null);
  const [draftSourceId, setDraftSourceId] = useState<string | null>(null);
  const [unmatched, setUnmatched] = useState<UnmatchedChapter[]>([]);
  const [manualTitle, setManualTitle] = useState("");
  const [readToday, setReadToday] = useState("");
  const [busy, setBusy] = useState(false);
  const [libraryConfigured, setLibraryConfigured] = useState(false);
  const [libraryError, setLibraryError] = useState<string | null>(null);
  const [libraryFiles, setLibraryFiles] = useState<{ name: string; size: number }[]>([]);
  const [suggestedFiles, setSuggestedFiles] = useState<{ name: string; size: number }[]>([]);

  async function reload() {
    const data = await api<{
      book: Book;
      chapters: Chapter[];
      source: SourceInfo | null;
      draftOutline: OutlineChapter[] | null;
      dismissedSourceId: string | null;
      exams?: ChapterExam[];
      examsEnabled?: boolean;
    }>(`/api/books/${id}`);
    setBook(data.book);
    setChapters(data.chapters);
    setExams(data.exams ?? []);
    setExamsOn(Boolean(data.examsEnabled));
    setSource(data.source);
    await loadLibrary(data.book.title);
    const sourceUnused =
      data.source != null &&
      data.dismissedSourceId !== data.source.id &&
      data.chapters.every((chapter) => chapter.sourceDocumentId !== data.source?.id);
    if (!sourceUnused || !data.source) {
      setDraft(null);
      setUnmatched([]);
      return;
    }
    const rows = data.draftOutline ?? [];
    if (data.chapters.length === 0) {
      setDraft(rows.length ? rows : [{ number: null, title: "", pageStart: null, pageEnd: null }]);
      setDraftSourceId(data.source.id);
      setUnmatched([]);
      return;
    }
    if (!rows.length) {
      setDraft(null);
      return;
    }
    const preview = await api<{
      mergePreview: {
        keep: { existingId: string; incomingTitle: string }[];
        drop: UnmatchedChapter[];
      };
    }>(`/api/books/${id}/chapters/confirm`, {
      method: "POST",
      body: JSON.stringify({ outline: rows, dryRun: true }),
    });
    setDraft(attachExistingIds(rows, preview.mergePreview.keep));
    setDraftSourceId(data.source.id);
    setUnmatched(preview.mergePreview.drop);
  }

  async function loadLibrary(title: string) {
    try {
      const library = await api<{
        configured: boolean;
        error: string | null;
        files: { name: string; size: number }[];
        suggested: { name: string; size: number }[];
      }>(`/api/library?match=${encodeURIComponent(title)}`);
      setLibraryConfigured(library.configured);
      setLibraryError(library.error);
      setLibraryFiles(library.files);
      setSuggestedFiles(library.suggested);
    } catch (err) {
      setLibraryError((err as Error).message);
    }
  }

  useEffect(() => {
    reload().catch((err: Error) => setError(err.message));
  }, [id]);

  async function patch(chapterId: string, body: Record<string, unknown>) {
    const data = await api<{ chapter: Chapter; island: IslandState }>(`/api/chapters/${chapterId}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    });
    setChapters((list) => list.map((c) => (c.id === data.chapter.id ? data.chapter : c)));
    setIsland(data.island);
  }

  async function skipExam(chapterId: string, blockingChapterId: string) {
    if (!id) return;
    setError(null);
    try {
      await api(`/api/books/${id}/reading/skip`, {
        method: "POST",
        body: JSON.stringify({ chapterId: blockingChapterId }),
      });
      setChapterNotice(null);
      await complete(chapterId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The exam could not be skipped.");
    }
  }

  async function complete(chapterId: string) {
    setError(null);
    setChapterNotice(null);
    try {
      const data = await api<{ chapter: Chapter; island: IslandState }>(`/api/chapters/${chapterId}`, {
        method: "PATCH",
        body: JSON.stringify({ progressPercent: 100, note: note.trim() ? note.trim() : null }),
      });
      setChapters((list) => list.map((c) => (c.id === data.chapter.id ? data.chapter : c)));
      setIsland(data.island);
    } catch (err) {
      const message = err instanceof Error ? err.message : "The chapter could not be marked done.";
      const details =
        err instanceof ApiError && err.details && typeof err.details === "object"
          ? (err.details as { chapterId?: unknown; title?: unknown })
          : null;
      setError(message);
      setChapterNotice({
        id: chapterId,
        message,
        examChapterId: typeof details?.chapterId === "string" ? details.chapterId : null,
        examTitle: typeof details?.title === "string" ? details.title : null,
      });
    }
  }

  const shelfPool = chapters.some((chapter) => chapter.selected)
    ? chapters.filter((chapter) => chapter.selected)
    : chapters;
  const shelfChapters = shelfPool.filter((chapter) => chapter.status !== "completed");
  const pageStore = {
    pdf: Number(book?.identifiers.readPdfPage),
    printed: Number(book?.identifiers.readPrintedPage),
  };
  const pageNow = shelfPageNow(chapters, pageStore);
  const readCount = Number(readToday);
  const pagePlan =
    pageNow && Number.isInteger(readCount) && readCount > pageNow.reached
      ? shelfReadingPlan(chapters, readCount, pageStore)
      : null;

  async function logShelf(event: FormEvent) {
    event.preventDefault();
    if (!id || !Number.isInteger(readCount) || readCount < 1) return;
    setBusy(true);
    setError(null);
    try {
      const data = await api<{
        chapters: Chapter[];
        completed: number;
        throughPage: number | null;
        exams: ChapterExam[];
      }>(`/api/books/${id}/reading/shelf`, {
        method: "POST",
        body: JSON.stringify(pageNow ? { page: readCount } : { chapters: readCount }),
      });
      setChapters(data.chapters);
      setExams(data.exams);
      setChapterNotice(null);
      setReadToday("");
      const landed = data.throughPage != null ? ` Through page ${data.throughPage}.` : "";
      const marked = data.completed === 1 ? "1 chapter finished." : `${data.completed} chapters finished.`;
      setNotice(`${marked}${landed}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Today's reading could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  async function undo(chapterId: string) {
    const data = await api<{ chapter: Chapter }>(`/api/chapters/${chapterId}/undo`, {
      method: "POST",
    });
    setChapters((list) => list.map((c) => (c.id === data.chapter.id ? data.chapter : c)));
  }

  async function addManual(event: FormEvent) {
    event.preventDefault();
    const title = manualTitle.trim();
    if (!title) return;
    setBusy(true);
    setError(null);
    try {
      await api(`/api/books/${id}/chapters/confirm`, {
        method: "POST",
        body: JSON.stringify({
          outline: [
            ...chapters.map((chapter) => ({
              existingId: chapter.id,
              number: chapter.number,
              title: chapter.title,
              pageStart: chapter.pageStart,
              pageEnd: chapter.pageEnd,
              pdfPageStart: chapter.pdfPageStart,
              pdfPageEnd: chapter.pdfPageEnd,
              sourceSpanStart: chapter.sourceSpanStart,
              sourceSpanEnd: chapter.sourceSpanEnd,
            })),
            { number: null, title, pageStart: null, pageEnd: null },
          ],
          merge: chapters.length > 0,
        }),
      });
      setManualTitle("");
      await reload();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function pasteMore(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api(`/api/books/${id}/import/paste`, {
        method: "POST",
        body: JSON.stringify({ text: paste, useAi: false, consent }),
      });
      setPaste("");
      await reload();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function saveDraft() {
    if (!draft) return;
    const outline = draft.filter((row) => row.title.trim());
    if (!outline.length) {
      setError("Add at least one chapter title before saving.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api(`/api/books/${id}/chapters/confirm`, {
        method: "POST",
        body: JSON.stringify({
          sourceId: draftSourceId,
          outline,
          merge: chapters.length > 0,
        }),
      });
      setDraft(null);
      await reload();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function readChaptersFromPdf() {
    setBusy(true);
    setError(null);
    try {
      const data = await api<{ outline?: { title: string }[]; message?: string }>(
        `/api/books/${id}/import/library`,
        { method: "POST" },
      );
      if (!data.outline?.length && data.message) setError(data.message);
      await reload();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function attachPdf(filename: string | null) {
    setBusy(true);
    setError(null);
    try {
      const data = await api<{
        book: Book;
        outline?: { title: string }[];
        message?: string | null;
      }>(`/api/books/${id}/library`, {
        method: "PUT",
        body: JSON.stringify({ filename }),
      });
      setBook(data.book);
      if (!data.outline?.length && data.message) setError(data.message);
      await reload();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function dismissDraft() {
    setBusy(true);
    try {
      await api(`/api/books/${id}/import/dismiss`, { method: "POST" });
      setDraft(null);
      await reload();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!book) return <p>{error ?? "Loading…"}</p>;

  const selected = chapters.filter((chapter) => chapter.selected);
  const completedSelected = selected.filter((chapter) => chapter.status === "completed").length;
  const completedBook = chapters.filter((chapter) => chapter.status === "completed").length;

  return (
    <div className="stack">
      <Link className="back-link" to="/library" aria-label="Back to library">
        ←
      </Link>
      <div className="book-hero">
        {book.identifiers.coverUrl ? (
          <img
            className="cover"
            src={coverSrc(book)}
            alt=""
          />
        ) : (
          <div className="cover missing" aria-hidden="true" />
        )}
        <div>
          <h1>{book.title}</h1>
          <p className="muted">
            {book.author} {book.edition ? `· ${book.edition}` : ""} {book.isbn ? `· ${book.isbn}` : ""}
          </p>
          {book.libraryFilename && (
            <p>
              <Link className="btn primary" to={`/books/${book.id}/read`}>
                Open PDF
              </Link>
            </p>
          )}
          {book.catalogUrl && (
            <p>
              <a className="btn" href={book.catalogUrl} target="_blank" rel="noreferrer">
                Open site
              </a>
            </p>
          )}
          {chapters.length > 0 && (
            <p>
              <Link className="btn" to={`/projects?book=${book.id}`}>
                Suggest a project
              </Link>
            </p>
          )}
          {book.identifiers.readPdfPage && book.identifiers.pdfPageCount && (
            <p className="muted">
              Tracked through PDF page {book.identifiers.readPdfPage} of {book.identifiers.pdfPageCount}.
            </p>
          )}
        </div>
      </div>
      {shelfChapters.length > 0 && (
        <form className="card stack" onSubmit={(event) => void logShelf(event)}>
          <h2>Log today's reading</h2>
          <p className="muted">
            {pageNow
              ? pageNow.reached > 0
                ? `Type the page you finished on. You are through ${pageNow.scale === "printed" ? "page" : "PDF page"} ${pageNow.reached}. An exam in the way is set aside.`
                : "Type the page you finished on. An exam in the way is set aside."
              : "Type how many chapters you finished. The next ones in the plan are marked read. An exam in the way is set aside."}
          </p>
          <label>
            {pageNow ? "Finished on page" : "Chapters finished"}
            <input
              inputMode="numeric"
              min={1}
              step={1}
              value={readToday}
              onChange={(event) => setReadToday(event.target.value.replace(/[^\d]/g, ""))}
            />
          </label>
          {pageNow && Number.isInteger(readCount) && readCount > 0 && readCount <= pageNow.reached && (
            <p className="muted">Already through {pageNow.scale === "printed" ? "page" : "PDF page"} {pageNow.reached}.</p>
          )}
          {pagePlan && (
            <p className="muted">
              {pagePlan.updates.filter((update) => update.progressPercent >= 100).length} chapters finished.
            </p>
          )}
          <button className="btn primary" type="submit" disabled={busy || (pageNow ? !pagePlan : readCount < 1)}>
            Mark read
          </button>
        </form>
      )}
      <CoverEditor
        key={book.id}
        book={book}
        busy={busy}
        onBusy={setBusy}
        onError={setError}
        onBook={setBook}
      />
      {source && <p>Source: {source.provenanceLabel}</p>}
      <LibraryPdf
        configured={libraryConfigured}
        error={libraryError}
        filename={book.libraryFilename}
        files={libraryFiles}
        suggested={suggestedFiles}
        busy={busy}
        onAttach={(filename) => void attachPdf(filename)}
        onReadChapters={() => void readChaptersFromPdf()}
        onRefresh={() => loadLibrary(book.title)}
      />
      {!chapters.length && !draft && (
        <section className="card stack">
          <h2>Select the PDF</h2>
          <p className="muted">
            Choose the file. Chapters are read from its bookmarks and opening pages. The title
            already saved on this book stays. You confirm the chapter list before it is saved. A
            scanned PDF with no text cannot be read.
          </p>
          <FromPdf
            bookId={book.id}
            busy={busy}
            onBusy={setBusy}
            onError={setError}
            onDone={(message) => {
              setNotice(message);
              void reload();
            }}
          />
        </section>
      )}
      {notice && <p className="banner">{notice}</p>}
      {error && (
        <p className="banner danger" role="alert">
          {error}
        </p>
      )}
      <p>
        Plan {completedSelected}/{selected.length} completed. Whole book {completedBook}/
        {chapters.length} completed.
      </p>

      {draft && (
        <section className="card stack">
          <h2>{chapters.length ? "Merge preview" : "Confirm chapters"}</h2>
          <p className="muted">
            Edit titles and page labels before saving. Unknown pages stay blank. This preview
            is not saved until you confirm it.
          </p>
          {unmatched.length > 0 && (
            <div className="banner">
              These existing chapters are not in the new outline. Their progress and rewards stay:
              <ul>
                {unmatched.map((chapter) => (
                  <li key={chapter.existingId}>
                    {chapter.title} ({chapter.status.replace("_", " ")})
                  </li>
                ))}
              </ul>
            </div>
          )}
          <OutlineEditor rows={draft} onChange={setDraft} />
          <div className="row">
            <button className="btn primary" type="button" disabled={busy} onClick={() => void saveDraft()}>
              Save chapters
            </button>
            <button className="btn ghost" type="button" disabled={busy} onClick={() => void dismissDraft()}>
              Not now
            </button>
          </div>
        </section>
      )}

      {chapters.map((chapter) => (
        <article key={chapter.id} className="chapter">
          <div>
            <strong>
              {chapter.number ? `${chapter.number}. ` : ""}
              {chapter.title}
            </strong>
            <div className="muted">
              {chapter.status.replace("_", " ")} · {chapter.progressPercent}%
              {` · ${pageLabel(chapter)}`}
              {chapter.pdfPageStart != null ? ` · PDF page ${chapter.pdfPageStart}` : ""}
            </div>
            <div className="row" style={{ marginTop: 8 }}>
              <button className="btn good" onClick={() => void complete(chapter.id)}>
                Complete
              </button>
              <button className="btn" onClick={() => void patch(chapter.id, { progressPercent: 50, note })}>
                Log 50%
              </button>
              <button className="btn ghost" onClick={() => void undo(chapter.id)}>
                Undo
              </button>
              {book.libraryFilename && (
                <Link className="btn" to={`/books/${book.id}/read?chapter=${chapter.id}`}>
                  Open PDF
                </Link>
              )}
              {chapter.status === "completed" && !isFrontMatter(chapter.title) && (
                <Link className="btn primary" to={`/review/${chapter.id}`}>
                  Review pack
                </Link>
              )}
              <ChapterExamLinks bookId={book.id} chapterId={chapter.id} exams={exams} enabled={examsOn} />
            </div>
            {examsOn && chapterNotice?.id === chapter.id && (
              <p className="banner danger" role="alert">
                {chapterNotice.examChapterId && chapterNotice.examTitle ? (
                  <>
                    Pass the exam for{" "}
                    <Link to={examPath(book.id, chapterNotice.examChapterId, exams)}>{chapterNotice.examTitle}</Link>{" "}
                    before marking a later chapter done.
                    {exams.some((exam) => exam.chapterId === chapterNotice.examChapterId)
                      ? ""
                      : " No exam has been started for that chapter yet. "}
                    <button className="btn" type="button" onClick={() => void skipExam(chapter.id, chapterNotice.examChapterId!)}>
                      Skip this exam
                    </button>
                  </>
                ) : (
                  chapterNotice.message
                )}
              </p>
            )}
          </div>
          <div className="stack">
            <label>
              <input
                type="checkbox"
                checked={chapter.selected}
                onChange={(event) => void patch(chapter.id, { selected: event.target.checked })}
              />{" "}
              In plan
            </label>
          </div>
        </article>
      ))}

      <form className="card stack" onSubmit={(event) => void addManual(event)}>
        <h3>Optional note for the next log</h3>
        <input value={note} onChange={(event) => setNote(event.target.value)} placeholder="Short note" />
        <h3>Add a chapter manually</h3>
        <input
          value={manualTitle}
          onChange={(event) => setManualTitle(event.target.value)}
          placeholder="Chapter title"
        />
        <button className="btn" disabled={busy} type="submit">
          Add chapter
        </button>
      </form>

      {chapters.length > 0 && (
      <form className="card stack" onSubmit={(event) => void pasteMore(event)}>
        <h3>Correct the import</h3>
        <p className="muted">
          Paste a revised contents list. You will see a merge preview before any chapter history
          changes.
        </p>
        <textarea value={paste} onChange={(event) => setPaste(event.target.value)} />
        <label>
          <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} />{" "}
          Consent if you later enable AI on this text
        </label>
        <button className="btn primary" disabled={busy} type="submit">
          Preview pasted outline
        </button>
      </form>
      )}
    </div>
  );
}

function FromPdf({
  bookId,
  busy,
  onBusy,
  onError,
  onDone,
}: {
  bookId: string;
  busy: boolean;
  onBusy: (value: boolean) => void;
  onError: (message: string | null) => void;
  onDone: (message: string) => void;
}) {
  const [consent, setConsent] = useState(false);
  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    onBusy(true);
    onError(null);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("consent", "true");
      const data = await api<{ message: string }>(`/api/books/${bookId}/from-pdf`, {
        method: "POST",
        body: form,
      });
      onDone(data.message);
    } catch (err) {
      onError((err as Error).message);
    } finally {
      onBusy(false);
    }
  }
  return (
    <>
      <label>
        <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} /> I
        understand the opening pages of this PDF will be sent to OpenRouter and the selected model
        provider. A local database does not keep AI processing on this Mac.
      </label>
      <label>
        Select PDF
        <input
          type="file"
          accept="application/pdf,.pdf"
          disabled={!consent || busy}
          onChange={(event) => void upload(event)}
        />
      </label>
    </>
  );
}

function coverSrc(book: Book): string {
  const url = book.identifiers.coverUrl ?? "";
  if (!url) return "";
  const glue = url.includes("?") ? "&" : "?";
  return `${url}${glue}v=${encodeURIComponent(book.updatedAt)}`;
}

function CoverEditor({
  book,
  busy,
  onBusy,
  onError,
  onBook,
}: {
  book: Book;
  busy: boolean;
  onBusy: (value: boolean) => void;
  onError: (value: string | null) => void;
  onBook: (book: Book) => void;
}) {
  const [url, setUrl] = useState(book.identifiers.coverUrl?.startsWith("http") ? book.identifiers.coverUrl : "");
  const [isbn, setIsbn] = useState(book.isbn ?? "");

  async function saveUrl(event: FormEvent) {
    event.preventDefault();
    onBusy(true);
    onError(null);
    try {
      const data = await api<{ book: Book }>(`/api/books/${book.id}/cover`, {
        method: "PUT",
        body: JSON.stringify({ coverUrl: url.trim() }),
      });
      onBook(data.book);
    } catch (err) {
      onError((err as Error).message);
    } finally {
      onBusy(false);
    }
  }

  async function lookupIsbn() {
    onBusy(true);
    onError(null);
    try {
      const data = await api<{ book: Book }>(`/api/books/${book.id}/cover`, {
        method: "PUT",
        body: JSON.stringify({ isbn: isbn.trim() || null }),
      });
      onBook(data.book);
    } catch (err) {
      onError((err as Error).message);
    } finally {
      onBusy(false);
    }
  }

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    onBusy(true);
    onError(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const data = await api<{ book: Book }>(`/api/books/${book.id}/cover`, {
        method: "POST",
        body: form,
      });
      onBook(data.book);
    } catch (err) {
      onError((err as Error).message);
    } finally {
      onBusy(false);
    }
  }

  async function remove() {
    onBusy(true);
    onError(null);
    try {
      const data = await api<{ book: Book }>(`/api/books/${book.id}/cover`, {
        method: "PUT",
        body: JSON.stringify({ coverUrl: null }),
      });
      onBook(data.book);
      setUrl("");
    } catch (err) {
      onError((err as Error).message);
    } finally {
      onBusy(false);
    }
  }

  return (
    <section className="card stack">
      <h2>Cover</h2>
      <p className="muted">Replace the library thumbnail with an image URL, an Open Library ISBN lookup, or a file from this Mac.</p>
      <form className="stack" onSubmit={(event) => void saveUrl(event)}>
        <label>
          Image URL
          <input
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            placeholder="https://"
          />
        </label>
        <button className="btn" disabled={busy} type="submit">
          Use this URL
        </button>
      </form>
      <div className="row">
        <label>
          ISBN
          <input value={isbn} onChange={(event) => setIsbn(event.target.value)} placeholder="978…" />
        </label>
        <button className="btn" type="button" disabled={busy} onClick={() => void lookupIsbn()}>
          Look up on Open Library
        </button>
      </div>
      <label>
        Upload an image
        <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" disabled={busy} onChange={(event) => void upload(event)} />
      </label>
      {book.identifiers.coverUrl && (
        <button className="btn ghost" type="button" disabled={busy} onClick={() => void remove()}>
          Remove cover
        </button>
      )}
    </section>
  );
}

function pdfLabel(name: string): string {
  const base = name.split("/").pop() ?? name;
  const folder = name.includes("/") ? name.slice(0, name.lastIndexOf("/")) : "";
  const short = base.length > 72 ? `${base.slice(0, 69)}…` : base;
  return folder ? `${folder} / ${short}` : short;
}

function LibraryPdf({
  configured,
  error,
  filename,
  files,
  suggested,
  busy,
  onAttach,
  onReadChapters,
  onRefresh,
}: {
  configured: boolean;
  error: string | null;
  filename: string | null;
  files: { name: string; size: number }[];
  suggested: { name: string; size: number }[];
  busy: boolean;
  onAttach: (filename: string | null) => void;
  onReadChapters: () => void;
  onRefresh: () => Promise<void>;
}) {
  const [query, setQuery] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const known = new Set(files.map((file) => file.name));
  const options =
    filename && !known.has(filename) ? [{ name: filename, size: 0 }, ...files] : files;
  const needle = query.trim().toLowerCase();
  const visible = options.filter(
    (file) => file.name === filename || !needle || file.name.toLowerCase().includes(needle),
  );
  return (
    <section className="card stack">
      <div className="row">
        <h2>PDF library</h2>
        {configured && (
          <button
            className="btn ghost"
            type="button"
            disabled={busy || refreshing}
            onClick={() => {
              setRefreshing(true);
              void onRefresh().finally(() => setRefreshing(false));
            }}
          >
            {refreshing ? "Refreshing…" : "Refresh list"}
          </button>
        )}
      </div>
      {!configured && (
        <p className="muted">
          Set the folder of your book PDFs in Settings, then open the attached file in the reader.
        </p>
      )}
      {error && <p className="banner danger">{error}</p>}
      {filename && (
        <div className="row">
          <p>Attached: {filename}</p>
          <button className="btn primary" type="button" disabled={busy} onClick={onReadChapters}>
            Read chapters from PDF
          </button>
        </div>
      )}
      {suggested.length > 0 && (
        <div className="row">
          {suggested.map((file) => (
            <button
              key={file.name}
              className="btn"
              type="button"
              disabled={busy}
              onClick={() => onAttach(file.name)}
            >
              Use {file.name.split("/").pop()}
            </button>
          ))}
        </div>
      )}
      {options.length > 0 && (
        <label>
          Find a PDF by filename
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Type part of the filename"
          />
        </label>
      )}
      {options.length > 0 && (
        <label>
          Choose a PDF
          <select
            value={filename ?? ""}
            disabled={busy}
            onChange={(event) => onAttach(event.target.value || null)}
          >
            <option value="">No PDF attached</option>
            {visible.map((file) => (
              <option key={file.name} value={file.name}>
                {pdfLabel(file.name)}
              </option>
            ))}
          </select>
        </label>
      )}
      {configured && options.length === 0 && !error && (
        <p className="muted">No PDF files were found in the library folder.</p>
      )}
    </section>
  );
}
