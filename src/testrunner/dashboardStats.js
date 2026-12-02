// The figures the Test Runner dashboard shows, derived from the recorded tests
// and their run history.
//
// Pure functions, kept out of the component for the same reason as
// ../dashboardStats.js (the Super Admin one): every number on the dashboard is a claim about the
// workspace, and a claim is worth being able to check without rendering
// anything. `now` is passed in rather than read, for the same reason.
//
// Nothing here is stored. Each figure is the run history counted, so the
// dashboard can never disagree with the Reports modal or the rail's colours.

/**
 * Where a test case stands in its life, independent of whether it passes.
 *
 * Ordered as the dashboard lists them. "active" is the default because every
 * test recorded before this field existed was, by being in the runner, in use.
 */
export const LIFECYCLE = [
  { value: "active", label: "Active", color: "var(--tr-pass)" },
  { value: "review", label: "In Review", color: "var(--tr-warn)" },
  { value: "draft", label: "Draft", color: "var(--tr-nav)" },
  { value: "deprecated", label: "Deprecated", color: "var(--tr-muted)" },
];

const LIFECYCLE_VALUES = new Set(LIFECYCLE.map((l) => l.value));

/**
 * A test's lifecycle status, falling back to "active" for a missing or unknown
 * value, so a hand-edited export never drops a test out of every bucket.
 *
 * @param {object} test a recorded test.
 * @returns {string} one of LIFECYCLE's values.
 */
export const lifecycleOf = (test) =>
  test && LIFECYCLE_VALUES.has(test.lifecycle) ? test.lifecycle : "active";

const latestOf = (runs, id) => ((runs && runs[id]) || [])[0] || null;

/**
 * The headline tiles: how many tests there are and what their last run said.
 *
 * "Passing" and "Failing" are by latest run only. A test that failed last
 * week and passes now is passing; that is the question the tile answers.
 *
 * @param {object[]} tests the recorded tests.
 * @param {Object<string, object[]>} runs run history per test id, newest first.
 * @returns {{total: number, passing: number, failing: number, never: number}}
 */
export function verdictStats(tests, runs) {
  const list = tests || [];
  let passing = 0;
  let failing = 0;
  list.forEach((t) => {
    const latest = latestOf(runs, t.id);
    if (!latest) return;
    if (latest.status === "failed") failing += 1;
    else passing += 1;
  });
  return { total: list.length, passing, failing, never: list.length - passing - failing };
}

/**
 * How many tests sit in each lifecycle status, in LIFECYCLE order. Every
 * status is present, so an empty one reads as a zero rather than vanishing.
 *
 * @param {object[]} tests the recorded tests.
 * @returns {{value: string, label: string, color: string, count: number}[]}
 */
export function lifecycleStats(tests) {
  const list = tests || [];
  return LIFECYCLE.map((l) => ({ ...l, count: list.filter((t) => lifecycleOf(t) === l.value).length }));
}

/**
 * Each suite's pass rate by its tests' latest runs, lowest first.
 *
 * Only tests that have run count towards the rate: a never-run test has no
 * verdict, and counting it as a failure would turn "not run yet" into "broken".
 * Suites where nothing has run are left out for the same reason.
 *
 * @param {object[]} tests the recorded tests.
 * @param {Object<string, object[]>} runs run history per test id.
 * @param {(suiteId: string) => string} suiteNameOf the suite's display name.
 * @returns {{suite: string, passed: number, ran: number, total: number, rate: number, lastRunAt: number}[]}
 */
export function suitePassRates(tests, runs, suiteNameOf) {
  const bySuite = new Map();
  (tests || []).forEach((t) => {
    const name = suiteNameOf(t.suiteId);
    const row = bySuite.get(name) || { suite: name, passed: 0, ran: 0, total: 0, lastRunAt: 0 };
    row.total += 1;
    const latest = latestOf(runs, t.id);
    if (latest) {
      row.ran += 1;
      if (latest.status !== "failed") row.passed += 1;
      row.lastRunAt = Math.max(row.lastRunAt, latest.startedAt || 0);
    }
    bySuite.set(name, row);
  });
  return [...bySuite.values()]
    .filter((r) => r.ran > 0)
    .map((r) => ({ ...r, rate: r.passed / r.ran }))
    .sort((a, b) => a.rate - b.rate || a.suite.localeCompare(b.suite));
}

/**
 * The most recent executions: one row per batch run, one per lone test run.
 *
 * A batch is the reports stamped with the same `batch.id` (a suite, project
 * or Run-all pass). `skipped` is the tests the batch set out to run that left
 * no report, which is a pass that was stopped part-way. Runs recorded before
 * batches existed, and single test runs, have no stamp and appear on their own.
 *
 * @param {Object<string, object[]>} runs run history per test id.
 * @param {object[]} tests the recorded tests, for naming lone runs.
 * @param {string|null} activeBatchId the batch still in progress, if any.
 * @param {number} [limit=5] how many rows to return.
 * @returns {{id: string, label: string, source: string, startedAt: number,
 *   durationMs: number, passed: number, failed: number, skipped: number,
 *   total: number, status: "running"|"failed"|"stopped"|"passed"}[]} newest first.
 */
export function recentExecutions(runs, tests, activeBatchId, limit = 5) {
  const nameOf = new Map((tests || []).map((t) => [t.id, t.name]));
  const rows = new Map();
  Object.entries(runs || {}).forEach(([testId, history]) =>
    (history || []).forEach((r) => {
      if (!r) return;
      const b = r.batch;
      const key = b && b.id ? b.id : r.id || `${testId}-${r.startedAt}`;
      const row =
        rows.get(key) ||
        {
          id: key,
          label: b ? b.label : nameOf.get(testId) || "Deleted test",
          source: b ? b.source : "Single test",
          size: b ? b.size : 1,
          startedAt: Infinity,
          durationMs: 0,
          passed: 0,
          failed: 0,
        };
      row.startedAt = Math.min(row.startedAt, r.startedAt || 0);
      row.durationMs += r.durationMs || 0;
      if (r.status === "failed") row.failed += 1;
      else row.passed += 1;
      rows.set(key, row);
    }),
  );
  return [...rows.values()]
    .sort((a, b) => b.startedAt - a.startedAt)
    .slice(0, limit)
    .map(({ size, ...row }) => {
      const ran = row.passed + row.failed;
      const running = row.id === activeBatchId;
      // While running, the rest are still to come rather than skipped.
      const skipped = running ? 0 : Math.max(0, size - ran);
      return {
        ...row,
        skipped,
        total: Math.max(size, ran),
        status: running ? "running" : row.failed ? "failed" : skipped ? "stopped" : "passed",
      };
    });
}
