// The report templates behind Project → Reports.
//
// Each template is a Strategy with one shape (id, name, description, and
// build(ctx) returning columns and rows), so the page renders, filters and
// exports every report the same way and adding a report is adding an entry.
//
// Every number comes from ./dashboardStats, the module the Dashboard, Coverage
// and Defects views already read, so a report can never disagree with the
// screen it summarises.
import { coverage, defectsOf, lifecycleStats, recentExecutions, suitePassRates, verdictStats } from "./dashboardStats";
import { ago, fmtDuration, pct } from "./viewKit";
import { executionEngines } from "./engines";

const rate = (r) => (r == null ? "—" : `${Math.round(r * 100)}%`);
const when = (ts) => (ts ? new Date(ts).toLocaleString() : "—");

const groupColumns = (first) => [
  { key: "name", label: first },
  { key: "total", label: "Tests" },
  { key: "ran", label: "Ran" },
  { key: "passed", label: "Passed" },
  { key: "failed", label: "Failed" },
  { key: "never", label: "Never run" },
  { key: "rate", label: "Pass rate" },
];
const groupRow = (g) => ({ ...g, rate: rate(g.rate) });

/** Every template, in the order the Templates tab lists them. */
export const REPORT_TEMPLATES = [
  {
    id: "summary",
    name: "Execution summary",
    description: "How many tests there are, what their latest run said, and where they are in their lifecycle.",
    build({ tests, runs }) {
      const v = verdictStats(tests, runs);
      return {
        columns: [
          { key: "metric", label: "Metric" },
          { key: "value", label: "Value" },
          { key: "share", label: "Share" },
        ],
        rows: [
          { metric: "Tests", value: v.total, share: "100%" },
          { metric: "Passing", value: v.passing, share: `${pct(v.passing, v.total)}%` },
          { metric: "Failing", value: v.failing, share: `${pct(v.failing, v.total)}%` },
          { metric: "Never run", value: v.never, share: `${pct(v.never, v.total)}%` },
          ...lifecycleStats(tests).map((l) => ({ metric: `Status: ${l.label}`, value: l.count, share: `${pct(l.count, v.total)}%` })),
        ],
      };
    },
  },
  {
    id: "failing",
    name: "Failing tests",
    description: "Every test failing on its latest run, with the step it stops on, longest-failing first.",
    build({ tests, runs, suiteNameOf }) {
      return {
        columns: [
          { key: "test", label: "Test" },
          { key: "suite", label: "Suite" },
          { key: "streak", label: "Failed runs in a row" },
          { key: "since", label: "Failing since" },
          { key: "step", label: "Failing step" },
          { key: "error", label: "Error" },
        ],
        rows: defectsOf(tests, runs, suiteNameOf).map((d) => ({
          test: d.test.name,
          suite: d.suite,
          streak: d.streak,
          since: when(d.since),
          step: d.step ? [d.step.verb, d.step.label].filter(Boolean).join(" ") : "—",
          error: (d.step && d.step.error) || "—",
        })),
      };
    },
  },
  {
    id: "suites",
    name: "Suite pass rates",
    description: "Each suite's pass rate by its tests' latest runs, lowest first.",
    build({ tests, runs, suiteNameOf }) {
      return {
        columns: [
          { key: "suite", label: "Suite" },
          { key: "passed", label: "Passed" },
          { key: "ran", label: "Ran" },
          { key: "total", label: "Tests" },
          { key: "rate", label: "Pass rate" },
          { key: "last", label: "Last run" },
        ],
        rows: suitePassRates(tests, runs, suiteNameOf).map((s) => ({ ...s, rate: rate(s.rate), last: ago(s.lastRunAt) })),
      };
    },
  },
  {
    id: "coverage-suite",
    name: "Coverage by suite",
    description: "How much of each suite has run and passes, least covered first.",
    build({ tests, runs, suiteNameOf, tagsOf }) {
      return { columns: groupColumns("Suite"), rows: coverage(tests, runs, suiteNameOf, tagsOf).bySuite.map(groupRow) };
    },
  },
  {
    id: "coverage-tag",
    name: "Coverage by tag",
    description: "How much of each tag has run and passes, least covered first.",
    build({ tests, runs, suiteNameOf, tagsOf }) {
      return { columns: groupColumns("Tag"), rows: coverage(tests, runs, suiteNameOf, tagsOf).byTag.map(groupRow) };
    },
  },
  {
    id: "never-run",
    name: "Never run",
    description: "Tests that have no run yet: recorded, but nobody knows whether they pass.",
    build({ tests, runs, suiteNameOf, tagsOf }) {
      return {
        columns: [
          { key: "test", label: "Test" },
          { key: "suite", label: "Suite" },
          { key: "tags", label: "Tags" },
        ],
        rows: tests
          .filter((t) => !((runs && runs[t.id]) || []).length)
          .map((t) => ({ test: t.name, suite: suiteNameOf(t.suiteId), tags: tagsOf(t).join(", ") || "—" })),
      };
    },
  },
  {
    id: "executions",
    name: "Recent executions",
    description: "The latest 50 executions: each batch run and each single test run, newest first.",
    build({ tests, runs }) {
      return {
        columns: [
          { key: "label", label: "Execution" },
          { key: "source", label: "Source" },
          { key: "started", label: "Started" },
          { key: "duration", label: "Duration" },
          { key: "engine", label: "Engine" },
          { key: "passed", label: "Passed" },
          { key: "failed", label: "Failed" },
          { key: "status", label: "Status" },
        ],
        rows: recentExecutions(runs, tests, null, 50).map((e) => ({
          ...e,
          engine: executionEngines(e),
          started: when(e.startedAt),
          duration: fmtDuration(e.durationMs),
        })),
      };
    },
  },
];

/** A template by id, or undefined. */
export const templateById = (id) => REPORT_TEMPLATES.find((t) => t.id === id);

/**
 * A report's columns and rows, over one suite or every test.
 *
 * Narrowing happens here, before the template sees anything, so every template
 * filters the same way and none has to know about suites.
 *
 * @param {{templateId: string, suiteId?: string}} report
 * @param {{tests: object[], runs: object, suiteNameOf: Function, tagsOf: Function}} ctx
 * @returns {{columns: {key: string, label: string}[], rows: object[]}|null} null for an unknown template.
 */
export function buildReport(report, ctx) {
  const template = templateById(report.templateId);
  if (!template) return null;
  if (!report.suiteId) return template.build(ctx);
  const tests = ctx.tests.filter((t) => t.suiteId === report.suiteId);
  const ids = new Set(tests.map((t) => t.id));
  const runs = Object.fromEntries(Object.entries(ctx.runs || {}).filter(([id]) => ids.has(id)));
  return template.build({ ...ctx, tests, runs });
}

/**
 * A built report as CSV, quoted per RFC 4180 so a comma or newline inside an
 * error message cannot shift the columns.
 *
 * @param {{columns: {key: string, label: string}[], rows: object[]}} built
 * @returns {string}
 */
export function toCsv(built) {
  const cell = (v) => {
    const s = v == null ? "" : String(v);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [built.columns.map((c) => cell(c.label)).join(",")];
  built.rows.forEach((r) => lines.push(built.columns.map((c) => cell(r[c.key])).join(",")));
  return lines.join("\r\n") + "\r\n";
}
