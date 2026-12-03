export type ReadingMark = { at: string; bookId: string; page: number };
export type ExamMark = { at: string; passed: boolean };

export type WeekDay = { date: string; pages: number };

export type WeekProgress = {
  days: WeekDay[];
  pages: number;
  activeDays: number;
  exams: number;
  passed: number;
};

export type ProgressSpan = {
  pages: number;
  activeDays: number;
  exams: number;
  passed: number;
};

export type Traction = {
  week: ProgressSpan;
  previousWeek: ProgressSpan;
  month: ProgressSpan;
  previousMonth: ProgressSpan;
};

export type PaceBook = { title: string; gained: number; points: number[] };
export type PaceDay = { date: string; active: boolean };
export type ExamScore = { date: string; score: number; total: number };

export type ReadingPace = {
  books: PaceBook[];
  days: PaceDay[];
  activeDays: number;
  scores: ExamScore[];
};

function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function shiftDay(date: Date, days: number): Date {
  const next = new Date(date.getTime());
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

function spanOf(progress: WeekProgress): ProgressSpan {
  return {
    pages: progress.pages,
    activeDays: progress.activeDays,
    exams: progress.exams,
    passed: progress.passed,
  };
}

/** A window of UTC days ending `offset` days before today. Pages are how far each book moved, not every revisit. */
export function progressWindow(
  readings: ReadingMark[],
  exams: ExamMark[],
  now = new Date(),
  length = 7,
  offset = 0,
): WeekProgress {
  const start = -(length - 1) - offset;
  const days: WeekDay[] = Array.from({ length }, (_, index) => ({
    date: dayKey(shiftDay(now, start + index)),
    pages: 0,
  }));
  const inWeek = new Set(days.map((day) => day.date));
  const byBook = new Map<string, ReadingMark[]>();
  for (const mark of readings) {
    if (!mark.bookId || !Number.isInteger(mark.page) || mark.page < 1) continue;
    const list = byBook.get(mark.bookId) ?? [];
    list.push(mark);
    byBook.set(mark.bookId, list);
  }
  for (const marks of byBook.values()) {
    marks.sort((a, b) => a.at.localeCompare(b.at));
    let furthest = 0;
    for (const mark of marks) {
      if (mark.page <= furthest) continue;
      const gained = mark.page - furthest;
      furthest = mark.page;
      const date = mark.at.slice(0, 10);
      const day = days.find((item) => item.date === date);
      if (day && inWeek.has(date)) day.pages += gained;
    }
  }
  const examDays = new Set<string>();
  let examCount = 0;
  let passed = 0;
  for (const exam of exams) {
    const date = exam.at.slice(0, 10);
    if (!inWeek.has(date)) continue;
    examCount += 1;
    if (exam.passed) passed += 1;
    examDays.add(date);
  }
  const activeDays = days.filter((day) => day.pages > 0 || examDays.has(day.date)).length;
  return {
    days,
    pages: days.reduce((sum, day) => sum + day.pages, 0),
    activeDays,
    exams: examCount,
    passed,
  };
}

export type ReadingSpeed = {
  /** Pages per day across the last 7 days. */
  week: number;
  /** Pages per day across the last 28 days. */
  month: number;
  /** Pages per day in the fastest 7-day stretch on record. */
  max: number;
};

function roundTenth(value: number): number {
  return Math.round(value * 10) / 10;
}

/** Pages gained on each day. A page already passed does not count again. */
export function pageGainsByDay(readings: ReadingMark[]): Map<string, number> {
  const byBook = new Map<string, ReadingMark[]>();
  for (const mark of readings) {
    if (!mark.bookId || !Number.isInteger(mark.page) || mark.page < 1) continue;
    const list = byBook.get(mark.bookId) ?? [];
    list.push(mark);
    byBook.set(mark.bookId, list);
  }
  const days = new Map<string, number>();
  for (const marks of byBook.values()) {
    marks.sort((a, b) => a.at.localeCompare(b.at));
    let furthest = 0;
    for (const mark of marks) {
      if (mark.page <= furthest) continue;
      const gained = mark.page - furthest;
      furthest = mark.page;
      const date = mark.at.slice(0, 10);
      days.set(date, (days.get(date) ?? 0) + gained);
    }
  }
  return days;
}

function pagesBetween(days: Map<string, number>, start: string, end: string): number {
  let total = 0;
  for (const [date, pages] of days) {
    if (date >= start && date <= end) total += pages;
  }
  return total;
}

/** Week and month pace, and the fastest week, in pages per day. */
export function readingSpeed(readings: ReadingMark[], now = new Date()): ReadingSpeed {
  const days = pageGainsByDay(readings);
  const today = dayKey(now);
  const week = pagesBetween(days, dayKey(shiftDay(now, -6)), today) / 7;
  const month = pagesBetween(days, dayKey(shiftDay(now, -27)), today) / 28;
  let fastest = 0;
  const first = [...days.keys()].sort()[0];
  if (first) {
    const start = new Date(`${first}T00:00:00.000Z`);
    const end = new Date(`${today}T00:00:00.000Z`);
    for (let cursor = start; cursor <= end; cursor = shiftDay(cursor, 1)) {
      const windowEnd = dayKey(cursor);
      const pages = pagesBetween(days, dayKey(shiftDay(cursor, -6)), windowEnd);
      if (pages > fastest) fastest = pages;
    }
  }
  const max = Math.max(fastest / 7, week, month);
  return { week: roundTenth(week), month: roundTenth(month), max: roundTenth(max) };
}

/** Seven UTC days ending today. */
export function weekProgress(readings: ReadingMark[], exams: ExamMark[], now = new Date()): WeekProgress {
  return progressWindow(readings, exams, now, 7, 0);
}

/** This week and this month, each beside the period just before it. */
export function readingTraction(readings: ReadingMark[], exams: ExamMark[], now = new Date()): Traction {
  return {
    week: spanOf(progressWindow(readings, exams, now, 7, 0)),
    previousWeek: spanOf(progressWindow(readings, exams, now, 7, 7)),
    month: spanOf(progressWindow(readings, exams, now, 28, 0)),
    previousMonth: spanOf(progressWindow(readings, exams, now, 28, 28)),
  };
}

const MONTH_DAYS = 28;

/** Four weeks of page gains for the books that moved, plus which days were active. */
export function readingPace(
  readings: (ReadingMark & { title?: string })[],
  exams: { at: string; grade: string | null }[],
  now = new Date(),
): ReadingPace {
  const days: PaceDay[] = Array.from({ length: MONTH_DAYS }, (_, index) => ({
    date: dayKey(shiftDay(now, index - (MONTH_DAYS - 1))),
    active: false,
  }));
  const indexOf = new Map(days.map((day, index) => [day.date, index]));
  const byBook = new Map<string, { title: string; marks: ReadingMark[] }>();
  for (const mark of readings) {
    if (!mark.bookId || !Number.isInteger(mark.page) || mark.page < 1) continue;
    const entry = byBook.get(mark.bookId) ?? { title: mark.title?.trim() || "Book", marks: [] };
    entry.marks.push(mark);
    byBook.set(mark.bookId, entry);
  }
  const books: PaceBook[] = [];
  for (const entry of byBook.values()) {
    entry.marks.sort((a, b) => a.at.localeCompare(b.at));
    let furthest = 0;
    let baseline = 0;
    const points = Array.from({ length: MONTH_DAYS }, () => 0);
    let seen = false;
    for (const mark of entry.marks) {
      if (mark.page <= furthest) continue;
      furthest = mark.page;
      const index = indexOf.get(mark.at.slice(0, 10));
      if (index == null) {
        baseline = furthest;
        continue;
      }
      points[index] = furthest;
      seen = true;
    }
    if (!seen) continue;
    let level = baseline;
    for (let index = 0; index < points.length; index += 1) {
      const next = points[index] > level ? points[index] : level;
      if (next > level) days[index].active = true;
      level = next;
      points[index] = level;
    }
    const gained = points[points.length - 1] - baseline;
    if (gained <= 0) continue;
    books.push({ title: entry.title, gained, points });
  }
  books.sort((a, b) => b.gained - a.gained || a.title.localeCompare(b.title));
  const scores = exams.flatMap((exam) => {
    const parsed = exam.grade?.match(/^(\d+)\/(\d+)$/);
    if (!parsed) return [];
    return [{ date: exam.at.slice(0, 10), score: Number(parsed[1]), total: Number(parsed[2]) }];
  });
  scores.sort((a, b) => a.date.localeCompare(b.date));
  for (const score of scores) {
    const day = days.find((item) => item.date === score.date);
    if (day) day.active = true;
  }
  return {
    books: books.slice(0, 3),
    days,
    activeDays: days.filter((day) => day.active).length,
    scores: scores.slice(-8),
  };
}
