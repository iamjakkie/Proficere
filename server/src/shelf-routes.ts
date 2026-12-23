import type { Express, NextFunction, Request, Response } from "express";
import path from "node:path";
import { z } from "zod";
import {
  AppError,
  watchTotals,
  WorkshopColumnSchema,
  WorkshopPlanSchema,
} from "@progress-island/shared";
import { aiConfigured } from "./config.js";
import type { Db } from "./db.js";
import { exerciseSearchState, runManualExerciseSearch } from "./exercise-search.js";
import { chatJson } from "./openrouter.js";
import {
  acceptSuggestion,
  addPlannedCards,
  articlePdfFile,
  attachArticlePdf,
  confirmLessons,
  setArticleCategory,
  setArticlePriority,
  setCourseCategory,
  setCoursePriority,
  setFollowAlongCategory,
  setFollowAlongPriority,
  setFollowAlongStepDone,
  createArticle,
  confirmFollowAlongSteps,
  createCourse,
  createFollowAlong,
  deleteCourse,
  deleteFollowAlong,
  createWorkshopCard,
  createWorkshopProject,
  getArticle,
  getCourse,
  getFollowAlong,
  getWorkshopProject,
  listArticles,
  listCourses,
  listFollowAlongSteps,
  listFollowAlongs,
  listLessons,
  listWorkshopCards,
  listWorkshopProjects,
  setWorkshopPriority,
  recordArticleReading,
  rejectSuggestion,
  setLessonDone,
  updateArticle,
  updateFollowAlong,
  updateWorkshopCard,
  updateWorkshopProject,
} from "./shelf-store.js";
import { fetchFollowAlongSteps } from "./follow-along.js";
import { fetchLessonTitles } from "./syllabus.js";
import {
  createVideo,
  deleteVideo,
  getVideo,
  listChildVideos,
  listVideoItems,
  listVideos,
  recordVideoWatch,
  refreshPlaylistFromYoutube,
  setVideoCategory,
  setVideoPriority,
  syncPlaylistItems,
  updateVideo,
  videoWatchParts,
} from "./video-store.js";

function asyncHandler(fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>) {
  return (req: Request, res: Response, next: NextFunction) => {
    void fn(req, res, next).catch(next);
  };
}

function requireConsent(consent: boolean | undefined): void {
  if (!consent) {
    throw new AppError(
      "Planning sends this description to OpenRouter and then to the selected model provider. Confirm that you understand this before continuing. Local SQLite storage does not mean processing stays on this Mac.",
      "consent_required",
      400,
    );
  }
}

export function registerShelfRoutes(app: Express, db: Db): void {
  app.get("/api/articles", (_req, res) => {
    res.json({ articles: listArticles(db) });
  });

  app.post(
    "/api/articles",
    asyncHandler(async (req, res) => {
      const body = z
        .object({
          title: z.string().min(1),
          kind: z.enum(["article", "workbook"]).optional(),
          note: z.string().optional().nullable(),
        })
        .parse(req.body);
      res.status(201).json({ article: createArticle(db, body) });
    }),
  );

  app.get(
    "/api/articles/:id",
    asyncHandler(async (req, res) => {
      res.json({ article: getArticle(db, req.params.id) });
    }),
  );

  app.patch(
    "/api/articles/:id",
    asyncHandler(async (req, res) => {
      const body = z
        .object({
          title: z.string().min(1).optional(),
          note: z.string().nullable().optional(),
          status: z.enum(["not_started", "reading", "completed"]).optional(),
        })
        .parse(req.body);
      res.json({ article: updateArticle(db, req.params.id, body) });
    }),
  );

  app.put(
    "/api/articles/:id/category",
    asyncHandler(async (req, res) => {
      const body = z.object({ category: z.string().min(1).max(40).nullable() }).parse(req.body);
      res.json({ article: setArticleCategory(db, req.params.id, body.category) });
    }),
  );

  app.put(
    "/api/articles/:id/priority",
    asyncHandler(async (req, res) => {
      const body = z.object({ priority: z.enum(["none", "high", "top"]) }).parse(req.body);
      res.json({ article: setArticlePriority(db, req.params.id, body.priority) });
    }),
  );

  app.put(
    "/api/articles/:id/library",
    asyncHandler(async (req, res) => {
      const body = z.object({ filename: z.string().nullable() }).parse(req.body);
      res.json({ article: attachArticlePdf(db, req.params.id, body.filename) });
    }),
  );

  app.post(
    "/api/articles/:id/reading",
    asyncHandler(async (req, res) => {
      const body = z
        .object({
          page: z.number().int().positive(),
          pageCount: z.number().int().positive(),
        })
        .parse(req.body);
      res.json({ article: recordArticleReading(db, req.params.id, body.page, body.pageCount) });
    }),
  );

  app.get("/api/articles/:id/pdf", (req, res, next) => {
    try {
      const file = articlePdfFile(db, req.params.id);
      const base = path.basename(file);
      res.setHeader("Content-Disposition", `inline; filename*=UTF-8''${encodeURIComponent(base)}`);
      res.sendFile(file, (err) => {
        if (!err || res.headersSent) return;
        next(err);
      });
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/courses", (_req, res) => {
    const courses = listCourses(db).map((course) => {
      const lessons = listLessons(db, course.id);
      return {
        ...course,
        lessonCount: lessons.length,
        doneCount: lessons.filter((lesson) => lesson.done).length,
      };
    });
    res.json({ courses });
  });

  app.post(
    "/api/courses/syllabus",
    asyncHandler(async (req, res) => {
      const body = z.object({ url: z.string().min(1) }).parse(req.body);
      res.json(await fetchLessonTitles(body.url));
    }),
  );

  app.post(
    "/api/courses",
    asyncHandler(async (req, res) => {
      const body = z
        .object({
          title: z.string().min(1),
          url: z.string().min(1),
          note: z.string().optional().nullable(),
        })
        .parse(req.body);
      res.status(201).json({ course: createCourse(db, body) });
    }),
  );

  app.get(
    "/api/courses/:id",
    asyncHandler(async (req, res) => {
      const course = getCourse(db, req.params.id);
      res.json({ course, lessons: listLessons(db, course.id) });
    }),
  );

  app.delete(
    "/api/courses/:id",
    asyncHandler(async (req, res) => {
      deleteCourse(db, req.params.id);
      res.json({ ok: true });
    }),
  );

  app.put(
    "/api/courses/:id/category",
    asyncHandler(async (req, res) => {
      const body = z.object({ category: z.string().min(1).max(40).nullable() }).parse(req.body);
      res.json({ course: setCourseCategory(db, req.params.id, body.category) });
    }),
  );

  app.put(
    "/api/courses/:id/priority",
    asyncHandler(async (req, res) => {
      const body = z.object({ priority: z.enum(["none", "high", "top"]) }).parse(req.body);
      res.json({ course: setCoursePriority(db, req.params.id, body.priority) });
    }),
  );

  app.post(
    "/api/courses/:id/lessons/confirm",
    asyncHandler(async (req, res) => {
      const body = z
        .object({
          titles: z.array(z.string()),
          category: z.string().min(1).max(40).nullable().optional(),
        })
        .parse(req.body);
      const titles = body.titles.map((title) => title.trim()).filter((title) => title.length > 0);
      res.json(confirmLessons(db, req.params.id, titles, body.category));
    }),
  );

  app.patch(
    "/api/courses/:id/lessons/:lessonId",
    asyncHandler(async (req, res) => {
      const body = z.object({ done: z.boolean() }).parse(req.body);
      res.json({ lesson: setLessonDone(db, req.params.id, req.params.lessonId, body.done) });
    }),
  );

  app.get("/api/follow-alongs", (_req, res) => {
    const followAlongs = listFollowAlongs(db).map((item) => {
      const steps = listFollowAlongSteps(db, item.id);
      return {
        ...item,
        stepCount: steps.length,
        doneCount: steps.filter((step) => step.done).length,
      };
    });
    res.json({ followAlongs });
  });

  app.post(
    "/api/follow-alongs/preview",
    asyncHandler(async (req, res) => {
      const body = z.object({ url: z.string().min(1) }).parse(req.body);
      res.json(await fetchFollowAlongSteps(body.url));
    }),
  );

  app.post(
    "/api/follow-alongs",
    asyncHandler(async (req, res) => {
      const body = z
        .object({
          title: z.string().min(1),
          url: z.string().min(1),
          note: z.string().optional().nullable(),
        })
        .parse(req.body);
      res.status(201).json({ followAlong: createFollowAlong(db, body) });
    }),
  );

  app.get(
    "/api/follow-alongs/:id",
    asyncHandler(async (req, res) => {
      const followAlong = getFollowAlong(db, req.params.id);
      res.json({ followAlong, steps: listFollowAlongSteps(db, followAlong.id) });
    }),
  );

  app.patch(
    "/api/follow-alongs/:id",
    asyncHandler(async (req, res) => {
      const body = z
        .object({
          title: z.string().min(1).optional(),
          note: z.string().nullable().optional(),
          status: z.enum(["not_started", "in_progress", "completed"]).optional(),
        })
        .parse(req.body);
      res.json({ followAlong: updateFollowAlong(db, req.params.id, body) });
    }),
  );

  app.delete(
    "/api/follow-alongs/:id",
    asyncHandler(async (req, res) => {
      deleteFollowAlong(db, req.params.id);
      res.json({ ok: true });
    }),
  );

  app.put(
    "/api/follow-alongs/:id/category",
    asyncHandler(async (req, res) => {
      const body = z.object({ category: z.string().min(1).max(40).nullable() }).parse(req.body);
      res.json({ followAlong: setFollowAlongCategory(db, req.params.id, body.category) });
    }),
  );

  app.put(
    "/api/follow-alongs/:id/priority",
    asyncHandler(async (req, res) => {
      const body = z.object({ priority: z.enum(["none", "high", "top"]) }).parse(req.body);
      res.json({ followAlong: setFollowAlongPriority(db, req.params.id, body.priority) });
    }),
  );

  app.post(
    "/api/follow-alongs/:id/steps/confirm",
    asyncHandler(async (req, res) => {
      const body = z
        .object({
          titles: z.array(z.string()),
          category: z.string().min(1).max(40).nullable().optional(),
        })
        .parse(req.body);
      const titles = body.titles.map((title) => title.trim()).filter((title) => title.length > 0);
      res.json(confirmFollowAlongSteps(db, req.params.id, titles, body.category));
    }),
  );

  app.patch(
    "/api/follow-alongs/:id/steps/:stepId",
    asyncHandler(async (req, res) => {
      const body = z.object({ done: z.boolean() }).parse(req.body);
      res.json({ step: setFollowAlongStepDone(db, req.params.id, req.params.stepId, body.done) });
    }),
  );

  app.get("/api/videos", (_req, res) => {
    const videos = listVideos(db).map((video) => {
      const totals = watchTotals(videoWatchParts(db, video));
      return { ...video, watchedSeconds: totals.watchedSeconds, durationSeconds: totals.durationSeconds || null };
    });
    res.json({ videos });
  });

  app.post(
    "/api/videos",
    asyncHandler(async (req, res) => {
      const body = z
        .object({
          title: z.string().optional().nullable(),
          url: z.string().min(1),
          note: z.string().optional().nullable(),
          parentId: z.string().uuid().optional().nullable(),
        })
        .parse(req.body);
      res.status(201).json({ video: await createVideo(db, body) });
    }),
  );

  app.get(
    "/api/videos/:id",
    asyncHandler(async (req, res) => {
      let video = getVideo(db, req.params.id);
      if (video.kind === "playlist" && listVideoItems(db, video.id).length === 0) {
        await refreshPlaylistFromYoutube(db, video.id);
        video = getVideo(db, video.id);
      }
      const totals = watchTotals(videoWatchParts(db, video));
      res.json({
        video: { ...video, watchedSeconds: totals.watchedSeconds, durationSeconds: totals.durationSeconds || video.durationSeconds },
        items: listVideoItems(db, video.id),
        children: listChildVideos(db, video.id).map((child) => {
          const childTotals = watchTotals(videoWatchParts(db, child));
          return { ...child, watchedSeconds: childTotals.watchedSeconds, durationSeconds: childTotals.durationSeconds || null };
        }),
      });
    }),
  );

  app.patch(
    "/api/videos/:id",
    asyncHandler(async (req, res) => {
      const body = z
        .object({
          title: z.string().min(1).optional(),
          note: z.string().nullable().optional(),
        })
        .parse(req.body);
      res.json({ video: updateVideo(db, req.params.id, body) });
    }),
  );

  app.delete(
    "/api/videos/:id",
    asyncHandler(async (req, res) => {
      deleteVideo(db, req.params.id);
      res.json({ ok: true });
    }),
  );

  app.put(
    "/api/videos/:id/category",
    asyncHandler(async (req, res) => {
      const body = z.object({ category: z.string().min(1).max(40).nullable() }).parse(req.body);
      res.json({ video: setVideoCategory(db, req.params.id, body.category) });
    }),
  );

  app.put(
    "/api/videos/:id/priority",
    asyncHandler(async (req, res) => {
      const body = z.object({ priority: z.enum(["none", "high", "top"]) }).parse(req.body);
      res.json({ video: setVideoPriority(db, req.params.id, body.priority) });
    }),
  );

  app.post(
    "/api/videos/:id/watch",
    asyncHandler(async (req, res) => {
      const body = z
        .object({
          watchedSeconds: z.number().min(0),
          durationSeconds: z.number().positive().nullable().optional(),
          youtubeId: z.string().min(1).nullable().optional(),
        })
        .parse(req.body);
      res.json(recordVideoWatch(db, req.params.id, body));
    }),
  );

  app.post(
    "/api/videos/:id/items",
    asyncHandler(async (req, res) => {
      const body = z
        .object({
          items: z.array(
            z.object({
              youtubeId: z.string().min(1),
              title: z.string().optional().default(""),
              durationSeconds: z.number().int().positive().nullable().optional(),
            }),
          ),
        })
        .parse(req.body);
      res.json({
        items: await syncPlaylistItems(
          db,
          req.params.id,
          body.items.map((item) => ({
            youtubeId: item.youtubeId,
            title: item.title,
            durationSeconds: item.durationSeconds ?? null,
          })),
        ),
        video: getVideo(db, req.params.id),
      });
    }),
  );

  app.get("/api/workshop/projects", (_req, res) => {
    res.json({ projects: listWorkshopProjects(db), ai: { configured: aiConfigured() } });
  });

  app.post(
    "/api/workshop/projects",
    asyncHandler(async (req, res) => {
      const body = z
        .object({
          title: z.string().min(1),
          description: z.string().optional().nullable(),
          category: z.string().optional().nullable(),
          tags: z.array(z.string()).optional(),
          priority: z.enum(["none", "high", "top"]).optional(),
        })
        .parse(req.body);
      res.status(201).json({ project: createWorkshopProject(db, body) });
    }),
  );

  app.get(
    "/api/workshop/projects/:id",
    asyncHandler(async (req, res) => {
      const project = getWorkshopProject(db, req.params.id);
      res.json({
        project,
        cards: listWorkshopCards(db, project.id),
        projects: listWorkshopProjects(db),
        ai: { configured: aiConfigured() },
      });
    }),
  );

  app.patch(
    "/api/workshop/projects/:id",
    asyncHandler(async (req, res) => {
      const body = z
        .object({
          title: z.string().min(1).optional(),
          description: z.string().nullable().optional(),
          category: z.string().nullable().optional(),
          tags: z.array(z.string()).optional(),
        })
        .parse(req.body);
      res.json({ project: updateWorkshopProject(db, req.params.id, body) });
    }),
  );

  app.put(
    "/api/workshop/projects/:id/priority",
    asyncHandler(async (req, res) => {
      const body = z.object({ priority: z.enum(["none", "high", "top"]) }).parse(req.body);
      res.json({ project: setWorkshopPriority(db, req.params.id, body.priority) });
    }),
  );

  app.post(
    "/api/workshop/projects/:id/cards",
    asyncHandler(async (req, res) => {
      const body = z
        .object({
          title: z.string().min(1),
          detail: z.string().optional().nullable(),
          column: WorkshopColumnSchema.optional(),
        })
        .parse(req.body);
      res.status(201).json({ card: createWorkshopCard(db, req.params.id, body) });
    }),
  );

  app.post(
    "/api/workshop/projects/:id/plan",
    asyncHandler(async (req, res) => {
      const body = z
        .object({
          description: z.string().min(1),
          consent: z.boolean().optional(),
        })
        .parse(req.body);
      if (!aiConfigured()) {
        throw new AppError(
          "Configure OpenRouter to enable AI. Add OPENROUTER_API_KEY and OPENROUTER_MODEL to .env. The board still works without a plan.",
          "missing_config",
          400,
        );
      }
      requireConsent(body.consent);
      const project = updateWorkshopProject(db, req.params.id, { description: body.description });
      const system = [
        "Split a project into kanban tasks. Return JSON {\"cards\":[{\"title\":\"one imperative task\",\"detail\":\"one sentence, or empty\",\"column\":\"todo\"}]}.",
        "Each card is one deliverable that can move to Done on its own. A milestone with four tasks is four cards.",
        "A card is not a crate, a subsystem, or a campaign. Do not put the workspace and the conventions note on one card.",
        "Title is one step, at most 120 characters, with no second sentence. Detail is one sentence of at most 180 characters saying how you know it is done, or empty.",
        "Every column is todo. Return 4 to 16 cards, in the order the work is done. Do not pad, and do not merge later work into module cards.",
        "Size, not content to copy: Create the cargo workspace with the five crates and pick the linear-algebra crate. Write a one-page conventions note for frames, quaternions, units, gravity, and timestamps. Set up CI for fmt, clippy, tests, and a seeded RNG. Write the scope paragraph into the README.",
        "Do not invent credentials, downloads, or accounts.",
      ].join(" ");
      const packet = [
        `Title: ${project.title}`,
        `Category: ${project.category ?? "none"}`,
        `Tags: ${project.tags.join(", ") || "none"}`,
        `Description:\n${body.description}`,
      ].join("\n");
      let plan;
      try {
        plan = await chatJson(WorkshopPlanSchema, system, packet);
      } catch (err) {
        if (!(err instanceof AppError) || err.code !== "validation") throw err;
        plan = await chatJson(
          WorkshopPlanSchema,
          system,
          `${packet}\n\nThe previous cards were rejected: ${err.message} Shorten every detail to one sentence under 180 characters and keep each title a single step.`,
        );
      }
      const cards = addPlannedCards(db, project.id, plan);
      res.json({ project, cards: listWorkshopCards(db, project.id), added: cards.length });
    }),
  );

  app.patch(
    "/api/workshop/cards/:id",
    asyncHandler(async (req, res) => {
      const body = z
        .object({
          title: z.string().min(1).optional(),
          detail: z.string().nullable().optional(),
          column: WorkshopColumnSchema.optional(),
          position: z.number().int().nonnegative().optional(),
        })
        .parse(req.body);
      res.json({ card: updateWorkshopCard(db, req.params.id, body) });
    }),
  );

  app.get("/api/exercise-search", (_req, res) => {
    res.json(exerciseSearchState(db));
  });

  app.post(
    "/api/exercise-search",
    asyncHandler(async (req, res) => {
      const body = z.object({ consent: z.boolean().optional() }).parse(req.body ?? {});
      res.json(await runManualExerciseSearch(db, Boolean(body.consent)));
    }),
  );

  app.post(
    "/api/exercise-suggestions/:id/accept",
    asyncHandler(async (req, res) => {
      res.json(acceptSuggestion(db, req.params.id));
    }),
  );

  app.post(
    "/api/exercise-suggestions/:id/reject",
    asyncHandler(async (req, res) => {
      rejectSuggestion(db, req.params.id);
      res.json({ suggestions: exerciseSearchState(db).suggestions });
    }),
  );
}
