import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "./app.js";
import { openDatabase } from "./db.js";

function tempDb() {
  const file = path.join(os.tmpdir(), `pi-dash-cache-${Date.now()}-${Math.random().toString(16).slice(2)}.db`);
  const db = openDatabase(file);
  return {
    db,
    file,
    cleanup() {
      db.close();
      fs.rmSync(file, { force: true });
      fs.rmSync(`${file}-wal`, { force: true });
      fs.rmSync(`${file}-shm`, { force: true });
    },
  };
}

describe("dashboard cache", () => {
  const handles: { cleanup: () => void }[] = [];
  afterEach(() => {
    while (handles.length) handles.pop()?.cleanup();
  });

  it("serves a cached Home payload until a write clears it", async () => {
    const h = tempDb();
    handles.push(h);
    const app = createApp(h.db);
    await request(app).post("/api/books").send({ title: "Cache Probe" }).expect(201);

    const first = await request(app).get("/api/dashboard").expect(200);
    expect(first.body.field.some((item: { title: string }) => item.title === "Cache Probe")).toBe(true);

    const second = await request(app).get("/api/dashboard").expect(200);
    expect(second.body).toEqual(first.body);

    await request(app).post("/api/books").send({ title: "After Write" }).expect(201);
    const third = await request(app).get("/api/dashboard").expect(200);
    expect(third.body.field.some((item: { title: string }) => item.title === "After Write")).toBe(true);
    expect(third.body.field).toHaveLength(first.body.field.length + 1);
  });
});
