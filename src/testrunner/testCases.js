// Written test cases: the test-management records behind Test Management →
// Test Cases.
//
// A case is what a tester writes (title, priority, steps with expected
// results). A recorded test is what the runner plays. They are separate
// records joined by `linkedTestId`: a case is Automated when it links to a
// recorded test that still exists, and Manual otherwise. Kept apart because
// most teams write far more cases than they automate, and "% automated" is
// only a real number if the two can differ.
//
// Pure functions only, like ./dashboardStats.js, so every rule here can be
// checked from Node without a browser.

/** Option lists, in the order the filters and editors show them. */
export const PRIORITIES = [
  { value: "critical", label: "Critical", color: "var(--tr-rec)" },
  { value: "high", label: "High", color: "var(--tr-warn)" },
  { value: "medium", label: "Medium", color: "var(--tr-info)" },
  { value: "low", label: "Low", color: "var(--tr-dim)" },
];
export const TYPES = [
  { value: "functional", label: "Functional", color: "var(--tr-info)" },
  { value: "e2e", label: "E2E", color: "var(--tr-nav)" },
  { value: "integration", label: "Integration", color: "var(--tr-move)" },
  { value: "regression", label: "Regression", color: "var(--tr-info)" },
  { value: "smoke", label: "Smoke", color: "var(--tr-pass)" },
  { value: "security", label: "Security", color: "var(--tr-rec)" },
  { value: "performance", label: "Performance", color: "var(--tr-pick)" },
  { value: "api", label: "API", color: "var(--tr-move)" },
  { value: "web", label: "Web", color: "var(--tr-info)" },
  { value: "mobile", label: "Mobile", color: "var(--tr-nav)" },
  { value: "accessibility", label: "Accessibility", color: "var(--tr-pass)" },
];
export const STATUSES = [
  { value: "draft", label: "Draft", color: "var(--tr-dim)" },
  { value: "ready", label: "Ready", color: "var(--tr-info)" },
  { value: "active", label: "Active", color: "var(--tr-pass)" },
  { value: "deprecated", label: "Deprecated", color: "var(--tr-muted)" },
];
export const REVIEWS = [
  { value: "none", label: "Not reviewed", color: "var(--tr-dim)" },
  { value: "in_review", label: "In Review", color: "var(--tr-info)" },
  { value: "approved", label: "Approved", color: "var(--tr-pass)" },
  { value: "changes", label: "Changes requested", color: "var(--tr-warn)" },
];
export const SOURCES = [
  { value: "manual", label: "Written" },
  { value: "ai", label: "AI generated" },
  { value: "import", label: "Imported" },
  { value: "recorded", label: "From recording" },
];
// Automated is a fixed green, not --tr-pass: that follows the theme colour, so
// under a blue theme Automated read as just another blue pill.
export const AUTOMATION = [
  { value: "automated", label: "Automated", color: "#16a34a" },
  { value: "manual", label: "Manual", color: "var(--tr-dim)" },
];

const valuesOf = (list) => new Set(list.map((o) => o.value));
const VALID = {
  priority: valuesOf(PRIORITIES),
  type: valuesOf(TYPES),
  status: valuesOf(STATUSES),
  review: valuesOf(REVIEWS),
  source: valuesOf(SOURCES),
};
const DEFAULTS = { priority: "medium", type: "functional", status: "draft", review: "none", source: "manual" };

/** The option for `value` in `list`, or the first option for an unknown one. */
export const optionOf = (list, value) => list.find((o) => o.value === value) || list[0];

/**
 * A case with every field present and every enum valid. Applied on the way in
 * from storage, sync and CSV, so a hand-edited or older record never breaks a
 * filter or leaves a row out of every bucket.
 *
 * @param {object} raw a stored, imported or half-filled case.
 * @returns {object}
 */
export function normalizeCase(raw) {
  const c = raw || {};
  const pick = (field) => (VALID[field].has(c[field]) ? c[field] : DEFAULTS[field]);
  return {
    id: String(c.id || ""),
    key: String(c.key || ""),
    title: String(c.title || "").trim(),
    description: String(c.description || ""),
    preconditions: String(c.preconditions || ""),
    // Where the case starts, as typed ("naukri.com/login" or "/checkout"). Run
    // opens the browser here, and Automate starts the written test here.
    url: String(c.url || "").trim(),
    priority: pick("priority"),
    type: pick("type"),
    status: pick("status"),
    review: pick("review"),
    source: pick("source"),
    tags: Array.isArray(c.tags) ? c.tags.map((t) => String(t).trim().toLowerCase()).filter(Boolean) : [],
    folderId: c.folderId ? String(c.folderId) : null,
    linkedTestId: c.linkedTestId ? String(c.linkedTestId) : null,
    // When the current link was made (0 for links older than this field, and
    // for cases generated from their test, whose whole history is their own).
    linkedAt: c.linkedTestId ? Number(c.linkedAt) || 0 : 0,
    // The email of the person the case is assigned to, or null. An email
    // rather than a user id because the organisation's people are listed by
    // email, and it still reads sensibly if that person later leaves.
    assignee: c.assignee ? String(c.assignee).trim().toLowerCase() : null,
    // "CODE-123" for a case imported from Qase, so a re-import updates it in place.
    qaseId: c.qaseId ? String(c.qaseId) : null,
    steps: Array.isArray(c.steps)
      ? c.steps
          .map((s) => ({ action: String((s && s.action) || ""), expected: String((s && s.expected) || ""), data: String((s && s.data) || "") }))
          .filter((s) => s.action || s.expected || s.data)
      : [],
    createdAt: Number(c.createdAt) || 0,
    updatedAt: Number(c.updatedAt) || 0,
    // When the steps last changed (0 until they first do). Kept apart from
    // updatedAt, which a priority or status edit also moves: only a change to
    // the steps makes the test generated from them out of date.
    stepsAt: Number(c.stepsAt) || 0,
    createdBy: c.createdBy ? String(c.createdBy) : null,
  };
}

const stepsKey = (c) => JSON.stringify(normalizeCase(c).steps);

/**
 * `next` with stepsAt set to `now` on every case whose steps differ from the
 * same case in `prev`. Applied where cases are saved, so every way of editing
 * steps (the dialog, Plan with AI, an import) is caught in one place.
 *
 * @param {object[]} prev the cases before the change.
 * @param {object[]} next the cases about to be saved.
 * @param {number} now
 * @returns {object[]}
 */
export function stampStepChanges(prev, next, now) {
  const before = new Map((prev || []).map((c) => [c.id, stepsKey(c)]));
  return next.map((c) => (before.has(c.id) && before.get(c.id) !== stepsKey(c) ? { ...c, stepsAt: now } : c));
}

/**
 * Whether the case's steps changed after its automated test was generated or
 * linked, so the test no longer does what the case says. Never true for a
 * case without steps edits since this was tracked (stepsAt 0).
 *
 * @param {object} c a normalised case.
 * @returns {boolean}
 */
export const automationStale = (c) => !!c.linkedTestId && c.stepsAt > c.linkedAt;

/**
 * The next free TC number. Numbers are never reused: a deleted TC-12 stays
 * gone, so a key quoted in an old bug report never points at a different case.
 *
 * @param {object[]} cases the existing cases.
 * @param {number} [offset=0] for numbering several new cases at once.
 * @returns {string} e.g. "TC-013".
 */
export function nextKey(cases, offset = 0) {
  const top = (cases || []).reduce((n, c) => {
    const m = /^TC-(\d+)$/.exec(c.key || "");
    return m ? Math.max(n, Number(m[1])) : n;
  }, 0);
  return `TC-${String(top + 1 + offset).padStart(3, "0")}`;
}

/** "automated" when the case links to a recorded test that still exists. */
/**
 * A case's executions: the runs of the test it is automated by, from the
 * moment it was linked. A recorded test's older runs were not runs of this
 * case, so linking a case to a test that failed last week must not mark the
 * case failed before it has ever run.
 *
 * @param {object} c a normalized case.
 * @param {Object<string, object[]>} runs run history per test id, newest first.
 * @returns {object[]} newest first.
 */
export function caseRuns(c, runs) {
  const history = (c.linkedTestId && runs && runs[c.linkedTestId]) || [];
  return c.linkedAt ? history.filter((r) => (r.startedAt || 0) >= c.linkedAt) : history;
}

/**
 * `next` with `linkedAt` stamped when its link differs from `prev`'s, and
 * cleared when it has none. Every place that changes a link goes through this.
 *
 * @param {object|null} prev the case before the change (null for a new case).
 * @param {object} next the case after it.
 * @param {number} now the time of the change.
 * @returns {object}
 */
export function stampLink(prev, next, now) {
  if (!next.linkedTestId) return { ...next, linkedAt: 0 };
  return prev && prev.linkedTestId === next.linkedTestId ? next : { ...next, linkedAt: now };
}

/**
 * A new hand-written case from the dialog's fields: the next TC number, the
 * creator, timestamps and link stamp. The one way a case is created by hand,
 * shared by the Test Cases page and the plan form, so both number alike.
 *
 * @param {object} fields what the case dialog collected.
 * @param {object[]} cases the existing cases, for the next TC number.
 * @param {string|null} createdBy the signed-in user's email.
 * @param {number} [now=Date.now()]
 * @returns {object} a normalized case.
 */
export function createCase(fields, cases, createdBy, now = Date.now()) {
  return normalizeCase(
    stampLink(null, { ...fields, id: `case-${now}`, key: nextKey(cases), source: "manual", createdAt: now, updatedAt: now, createdBy }, now),
  );
}

export const automationOf = (c, testIds) => (c.linkedTestId && testIds.has(c.linkedTestId) ? "automated" : "manual");

/** A case's automation as its AUTOMATION entry (label and colour), for a pill. */
export const automationOption = (c, testIds) => AUTOMATION.find((o) => o.value === automationOf(c, testIds));

/**
 * The header counts: total, % automated, and how many are Critical and High.
 *
 * @param {object[]} cases
 * @param {Set<string>} testIds ids of the recorded tests that exist.
 */
export function caseStats(cases, testIds) {
  const list = cases || [];
  const automated = list.filter((c) => automationOf(c, testIds) === "automated").length;
  return {
    total: list.length,
    automated,
    automatedPct: list.length ? Math.round((automated / list.length) * 100) : 0,
    critical: list.filter((c) => c.priority === "critical").length,
    high: list.filter((c) => c.priority === "high").length,
  };
}

/** The folder filter value for "no folder". */
export const UNCATEGORIZED = "__none__";

/**
 * The cases that pass every filter. An empty filter value means "any".
 *
 * @param {object[]} cases
 * @param {{query?: string, folder?: string, priority?: string, type?: string,
 *   status?: string, automation?: string, review?: string, tag?: string,
 *   source?: string, assignee?: string}} f `assignee` is an email, or
 *   UNCATEGORIZED for cases assigned to nobody.
 * @param {Set<string>} testIds ids of the recorded tests that exist.
 * @param {Set<string>} folderIds ids of the folders that exist; a case filed
 *   in a deleted folder counts as uncategorized.
 */
export function filterCases(cases, f, testIds, folderIds) {
  const q = String(f.query || "").trim().toLowerCase();
  const folderOf = (c) => (c.folderId && folderIds.has(c.folderId) ? c.folderId : UNCATEGORIZED);
  return (cases || []).filter(
    (c) =>
      (!f.folder || folderOf(c) === f.folder) &&
      (!f.priority || c.priority === f.priority) &&
      (!f.type || c.type === f.type) &&
      (!f.status || c.status === f.status) &&
      (!f.review || c.review === f.review) &&
      (!f.source || c.source === f.source) &&
      (!f.tag || c.tags.includes(f.tag)) &&
      (!f.assignee || (c.assignee || UNCATEGORIZED) === f.assignee) &&
      (!f.automation || automationOf(c, testIds) === f.automation) &&
      (!q || c.title.toLowerCase().includes(q) || c.key.toLowerCase().includes(q) || c.tags.some((t) => t.includes(q))),
  );
}

const titleKey = (title) => String(title || "").trim().toLowerCase().replace(/\s+/g, " ");

/**
 * Same-titled pairs of one manual case and one automated case: the same test
 * case listed twice, typically a case written by hand and another made for
 * its recording. Each automated case is offered to one manual case at most.
 *
 * @param {object[]} cases
 * @param {Set<string>} testIds ids of the recorded tests that exist.
 * @returns {{keep: object, drop: object}[]} keep is the manual case, drop the automated one.
 */
export function duplicatePairs(cases, testIds) {
  const automated = new Map();
  (cases || []).forEach((c) => {
    if (automationOf(c, testIds) !== "automated") return;
    const k = titleKey(c.title);
    if (k && !automated.has(k)) automated.set(k, []);
    if (k) automated.get(k).push(c);
  });
  const pairs = [];
  (cases || []).forEach((c) => {
    if (automationOf(c, testIds) !== "manual") return;
    const pool = automated.get(titleKey(c.title));
    if (pool && pool.length) pairs.push({ keep: c, drop: pool.shift() });
  });
  return pairs;
}

/**
 * Merges each pair into its manual case: it takes over the automated case's
 * test link, and with it the run history (linkedAt is carried over, so the
 * runs before the merge still count), and the automated case is removed.
 * The manual case wins every field it has, because it is the one being
 * written; it borrows only what it lacks (steps, folder, URL, tags).
 *
 * @param {object[]} cases
 * @param {{keep: object, drop: object}[]} pairs from duplicatePairs.
 * @param {number} now
 * @returns {object[]} the merged list.
 */
export function mergeDuplicates(cases, pairs, now) {
  const into = new Map(pairs.map((p) => [p.keep.id, p.drop]));
  const dropped = new Set(pairs.map((p) => p.drop.id));
  return (cases || [])
    .filter((c) => !dropped.has(c.id))
    .map((c) => {
      const d = into.get(c.id);
      if (!d) return c;
      return normalizeCase({
        ...c,
        linkedTestId: d.linkedTestId,
        linkedAt: d.linkedAt,
        steps: c.steps && c.steps.length ? c.steps : d.steps,
        folderId: c.folderId || d.folderId,
        url: c.url || d.url,
        tags: [...new Set([...(c.tags || []), ...(d.tags || [])])],
        updatedAt: now,
      });
    });
}

/**
 * One draft case per recorded test that no case links to yet, so a workspace
 * that has only recordings starts with its automated cases already listed.
 * A test whose name matches a manual case is linked to that case instead of
 * getting a second one (see linkByTitle).
 *
 * @param {object[]} tests recorded tests.
 * @param {object[]} cases the existing cases.
 * @param {(step: object) => string} describe one-line text for a recorded step.
 * @param {number} now the time to stamp.
 * @returns {object[]} the new cases (not merged).
 */
export function casesFromTests(tests, cases, describe, now) {
  const linked = new Set((cases || []).map((c) => c.linkedTestId).filter(Boolean));
  const manualTitles = new Set((cases || []).filter((c) => !c.linkedTestId).map((c) => titleKey(c.title)));
  return (tests || [])
    .filter((t) => !linked.has(t.id) && !manualTitles.has(titleKey(t.name)))
    .map((t, i) =>
      normalizeCase({
        id: `case-${now}-${i}`,
        key: nextKey(cases, i),
        title: t.name,
        source: "recorded",
        status: "active",
        folderId: t.suiteId || null,
        linkedTestId: t.id,
        tags: t.tags,
        steps: (t.steps || []).map((st) => ({ action: describe(st), expected: "", data: "" })),
        createdAt: now,
        updatedAt: now,
      }),
    );
}

/**
 * Links each unlinked case to the unlinked recorded test of the same name, so
 * adding cases from recordings completes the cases that exist rather than
 * listing the same test twice.
 *
 * @param {object[]} tests recorded tests.
 * @param {object[]} cases
 * @param {number} now
 * @returns {{cases: object[], linked: number}}
 */
export function linkByTitle(tests, cases, now) {
  const taken = new Set((cases || []).map((c) => c.linkedTestId).filter(Boolean));
  const free = new Map();
  (tests || []).forEach((t) => {
    const k = titleKey(t.name);
    if (k && !taken.has(t.id) && !free.has(k)) free.set(k, t);
  });
  let linked = 0;
  const next = (cases || []).map((c) => {
    const t = !c.linkedTestId && free.get(titleKey(c.title));
    if (!t) return c;
    free.delete(titleKey(c.title));
    linked++;
    return stampLink(c, { ...c, linkedTestId: t.id, updatedAt: now }, now);
  });
  return { cases: next, linked };
}

// ---- CSV -----------------------------------------------------------------
// The step columns are three numbered lists, line N of each pairing with line
// N of the others: the shape Qase's importer reads, so one export works for
// both a round trip and a Qase import.
export const CSV_COLUMNS = [
  "id",
  "title",
  "description",
  "preconditions",
  "priority",
  "type",
  "status",
  "review",
  "source",
  "tags",
  "folder",
  "steps_actions",
  "steps_results",
  "steps_data",
];

const cell = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
const numbered = (steps, field) => steps.map((s, i) => `${i + 1}. ${s[field] || ""}`).join("\n");

/**
 * Cases as CSV text.
 *
 * @param {object[]} cases
 * @param {(folderId: string|null) => string} folderName a folder's display name.
 */
export function casesToCsv(cases, folderName) {
  const rows = (cases || []).map((c) =>
    [
      c.key,
      c.title,
      c.description,
      c.preconditions,
      c.priority,
      c.type,
      c.status,
      c.review,
      c.source,
      c.tags.join(","),
      folderName(c.folderId),
      numbered(c.steps, "action"),
      numbered(c.steps, "expected"),
      numbered(c.steps, "data"),
    ]
      .map(cell)
      .join(","),
  );
  return [CSV_COLUMNS.join(","), ...rows].join("\r\n");
}

/**
 * Parses CSV text (RFC 4180: quoted fields, doubled quotes, newlines inside
 * quotes) into rows of strings.
 *
 * @param {string} text
 * @returns {string[][]}
 */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  const s = String(text || "").replace(/^﻿/, "");
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (quoted) {
      if (ch === '"' && s[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && s[i + 1] === "\n") i += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += ch;
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((v) => v.trim() !== ""));
}

/**
 * "1. Open login\n2. Submit" -> ["Open login", "Submit"]. A line without a
 * number continues the item before it, so a step whose text has a line break
 * stays one step instead of shifting every later step out of line with its
 * expected result.
 */
export const unnumber = (text) => {
  const items = [];
  String(text || "")
    .split(/\r?\n/)
    .forEach((line) => {
      const m = /^\s*\d+[.)]\s?(.*)$/.exec(line);
      if (m) items.push(m[1]);
      else if (items.length) items[items.length - 1] += `\n${line}`;
      else if (line.trim()) items.push(line);
    });
  return items;
};

/**
 * Cases from CSV text, matched to columns by header name, so a file with
 * columns in another order, or extra columns (a Qase export), still imports.
 * Rows without a title are skipped and counted.
 *
 * @param {string} text the CSV file's contents.
 * @param {object[]} existing the current cases, for numbering.
 * @param {(name: string) => string|null} folderIdOf a folder name to its id.
 * @param {number} now the time to stamp.
 * @returns {{cases: object[], skipped: number}}
 * @throws {Error} when the file has no title column.
 */
export function casesFromCsv(text, existing, folderIdOf, now) {
  const [header = [], ...body] = parseCsv(text);
  const col = Object.fromEntries(header.map((h, i) => [h.trim().toLowerCase(), i]));
  if (col.title === undefined) throw new Error('The file has no "title" column.');
  const get = (row, name) => (col[name] === undefined ? "" : row[col[name]] || "");
  let skipped = 0;
  const cases = [];
  body.forEach((row) => {
    const title = get(row, "title").trim();
    if (!title) {
      skipped += 1;
      return;
    }
    const actions = unnumber(get(row, "steps_actions"));
    const results = unnumber(get(row, "steps_results"));
    const data = unnumber(get(row, "steps_data"));
    const n = Math.max(actions.length, results.length, data.length);
    cases.push(
      normalizeCase({
        id: `case-${now}-${cases.length}`,
        key: nextKey(existing, cases.length),
        title,
        description: get(row, "description"),
        preconditions: get(row, "preconditions"),
        priority: get(row, "priority").trim().toLowerCase(),
        type: get(row, "type").trim().toLowerCase(),
        status: get(row, "status").trim().toLowerCase(),
        review: get(row, "review").trim().toLowerCase(),
        source: "import",
        tags: get(row, "tags").split(",").map((t) => t.trim()).filter(Boolean),
        folderId: folderIdOf(get(row, "folder").trim()),
        steps: Array.from({ length: n }, (_, i) => ({ action: actions[i] || "", expected: results[i] || "", data: data[i] || "" })),
        createdAt: now,
        updatedAt: now,
      }),
    );
  });
  return { cases, skipped };
}
