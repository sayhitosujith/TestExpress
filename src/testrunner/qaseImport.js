// Import from Qase: how a Qase project's suites and cases become the runner's
// folders and test cases.
//
// Pure functions, like ./testCases.js, so the merge rules can be checked from
// Node. Two rules carry the design:
//   * Qase is the source of truth for what it owns. A re-import updates the
//     cases and folders it created earlier (matched by Qase id) instead of
//     adding copies, and leaves app-only data (links to recorded tests, review,
//     status, type, the TC key) alone.
//   * Folders are the runner's Project › Suite tree, which is two levels deep.
//     A Qase project becomes a runner project, and each Qase suite a suite in
//     it; nested Qase suites are flattened to their path ("Auth / Login").
import { nextKey, normalizeCase, parseCsv, unnumber } from "./testCases";

/** Qase severity that makes a case Critical here, whatever its priority says. */
const CRITICAL_SEVERITY = new Set(["blocker", "critical"]);

/** "Parent / Child" for a suite, from Qase's parentId links. */
function suitePath(suite, byId) {
  const names = [];
  const seen = new Set();
  for (let s = suite; s && !seen.has(s.id); s = byId.get(s.parentId)) {
    seen.add(s.id); // a parent cycle in bad data must not loop forever
    names.unshift(s.title);
  }
  return names.join(" / ");
}

/**
 * Creates or updates the runner project and suites for a Qase project.
 *
 * @param {object[]} projects the runner's projects.
 * @param {{code: string, title: string}} qaseProject
 * @param {{id: number, title: string, parentId: number|null}[]} suites the Qase suites.
 * @param {number} now the time, for new ids.
 * @param {Set<number>} [only] create folders just for these suite ids (the ones
 *   holding cases); every suite is still used to build the paths. A parent-only
 *   suite would otherwise show as an empty folder, and its name is already in
 *   its children's paths.
 * @returns {{projects: object[], folderOf: Map<number, string>}} the new project
 *   list, and the runner suite id for each Qase suite id.
 */
export function upsertQaseFolders(projects, qaseProject, suites, now, only) {
  const existing = (projects || []).find((p) => p.qaseCode === qaseProject.code);
  const project = existing
    ? { ...existing, suites: [...existing.suites] }
    : { id: `proj-qase-${now}`, name: qaseProject.title || qaseProject.code, qaseCode: qaseProject.code, suites: [] };

  const byId = new Map((suites || []).map((s) => [s.id, s]));
  const folderOf = new Map();
  (suites || []).forEach((s) => {
    if (only && !only.has(s.id)) return;
    const name = suitePath(s, byId);
    const i = project.suites.findIndex((x) => x.qaseSuiteId === s.id);
    if (i >= 0) {
      // A suite renamed in Qase is renamed here; its id, and so its cases and tests, stay put.
      project.suites[i] = { ...project.suites[i], name };
      folderOf.set(s.id, project.suites[i].id);
    } else {
      const suite = { id: `suite-qase-${qaseProject.code}-${s.id}-${now}`, name, qaseSuiteId: s.id };
      project.suites.push(suite);
      folderOf.set(s.id, suite.id);
    }
  });

  const next = existing ? projects.map((p) => (p.id === existing.id ? project : p)) : [...(projects || []), project];
  return { projects: next, folderOf };
}

/** The fields Qase owns on an imported case. */
function fromQase(q, code, folderOf) {
  const priority = CRITICAL_SEVERITY.has(q.severity) ? "critical" : q.priority || "medium";
  // The app has no postconditions field; kept rather than dropped.
  const description = [q.description, q.postconditions && `Postconditions:\n${q.postconditions}`].filter(Boolean).join("\n\n");
  return {
    qaseId: `${code}-${q.id}`,
    title: q.title,
    description,
    preconditions: q.preconditions || "",
    priority,
    tags: q.tags || [],
    folderId: (q.suiteId != null && folderOf.get(q.suiteId)) || null,
    steps: (q.steps || []).map((s) => ({ action: s.action || "", expected: s.expected || "", data: s.data || "" })),
  };
}

/** Whether a parsed CSV header is a Qase project export rather than this app's own CSV. */
export const isQaseCsvHeader = (header) => {
  const cols = new Set((header || []).map((h) => String(h).trim().toLowerCase()));
  return cols.has("suite_id") && (cols.has("v2.id") || cols.has("steps_result"));
};

/** Qase writes each numbered step as `1. "text"`; the quotes are not part of the step. */
const steps = (text) => unnumber(text).map((s) => s.trim().replace(/^"([\s\S]*)"$/, "$1"));

/**
 * Reads a Qase project CSV export into the shape /api/qase/import returns, so
 * a file and a live import go through one merge.
 *
 * Rows without a title are suite definitions (suites that hold no cases of
 * their own), not cases: they are read for the suite tree, never counted as
 * skipped.
 *
 * @param {string} text the CSV text.
 * @param {string} fileName Qase names exports "CODE-YYYY-MM-DD.csv"; the code
 *   ties the folders and cases to that Qase project.
 * @returns {{project: {code: string, title: string}, suites: object[], cases: object[], total: number, truncated: boolean}}
 */
export function parseQaseCsv(text, fileName) {
  const [header = [], ...body] = parseCsv(text);
  const col = Object.fromEntries(header.map((h, i) => [String(h).trim().toLowerCase(), i]));
  const get = (row, name) => (col[name] === undefined ? "" : String(row[col[name]] || "").trim());
  const num = (v) => (v === "" ? null : Number(v));

  const suites = new Map();
  const cases = [];
  body.forEach((row) => {
    const suiteId = num(get(row, "suite_id"));
    if (suiteId != null && !suites.has(suiteId)) {
      suites.set(suiteId, { id: suiteId, title: get(row, "suite") || `Suite ${suiteId}`, parentId: num(get(row, "suite_parent_id")) });
    }
    const title = get(row, "title");
    if (!title) return;
    const actions = steps(get(row, "steps_actions"));
    const results = steps(get(row, "steps_result") || get(row, "steps_results"));
    const data = steps(get(row, "steps_data"));
    cases.push({
      id: get(row, "v2.id") || get(row, "id"),
      title,
      description: get(row, "description"),
      preconditions: get(row, "preconditions"),
      postconditions: get(row, "postconditions"),
      severity: get(row, "severity").toLowerCase() || null,
      priority: get(row, "priority").toLowerCase() || null,
      tags: get(row, "tags").split(",").map((t) => t.trim()).filter(Boolean),
      suiteId,
      steps: Array.from({ length: Math.max(actions.length, results.length, data.length) }, (_, i) => ({
        action: actions[i] || "",
        expected: results[i] || "",
        data: data[i] || "",
      })),
    });
  });

  const m = /^([A-Za-z0-9]+)-\d{4}-\d{2}-\d{2}/.exec(String(fileName || ""));
  const code = m ? m[1].toUpperCase() : String(fileName || "Qase import").replace(/\.csv$/i, "");
  return { project: { code, title: code }, suites: [...suites.values()], cases, total: cases.length, truncated: false };
}

/**
 * Merges imported Qase cases into the runner's cases.
 *
 * @param {object[]} cases the existing cases.
 * @param {object[]} qaseCases cases from /api/qase/import.
 * @param {string} code the Qase project code.
 * @param {Map<number, string>} folderOf from upsertQaseFolders.
 * @param {{now: number, userEmail: string|null}} ctx
 * @returns {{cases: object[], added: number, updated: number, skipped: number}}
 */
export function mergeQaseCases(cases, qaseCases, code, folderOf, { now, userEmail }) {
  const list = [...(cases || [])];
  const indexOf = new Map(list.map((c, i) => [c.qaseId, i]).filter(([k]) => k));
  // Cases brought in from a Qase CSV before imports recorded the Qase id: an
  // imported case with no qaseId and the same title is adopted (once) instead
  // of duplicated, so re-importing the file repairs it in place.
  const legacy = new Map();
  list.forEach((c, i) => {
    if (c.source !== "import" || c.qaseId) return;
    const k = c.title.trim().toLowerCase();
    legacy.set(k, [...(legacy.get(k) || []), i]);
  });
  const added = [];
  let updated = 0;
  let skipped = 0;

  (qaseCases || []).forEach((q) => {
    if (!q || !String(q.title || "").trim()) {
      skipped += 1;
      return;
    }
    const fields = fromQase(q, code, folderOf);
    const at = indexOf.has(fields.qaseId) ? indexOf.get(fields.qaseId) : (legacy.get(fields.title.trim().toLowerCase()) || []).shift();
    if (at != null) {
      list[at] = normalizeCase({ ...list[at], ...fields, updatedAt: now });
      updated += 1;
    } else {
      added.push(
        normalizeCase({
          ...fields,
          id: `case-${now}-${added.length}`,
          key: nextKey(list, added.length),
          source: "import",
          status: "active",
          createdAt: now,
          updatedAt: now,
          createdBy: userEmail,
        }),
      );
    }
  });

  return { cases: [...added, ...list], added: added.length, updated, skipped };
}
