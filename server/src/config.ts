import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";

const root = path.resolve(import.meta.dirname, "../..");
dotenv.config({ path: path.join(root, ".env") });

export const config = {
  host: process.env.HOST ?? "127.0.0.1",
  port: Number(process.env.PORT ?? 3001),
  databasePath:
    process.env.DATABASE_PATH ?? path.join(root, "data", "progress-island.db"),
  openRouterKey: process.env.OPENROUTER_API_KEY?.trim() ?? "",
  openRouterModel: process.env.OPENROUTER_MODEL?.trim() ?? "",
  clientOrigin: `http://127.0.0.1:${process.env.CLIENT_PORT ?? "5173"}`,
  libraryPath: process.env.LIBRARY_PATH?.trim() ?? "",
  exerciseSearchEndpoint: process.env.EXERCISE_SEARCH_ENDPOINT?.trim() ?? "",
  exerciseSearchApiKey: process.env.EXERCISE_SEARCH_API_KEY?.trim() ?? "",
  root,
};

export function exerciseSearchConfigured(): boolean {
  return Boolean(config.exerciseSearchEndpoint && config.exerciseSearchApiKey);
}

export function ensureDataDir(): void {
  fs.mkdirSync(path.dirname(path.resolve(config.databasePath)), { recursive: true });
}

export function aiConfigured(): boolean {
  return Boolean(config.openRouterKey && config.openRouterModel);
}

/**
 * Milestone exams that pause reading. Off by default for now — set
 * EXAMS_ENABLED=true in .env when you want them back.
 */
export function examsEnabled(): boolean {
  const raw = process.env.EXAMS_ENABLED?.trim().toLowerCase();
  return raw === "1" || raw === "true" || raw === "on";
}
