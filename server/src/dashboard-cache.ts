/** In-memory Home payload. One user, local SQLite — avoid rebuilding the field on every visit. */

let cached: unknown | null = null;

export function getCachedDashboard(): unknown | null {
  return cached;
}

export function setCachedDashboard(body: unknown): void {
  cached = body;
}

export function invalidateDashboardCache(): void {
  cached = null;
}

/** Drop the Home cache after a successful write. Safe reads leave it alone. */
export function dashboardCacheInvalidator(
  req: { method: string },
  res: { statusCode: number; on: (event: "finish", listener: () => void) => void },
  next: () => void,
): void {
  if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") {
    next();
    return;
  }
  res.on("finish", () => {
    if (res.statusCode >= 200 && res.statusCode < 400) invalidateDashboardCache();
  });
  next();
}
