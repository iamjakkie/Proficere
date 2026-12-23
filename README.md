# Proficere

To advance.

A single-user, web-first learning companion for local use on a Mac. Add a book, confirm its chapters, log reading, and generate source-grounded flashcards and quizzes. Home is a field of category progress bars. The bar names the shelves in Latin: Home *domus*, Library *bibliotheca*, Articles *commentarii*, Exercises *exercitia*, Courses *cursus*, Follow-alongs *repositoria*, Videos *pelliculae*, Workshop *officina*, Exams *examina*, Settings *optiones*. This is a proof of concept: it is not a commercial platform, a full ebook reader, or an autonomous tutor.

## Requirements

- Node.js 20+
- [uv](https://docs.astral.sh/uv/) and Python 3.12+, used by the SymPy checker the first time you run a derivation
- A Mac for the documented local POC
- Optional: an [OpenRouter](https://openrouter.ai) account, API key, and model identifier for extraction, exams, and review generation

Book search, manual chapters, progress tracking, the home field, and backup work without a key.

## Setup

```bash
git clone https://github.com/iamjakkie/Proficere.git
cd Proficere
cp .env.example .env
# Edit .env and add YOUR OpenRouter key and model. Never commit .env.
npm install
npm run dev
```

Then open `http://127.0.0.1:5173`. The API binds to `127.0.0.1:3001`. Leave that process running. Closing it stops the page and the API together. The package folders stay `client`, `server`, and `shared`.

### OpenRouter

All generative AI uses **OpenRouter only**. There is no fallback provider and no shared developer key.

In `.env`:

```
OPENROUTER_API_KEY=
OPENROUTER_MODEL=
```

Use your own key. Pick a model identifier OpenRouter supports (for example a small inexpensive chat model you already have access to). Restart the server after changing `.env`.

Without both values, AI buttons are disabled and the UI shows **Configure OpenRouter to enable AI**.

Before any upload or paste is sent to a model, the app asks for explicit consent. A local SQLite file does **not** mean AI processing stays on your Mac: opted-in text goes to OpenRouter and then to the selected model provider.

Use **Settings → Test connection** to check the key and model. The test uses the OpenRouter key and models endpoints and does not spend completion tokens. The app does not call the model at startup.

Never put the key in frontend code, backups, or git.

## Everyday use

1. Load the first library with `npm run db:seed` (navigation, estimation, vision, fusion), or add a book by catalog search, by selecting its PDF, or with the labelled Navigation Notes fixture. Delete on a library row removes that book. When it already has reading progress, the app asks first, because that progress leaves the library and Home. The PDF file in the library folder stays.
2. Confirm the edition. If Open Library has no contents list, select the PDF on the add-book page or on the book page. With consent, the opening pages go to OpenRouter. The title and chapters come from the PDF bookmarks and those pages. A title already saved from the catalog stays. You edit the chapter preview and save it; chapters are not stored before that confirmation. A pasted contents list remains under **Paste a contents list instead**.
3. Select the chapters that belong in the plan.
4. A paper copy is logged on the book page under **Log today's reading**. Type the page you finished on and press **Mark read**. When the outline has printed page numbers, that number is the page in the book. Otherwise it is the PDF page already tracked for the file, and the line above the field says which. Every planned chapter up through that page is marked finished. A chapter left out of the plan stays as it is. An exam that would stop those chapters is set aside, and no new exam is written. A page already passed does not move the book backward. A book with no page numbers asks how many chapters you finished instead. **Log 50%** and **Complete** remain on each chapter, and Undo restores that chapter's previous state. Reading the attached PDF still asks for an exam when you reach the next chapter. Skip removes that exam and lets you continue. An exam already on the Exams page can be skipped the same way.
5. In Settings, point the PDF library at the folder of your books. Selecting a PDF copies it into that folder and attaches it when the folder is set. Open PDF reads that file two pages at a time and saves progress from the furthest page on screen. The Two pages button returns to one page. When a chapter knows its PDF pages, only that chapter moves; otherwise the book tracks how far into the file you have gone. After a chapter is completed, generate a review pack (consent required). The app reads that chapter from the PDF instead of using the title alone.
6. Inspect passages, edit, reject, or report a poor item, answer the quiz (scored on the server), and note the next due date (1 / 3 / 7 / 14 days, or 1 day after a weak result).
7. Open Exams for an exam grounded in the chapters you read. A new exam is four to six short problems: a situation, the measurements, and one quantity to find. It is not a list of single substitutions, and it is not one long scenario. Each calculation has its own script and Run. A written question has a text box. Submit at the bottom grades the exam as a count, such as 9/10. Seven out of ten passes. The chapter list stays closed until you open it. A plane problem draws the points from the exam data. Submit sends written answers for a grade after you consent.
8. Home is a field of category groups. Each category has one continuous bar, the number of finished sources divided by every source in that category, printed as a percent. A source counts only when every planned part of it is finished. A book or article that is a PDF is measured in pages: pages read over the page count of the file, once that count is known. Until the file length is known, a book uses the pages of the chapters kept in the plan, and a chapter left out of the plan is not included. A book that is not a PDF stays one segment per planned chapter, labelled with finished chapters over that count. A plan with nothing selected and no page count shows 0/0. A course is one segment per lesson, labelled the same way. A follow-along with confirmed steps is one segment per step, labelled the same way. A follow-along with no step list is one segment, filled when it is finished. A video is measured by watched length over full length, once the player knows that length. A workshop project is one segment per task, filled only when that task is in Done, labelled done over total. An article without a PDF is one bar, labelled with a percent. A book with no outline and no page count yet is a single segment from how far you have read. A row shows a book, a scroll, or the course site's mark, then the title. Udemy, Coursera, Udacity, MIT, and the other known course links are named from that address. Within a category the furthest along is first, and a finished resource is last. A resource with every planned part finished is marked done: a green row, a check, and a green edge on its bar. A category with more than ten resources keeps the rest in its own scroll. One mark before the title means high priority, two marks mean top, and none is the default. A long book keeps one continuous bar, and the progress color is drawn in front of the divider. Items with no category stay on their own shelf and do not appear here. Exercise sheets and exams are not on the field. Hover a row for its kind, category, priority, and the same bar. A book or article with a library PDF opens the reader; otherwise it opens its own page. A course, a follow-along, a video, or a workshop project opens its page. A video or playlist opens the player. The categories run across the width of the window at full size, and the field scrolls when they are taller than the screen. The charts sit in a column on the left, clear of the lists. A gauge shows pages per day: the needle is this week, a mark is this month, and the end of the dial is the fastest week on record. A paper log counts once it moves the furthest page. The week and the month each show pages against the period before, and whether that is ahead or behind. The week chart is pages moved on each of the last seven days, with the busiest day numbered on the axis. The book chart follows the furthest page of the three books that moved in the last four weeks. The day chart marks each of those 28 days that had a new page or an exam. The exam chart plots the latest scores out of 10, with a pass line at 7.
9. Export JSON backup from Settings. `npm run db:backup` writes `data/backup-<timestamp>.json` at the repo root. That dump includes books, chapters, progress, reviews, rewards, exam projects, articles, courses, follow-alongs, videos, workshop boards, and exercise suggestions. Restoring replaces those tables. Book and chapter rows are never dropped by a schema update.
10. Articles are readings that are not books. Attach a PDF from the library folder, keep a short note, and read it in the app. An article does not open an exam. Assign a category and a priority and it joins that group on Home.
11. Courses are a separate shelf. Paste a URL and title. The course page reads the public lesson list and asks you to confirm it, and the category is chosen on that same page. A Udemy link loads each lecture, quiz, and practice title. A Coursera course loads every video, reading, quiz, and lab, and checks those titles against the counts printed on the page. A Coursera specialization or professional certificate opens each course in order and does the same. Udacity reads the lesson list published with the page, including projects. Crash Course reads each video title. An MIT OpenCourseWare link loads the lecture titles from its notes page, including when you paste the course home. Videos, transcripts, and files stay on the course site. A count that does not match is shown before you confirm, and missing titles are not invented. Any other public page can be read for headings, or paste a lesson list. Open launches the real site in a new tab. Mark a lesson Done or Still here when you come back. Delete removes that course and its lessons. A category and a priority put its lessons on Home.
12. Follow-alongs are a separate shelf for GitHub repos and other links you work through. Paste a title and URL. Open launches the real page in a new tab, and the files stay there. A public GitHub README can offer its headings as a step list. Nothing is stored as a step until you confirm, and missing steps are not invented. If there is no list, the follow-along stays one item: not started, in progress, or finished. A category and a priority put it on Home. It does not open an exam.
13. Videos are a separate shelf for YouTube links. A video opens in an embedded player. Progress is the furthest second watched over the length, stored in seconds and shown as minutes and seconds. Seeking backward does not reduce it. A playlist stores the video titles and lengths that YouTube publishes, and each video opens on its own. Playlist progress is the watched length of those videos over their combined length. A channel stays one link. Attach the playlists and videos you mean to watch; the channel is not scraped for every upload. The files stay on YouTube. A category and a priority put it on Home. It does not open an exam.
14. Workshop is a kanban of projects you define, with columns TODO, In progress, Test, and Done. It is not the exam workbook under Exams. Assign a category and the project appears on Home, one segment per task, filled only when that task is Done. Priority is none, high, or top, the same marks used on books, articles, and courses. Planning a project can call OpenRouter after the same kind of consent used elsewhere, and only when you press Plan. Plan adds small TODO cards, one deliverable each, and leaves cards already on the board. Without a key, add and move cards yourself. Dropping a card on Done plays a short shine.
15. Exercise search builds a set of Google queries for PDF exercise sheets on university sites (`filetype:pdf`, `site:.edu` and other academic domains). Finished chapters and lessons are grouped when they are the same topic: a chapter title replaces its numbered sections, and similar titles such as “Products of Vectors” and “Algebra of Vectors” share one query. Each topic is its own query, up to eight. It runs only while the server is running, about once a day after you opt in, and when you press Search now. The page shows the queries that will be sent. Set `EXERCISE_SEARCH_ENDPOINT` and `EXERCISE_SEARCH_API_KEY` in `.env`. With no key, Search now explains that and does not invent results. Accepting a suggestion adds an exercise sheet on the Exercises page, not among articles. It is not attached as a book and the file is not downloaded. Rejecting removes it from the waiting list. Nothing searches while the Mac server is stopped.

## Calculations

Each line in an exam is a calculation, such as `relation = Eq(x, y + 1)`. SymPy's mathematical names are available. A name is the SymPy function when you call it, and a symbol when you write it on its own. `from sympy import Name` adds another SymPy name, including a one-letter name such as `N`.

The checker parses the text as calculation data. Two results match when SymPy finds them equal, including a rewritten equation such as `Eq(x - y, 1)`. Plotting and printing names are unavailable. An exam that needs numbers states those numbers in the prompt or the given data.

## Persistence

SQLite is gitignored. Schema migrations run on startup and only add tables and columns. Set `DATABASE_PATH` in `.env` to an **absolute** path both this app and any other local reader share (the example uses `/Users/you/Dev/Proficere/server/data/progress-island.db`). Leave `DATABASE_PATH` unset to use `data/progress-island.db` at the repo root. `npm run db:backup` always writes `data/backup-<timestamp>.json` at the repo root.

### External read-only access

Another app on the same Mac can open that SQLite file for a resource list and progress. Keep Proficere as the only writer.

Open read-only, for example with the URI `file:/ABS/PATH/progress-island.db?mode=ro` or better-sqlite3 `{ readonly: true }`. The journal is WAL. Do not run migrations from the other app, and do not open a second write connection. Retry a query if you hit a brief `SQLITE_BUSY`.

**Resources (books):**

```sql
SELECT id, title, author, edition, isbn, identifiers, catalog_url,
       library_filename, sort_order, updated_at
FROM books
ORDER BY sort_order, title;
```

`identifiers` is JSON text. Useful keys: `category`, `coverUrl`, `readPdfPage`, `lastPdfPage`, `pdfPageCount`, `libraryFilename` (also mirrored as `library_filename` on the row when attached).

**Progress (chapters):**

```sql
SELECT id, book_id, parent_id, number, title, outline_position,
       pdf_page_start, pdf_page_end, selected,
       progress_percent, status, page_position, updated_at
FROM chapters
WHERE selected = 1
ORDER BY book_id, outline_position;
```

`progress_percent` (0–100) and `status` (`not_started` | `in_progress` | `completed`) are the progress fields to surface. `page_position` like `pdf:58` is the furthest credited PDF page for that chapter. Join on `book_id` for a per-book outline with progress.

Do not write `chapters`, `progress_events`, or `settings` from the other app. Do not read `source_documents.text` unless you need chapter text; it is large. Exam pass state is separate from chapter progress (`project_reviews` / skip settings); a reading-list UI can ignore exams.

## PDF limits (POC)

Selecting a PDF has no size cap. Bookmarks and the first opening pages supply the title and chapter list. The book reader opens an attached file two pages at a time. The Two pages button returns to one page for that session. An article opens one page at a time. A chapter search scans up to 800 pages.

A PDF library folder (`LIBRARY_PATH` in `.env`, or Settings) is where that file is kept. Review generation still reads only the matching chapter, up to 40 PDF pages, and only from text-based PDFs. A scanned PDF can be viewed. Its pages have no text to extract, and OCR is out of scope.

## Tests

```bash
npm test
```

Covers progress math, review scheduling, quote grounding, outline extraction from the fixture, reward idempotency, quiz scoring, backup restore (including articles, courses, follow-alongs, videos, workshop cards, and exercise suggestions), PDF chapter choice, course lesson progress, deleting a course, follow-along steps, video watch time, public outlines from Udemy, Coursera, and MIT OpenCourseWare, the SymPy derivation checker, and disabled AI without a key.

## Architecture

- `client/` React + Vite home field
- `server/` Express + SQLite + OpenRouter adapter
- `shared/` Zod schemas and domain rules
- `checker/` SymPy derivation checker, run with uv

One repo, one backend process, localhost by default. Do not expose this unauthenticated library on a public host.

## Known limitations

- Catalog contents exist only when Open Library has a table of contents for the selected edition. Otherwise select the PDF. A scanned file cannot supply a title or chapter list.
- Chapter text is found by searching the PDF for the confirmed chapter title. A title that does not appear in the file cannot be grounded.
- OpenRouter review quality depends on the model you choose; grounding checks reject quotes that are not in the source, not factual correctness.
- No background reminders, and no exercise search, while the Mac server is stopped.
- Exercise search only calls the endpoint you configure. It does not sign in to a publisher, bypass a paywall, or download files into the book library.
- Course import stores titles only. It does not download Udemy lectures, Coursera videos, Udacity projects, or MIT OpenCourseWare PDFs. A Coursera page that is not a course or specialization, and an OpenCourseWare course with no lecture-notes table, still need a pasted list. A group whose printed count does not match the titles found is reported on the confirm step.
- No native mobile app or home-screen widget.
- Reduced motion shows the finished bars and skips the fill-in animation. Tracking remains usable.

## Commands

| Command | Purpose |
|---|---|
| `npm run dev` | API + Vite together |
| `npm start` | Production build served from the API |
| `npm test` | Unit and API tests |
| `npm run db:backup` | JSON dump of the SQLite library |
| `npm run db:seed` | Load the initial navigation/estimation book list (skips titles already in the library) |
