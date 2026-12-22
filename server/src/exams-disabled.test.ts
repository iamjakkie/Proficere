import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "./app.js";
import { openDatabase } from "./db.js";

function tempDb() {
  const file = path.join(os.tmpdir(), `pi-exams-off-${Date.now()}-${Math.random().toString(16).slice(2)}.db`);
  const db = openDatabase(file);
  return {
    db,
    cleanup() {
      db.close();
      fs.rmSync(file, { force: true });
      fs.rmSync(`${file}-wal`, { force: true });
      fs.rmSync(`${file}-shm`, { force: true });
    },
  };
}

describe("exams disabled by default", () => {
  const handles: { cleanup: () => void }[] = [];
  const previous = process.env.EXAMS_ENABLED;

  afterEach(() => {
    while (handles.length) handles.pop()?.cleanup();
    if (previous === undefined) delete process.env.EXAMS_ENABLED;
    else process.env.EXAMS_ENABLED = previous;
  });

  it("lets reading finish a chapter without an exam gate", async () => {
    delete process.env.EXAMS_ENABLED;
    const h = tempDb();
    handles.push(h);
    const app = createApp(h.db);
    const created = await request(app).post("/api/books").send({ title: "No Exam" }).expect(201);
    const id = created.body.book.id as string;
    await request(app)
      .post(`/api/books/${id}/chapters/confirm`)
      .send({
        outline: [
          { number: null, title: "One", pdfPageStart: 1, pdfPageEnd: 1 },
          { number: null, title: "Two", pdfPageStart: 2, pdfPageEnd: 2 },
        ],
      })
      .expect(200);
    const held = await request(app).post(`/api/books/${id}/reading`).send({ page: 2, pageCount: 2 }).expect(200);
    expect(held.body.examGate).toBeNull();
    expect(held.body.chapters[0]).toMatchObject({ progressPercent: 100, status: "completed" });
    expect(held.body.chapters[1]).toMatchObject({ progressPercent: 100, status: "completed" });

    const ai = await request(app).get("/api/ai").expect(200);
    expect(ai.body.examsEnabled).toBe(false);
  });
});
