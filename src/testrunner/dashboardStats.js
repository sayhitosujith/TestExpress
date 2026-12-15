import { automationOf } from "./testCases";
import { currentResults } from "./planModel";
import { runEngineLabel } from "./engines";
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
 * Tests counted by group (a suite, a tag), by each test's latest run.
 *
 * The one counting rule behind both the dashboard's suite pass rates and the
 * Coverage view, so the two can never disagree. A test may sit in several
 * groups (several tags); `groupsOf` returning none leaves it out.
 *
 * @param {object[]} tests the recorded tests.
 * @param {Object<string, object[]>} runs run history per test id.
 * @param {(test: object) => string[]} groupsOf the groups a test counts towards.
 * @returns {{name: string, total: number, ran: number, passed: number,
 *   failed: number, never: number, rate: number|null, lastRunAt: number}[]}
 *   in first-seen order; rate is null where nothing has run.
 */
export function countByGroup(tests, runs, groupsOf) {
  const rows = new Map();
  (tests || []).forEach((t) => {
    const latest = latestOf(runs, t.id);
    groupsOf(t).forEach((name) => {
      const row = rows.get(name) || { name, total: 0, ran: 0, passed: 0, failed: 0, lastRunAt: 0 };
      row.total += 1;
      if (latest) {
        row.ran += 1;
        if (latest.status === "failed") row.failed += 1;
        else row.passed += 1;
        row.lastRunAt = Math.max(row.lastRunAt, latest.startedAt || 0);
      }
      rows.set(name, row);
    });
  });
  return [...rows.values()].map((r) => ({ ...r, never: r.total - r.ran, rate: r.ran ? r.passed / r.ran : null }));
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
  return countByGroup(tests, runs, (t) => [suiteNameOf(t.suiteId)])
    .filter((r) => r.ran > 0)
    .map((r) => ({ ...r, suite: r.name }))
    .sort((a, b) => a.rate - b.rate || a.suite.localeCompare(b.suite));
}

/** The group untagged tests are counted under in the by-tag coverage. */
export const NO_TAG = "(no tag)";

/**
 * Coverage by suite and by tag, each sorted with the least-covered first.
 *
 * "Least covered" is most never-run tests, then lowest pass rate: a group
 * nobody has run is a bigger gap than one that runs and sometimes fails.
 *
 * @returns {{bySuite: object[], byTag: object[], total: number, ran: number}}
 */
export function coverage(tests, runs, suiteNameOf, tagsOf) {
  const order = (a, b) =>
    b.never - a.never || (a.rate ?? 2) - (b.rate ?? 2) || a.name.localeCompare(b.name);
  const list = tests || [];
  return {
    bySuite: countByGroup(list, runs, (t) => [suiteNameOf(t.suiteId)]).sort(order),
    byTag: countByGroup(list, runs, (t) => (tagsOf(t).length ? tagsOf(t) : [NO_TAG])).sort(order),
    total: list.length,
    ran: list.filter((t) => latestOf(runs, t.id)).length,
  };
}

/**
 * The step a failed run stopped on, from either report shape (one pass, or a
 * table of iterations), or null when the report has no failed step.
 *
 * @param {object} report a run report.
 * @returns {{index: number, verb: string, label: string, error: string|null,
 *   iteration: string|null, steps: object[]}|null}
 */
export function failingStepOf(report) {
  if (!report) return null;
  const passes = report.iterations || [{ label: null, steps: report.steps || [] }];
  for (const pass of passes) {
    const steps = pass.steps || [];
    const index = steps.findIndex((st) => st.status === "failed");
    if (index >= 0) {
      const st = steps[index];
      return { index, verb: st.verb, label: st.label, error: st.error || null, iteration: pass.label || null, steps };
    }
  }
  return null;
}

/**
 * Every test whose latest run failed, as a defect: where it fails, why, and
 * for how many runs in a row. Longest-failing first, since those are the
 * ones nobody has picked up.
 *
 * @returns {{test: object, suite: string, latest: object, step: object|null,
 *   streak: number, since: number}[]}
 */
export function defectsOf(tests, runs, suiteNameOf) {
  return (tests || [])
    .map((test) => {
      const history = (runs && runs[test.id]) || [];
      if (!history[0] || history[0].status !== "failed") return null;
      let streak = 0;
      while (streak < history.length && history[streak].status === "failed") streak += 1;
      return {
        test,
        suite: suiteNameOf(test.suiteId),
        latest: history[0],
        step: failingStepOf(history[0]),
        streak,
        since: history[streak - 1].startedAt || 0,
      };
    })
    .filter(Boolean)
    .sort((a, b) => b.streak - a.streak || a.since - b.since);
}

/**
 * The tests a saved plan runs: the ones it names, every test carrying one of
 * its tags, and the recorded test each of its picked test cases is automated
 * by, in the order the tests are listed. A named test that has since been
 * deleted simply drops out.
 *
 * @param {{testIds?: string[], tags?: string[], caseIds?: string[]}} plan
 * @param {object[]} tests the recorded tests.
 * @param {(test: object) => string[]} tagsOf a test's tags.
 * @param {object[]} [cases] the written test cases, to resolve `caseIds`.
 * @returns {object[]}
 */
export function planTests(plan, tests, tagsOf, cases = []) {
  const ids = new Set((plan && plan.testIds) || []);
  const picked = new Set((plan && plan.caseIds) || []);
  cases.forEach((c) => picked.has(c.id) && c.linkedTestId && ids.add(c.linkedTestId));
  const tags = new Set((plan && plan.tags) || []);
  return (tests || []).filter((t) => ids.has(t.id) || tagsOf(t).some((tag) => tags.has(tag)));
}

/**
 * A plan's picked test cases that nothing automates: no linked recorded test,
 * or one that has since been deleted. Running the plan cannot play these, so
 * they are counted for the person running it rather than silently skipped.
 *
 * @param {{caseIds?: string[]}} plan
 * @param {object[]} cases the written test cases.
 * @param {object[]} tests the recorded tests.
 * @returns {object[]}
 */
export function planManualCases(plan, cases, tests) {
  const picked = new Set((plan && plan.caseIds) || []);
  const recorded = new Set((tests || []).map((t) => t.id));
  return (cases || []).filter((c) => picked.has(c.id) && automationOf(c, recorded) === "manual");
}

/**
 * How far a plan has got: its automated tests by their latest run, and its
 * manual cases by the verdict recorded for them in the plan's newest cycle
 * (Execute manually). A manual case with no verdict is untested. Every item counts
 * once, so executed can never exceed the total.
 *
 * @param {object} plan manual verdicts are read from its newest cycle (see planModel.js).
 * @param {object[]} tests the recorded tests.
 * @param {object[]} cases the written test cases.
 * @param {Object<string, object[]>} runs run history per test id.
 * @param {(test: object) => string[]} tagsOf a test's tags.
 * @returns {{total: number, executed: number, passed: number, failed: number, blocked: number,
 *   automated: object[], manual: object[]}}
 */
export function planProgress(plan, tests, cases, runs, tagsOf) {
  const automated = planTests(plan, tests, tagsOf, cases);
  const manual = planManualCases(plan, cases, tests);
  const results = plan ? currentResults(plan) : {};
  let passed = 0;
  let failed = 0;
  let blocked = 0;
  automated.forEach((t) => {
    const latest = latestOf(runs, t.id);
    if (!latest) return;
    if (latest.status === "failed") failed += 1;
    else passed += 1;
  });
  manual.forEach((c) => {
    const status = results[c.id] && results[c.id].status;
    if (status === "passed") passed += 1;
    else if (status === "failed") failed += 1;
    else if (status === "blocked") blocked += 1;
  });
  return { total: automated.length + manual.length, executed: passed + failed + blocked, passed, failed, blocked, automated, manual };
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
 *   total: number, status: "running"|"failed"|"stopped"|"passed",
 *   testIds: string[], browsers: string[], engines: string[], healed: number}[]}
 *   newest first. `testIds` are the tests that reported; `browsers` the
 *   browsers they ran in ("" for in-page); `engines` the Skills engines and
 *   versions that drove them, e.g. "Playwright 1.66.0" (none for in-page runs,
 *   or runs saved before engines were recorded); `healed` the locators
 *   repaired along the way.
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
          testIds: [],
          browsers: [],
          engines: [],
          healed: 0,
        };
      row.startedAt = Math.min(row.startedAt, r.startedAt || 0);
      row.durationMs += r.durationMs || 0;
      if (r.status === "failed") row.failed += 1;
      else row.passed += 1;
      row.testIds.push(testId);
      const engine = r.browser || "";
      if (!row.browsers.includes(engine)) row.browsers.push(engine);
      const driver = runEngineLabel(r);
      if (driver && !row.engines.includes(driver)) row.engines.push(driver);
      row.healed += r.healed || 0;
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

/**
 * Each test's latest execution only: rows from recentExecutions, newest
 * first, keeping a row only while it holds a test not already shown. A failed
 * run followed by its re-run (an auto-heal, say) is then one row, the re-run,
 * and a batch row stays as long as it is the latest for any of its tests.
 *
 * @param {object[]} executions recentExecutions' rows, newest first.
 * @returns {object[]}
 */
export function latestPerTest(executions) {
  const seen = new Set();
  return (executions || []).filter((row) => {
    const fresh = row.testIds.filter((id) => !seen.has(id));
    row.testIds.forEach((id) => seen.add(id));
    return fresh.length > 0;
  });
}
