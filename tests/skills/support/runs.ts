import type { BrowserContext } from '@playwright/test';

/** A saved run, in the shape the Test Runner keeps in localStorage. */
export interface SavedRun {
  id: string;
  testName: string;
  startedAt: number;
  durationMs: number;
  status: 'passed' | 'failed';
  healed: number;
  /** The backend browser it played in; "" for one played in this browser. */
  browser: string;
  /** The engine that drove it; absent for in-page runs and runs saved before engines were recorded. */
  engine?: { id: string; version: string | null };
}

/** Builds a run that ended `minutesAgo` minutes ago, so seeded runs sort predictably. */
export function savedRun(name: string, minutesAgo: number, where: Pick<SavedRun, 'browser' | 'engine'>): SavedRun {
  const startedAt = Date.now() - minutesAgo * 60_000;
  return { id: `${name}-${startedAt}`, testName: name, startedAt, durationMs: 1200, status: 'passed', healed: 0, ...where };
}

/**
 * Seeds run history before the app loads. Run history is kept in this
 * browser only (it is not one of the collections dbSync sends to the
 * database), so seeding it cannot reach production.
 *
 * @param runs run history per test id, newest first.
 */
export async function seedRuns(context: BrowserContext, runs: Record<string, SavedRun[]>): Promise<void> {
  await context.addInitScript((r) => localStorage.setItem('testrunner.lastRuns', JSON.stringify(r)), runs);
}
