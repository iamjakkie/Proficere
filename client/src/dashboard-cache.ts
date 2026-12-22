import type { Dashboard } from "@progress-island/shared";

/** Last Home payload while the SPA stays open. Remounting `/` shows this immediately. */
let cached: Dashboard | null = null;

export function getCachedDashboard(): Dashboard | null {
  return cached;
}

export function setCachedDashboard(data: Dashboard): void {
  cached = data;
}

export function invalidateClientDashboard(): void {
  cached = null;
}
