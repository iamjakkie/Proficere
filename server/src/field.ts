import {
  articlePdfProgress,
  articleSegments,
  bookPdfProgress,
  bookSegments,
  cleanPriority,
  courseProvider,
  courseSegments,
  followAlongSegments,
  githubRepo,
  growthForBook,
  pageSegments,
  watchSegments,
  watchTotals,
  workshopSegments,
  type FieldResource,
} from "@progress-island/shared";
import type { Db } from "./db.js";
import {
  listArticles,
  listCourses,
  listFollowAlongSteps,
  listFollowAlongs,
  listLessons,
  listWorkshopCards,
  listWorkshopProjects,
} from "./shelf-store.js";
import { listVideos, videoWatchParts } from "./video-store.js";
import { listBooks, listCategories, listChapters } from "./store.js";

function assigned(category: string | null, ids: Set<string>): string | null {
  if (!category || !ids.has(category)) return null;
  return category;
}

/** Books, articles, courses, follow-alongs, videos, and workshop projects for the home field. Exercise sheets and exams are not included. */
export function fieldResources(db: Db): FieldResource[] {
  const ids = new Set(listCategories(db).map((category) => category.id));
  const resources: FieldResource[] = [];

  for (const book of listBooks(db)) {
    const chapters = listChapters(db, book.id);
    const pdf = book.libraryFilename ? bookPdfProgress(chapters, book.identifiers) : null;
    resources.push({
      id: book.id,
      kind: "book",
      title: book.title,
      category: assigned(book.identifiers.category?.trim() || null, ids),
      href: book.libraryFilename ? `/books/${book.id}/read` : `/books/${book.id}`,
      priority: cleanPriority(book.identifiers.priority),
      provider: null,
      providerLabel: null,
      segments: pdf ? pageSegments(pdf.read, pdf.total) : bookSegments(chapters, growthForBook(chapters, book.identifiers)),
      pages: pdf != null,
    });
  }

  for (const article of listArticles(db)) {
    if (article.kind === "workbook") continue;
    const pdf = article.libraryFilename ? articlePdfProgress(article.pagePosition, article.pageCount) : null;
    resources.push({
      id: article.id,
      kind: "article",
      title: article.title,
      category: assigned(article.category, ids),
      href: article.libraryFilename ? `/articles/${article.id}/read` : `/articles/${article.id}`,
      priority: article.priority,
      provider: null,
      providerLabel: null,
      segments: pdf ? pageSegments(pdf.read, pdf.total) : articleSegments(article.progressPercent),
      pages: pdf != null,
    });
  }

  for (const course of listCourses(db)) {
    const lessons = listLessons(db, course.id);
    const provider = courseProvider(course.url);
    resources.push({
      id: course.id,
      kind: "course",
      title: course.title,
      category: assigned(course.category, ids),
      href: `/courses/${course.id}`,
      priority: course.priority,
      provider: provider.id,
      providerLabel: provider.label,
      segments: courseSegments(lessons),
    });
  }

  for (const followAlong of listFollowAlongs(db)) {
    const steps = listFollowAlongSteps(db, followAlong.id);
    const github = Boolean(githubRepo(followAlong.url));
    resources.push({
      id: followAlong.id,
      kind: "followAlong",
      title: followAlong.title,
      category: assigned(followAlong.category, ids),
      href: `/follow-alongs/${followAlong.id}`,
      priority: followAlong.priority,
      provider: github ? "github" : null,
      providerLabel: github ? "GitHub" : "Follow-along",
      segments: followAlongSegments(followAlong.status, steps),
    });
  }

  for (const video of listVideos(db)) {
    const parts = videoWatchParts(db, video);
    const totals = watchTotals(parts);
    resources.push({
      id: video.id,
      kind: "video",
      title: video.title,
      category: assigned(video.category, ids),
      href: video.kind === "channel" ? `/videos/${video.id}` : `/videos/${video.id}/watch`,
      priority: video.priority,
      provider: "youtube",
      providerLabel: video.kind === "playlist" ? "Playlist" : video.kind === "channel" ? "Channel" : "YouTube",
      segments: watchSegments(parts),
      watch: totals.durationSeconds > 0 ? totals : null,
    });
  }

  for (const project of listWorkshopProjects(db)) {
    const cards = listWorkshopCards(db, project.id);
    resources.push({
      id: project.id,
      kind: "workshop",
      title: project.title,
      category: assigned(project.category, ids),
      href: `/workshop/${project.id}`,
      priority: project.priority,
      provider: null,
      providerLabel: null,
      segments: workshopSegments(cards),
    });
  }

  return resources.sort((a, b) => a.title.localeCompare(b.title) || a.kind.localeCompare(b.kind));
}
