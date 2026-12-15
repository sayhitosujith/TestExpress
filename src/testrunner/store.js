// The localStorage home of recorded tests and the Project › Suite hierarchy.
//
// This lives outside TestRunner.jsx for the same reason ./spec.js does: two
// callers need it. TestRunner.jsx owns the tests interactively, and QaseImport
// files freshly generated cases into the same store. Two copies of these keys
// would mean a generated case could be written under a key the recorder does
// not read, and the bug would look like "the case vanished".

// ============= recorded tests: real DOM record & playback ==============
// A recorded test is a serializable list of DOM interactions captured from the
// live app running in a same-origin iframe. Playback replays them into that
// iframe (record → save → play back), so it drives the real pages.
import { normKey, rowValues } from "./testdata";

export const RECORDED_KEY = "testrunner.recordedTests";

// ---- writing under a full quota ------------------------------------------
// Every save shares one ~5MB origin quota, and the biggest tenant by far is
// run history: up to twenty reports per test, each with every step. Reports
// are derived data, so when a save hits the quota, the oldest reports are
// given up to make room rather than the test, case or folder being lost.

// Playback reports per test id, newest first. Written by TestRunner.jsx; here
// so the quota recovery below can trim it.
export const RUNS_KEY = "testrunner.lastRuns";

/** How many reports per test survive each successive trim. */
const TRIM_DEPTHS = [10, 5, 1];

const isQuota = (err) => /quota|exceeded/i.test(`${err && err.name} ${err && err.message}`);

/**
 * Cuts the stored run history to `depth` reports per test.
 *
 * @returns {boolean} whether anything was removed (false means trimming to
 *   this depth frees nothing, so the caller should try the next one).
 */
function trimRunHistory(depth) {
  try {
    const map = JSON.parse(localStorage.getItem(RUNS_KEY)) || {};
    let cut = false;
    const next = {};
    Object.entries(map).forEach(([id, list]) => {
      const runs = Array.isArray(list) ? list : [list];
      if (runs.length > depth) cut = true;
      next[id] = runs.slice(0, depth);
    });
    if (!cut) return false;
    // Removed first, then rewritten smaller: rewriting in place needs room for
    // both copies at once, which is exactly what a full quota does not have.
    localStorage.removeItem(RUNS_KEY);
    localStorage.setItem(RUNS_KEY, JSON.stringify(next));
    return true;
  } catch {
    return false;
  }
}

/** The largest stored entries, for an error that says where the space went. */
export function largestEntries(count = 3) {
  const out = [];
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      // UTF-16: two bytes a character, which is how the quota is counted.
      out.push({ key, bytes: ((localStorage.getItem(key) || "").length + key.length) * 2 });
    }
  } catch {
    return [];
  }
  return out.sort((a, b) => b.bytes - a.bytes).slice(0, count);
}

const mb = (bytes) => `${(bytes / 1048576).toFixed(1)} MB`;

/**
 * Stores `value` as JSON under `key`, freeing old run history if the quota is
 * full. Returns null on success or a sentence for the user on failure.
 *
 * @param {string} key the localStorage key.
 * @param {*} value anything JSON can encode.
 * @param {string} what what failed to save, for the message ("the test cases").
 * @returns {string|null}
 */
// Fired on window after a stored collection changes in this tab (the
// browser's own "storage" event only reaches other tabs), so a count shown
// elsewhere, like a sidebar badge, can follow it. detail.key is the key.
export const STORED_EVENT = "testrunner:stored";

/** Announces that `key` was just written in this tab. */
export function announceStored(key) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(STORED_EVENT, { detail: { key } }));
}

export function writeJson(key, value, what) {
  const json = JSON.stringify(value);
  const attempt = () => {
    try {
      localStorage.setItem(key, json);
      return null;
    } catch (err) {
      return err;
    }
  };
  let err = attempt();
  if (!err) {
    announceStored(key);
    return null;
  }
  // The run history itself is never trimmed to make room for itself: its own
  // writer (persistRuns) decides how much history to keep.
  for (let i = 0; err && isQuota(err) && key !== RUNS_KEY && i < TRIM_DEPTHS.length; i += 1) {
    if (trimRunHistory(TRIM_DEPTHS[i])) err = attempt();
  }
  if (!err) {
    announceStored(key);
    return null;
  }
  if (!isQuota(err)) return `Could not write to browser storage — ${what} were NOT saved (${err.message}).`;
  const top = largestEntries()
    .map((e) => `${e.key} ${mb(e.bytes)}`)
    .join(", ");
  return `Browser storage is full — ${what} were NOT saved, even after clearing old run reports. Largest stored: ${top}. Export, then delete what you no longer need.`;
}

export const loadRecorded = () => {
  try {
    const raw = localStorage.getItem(RECORDED_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list : [];
  } catch (err) {
    // Don't overwrite what we couldn't read — a corrupt entry is recoverable by
    // hand, a silently clobbered one is not.
    console.warn("[TestRunner] stored tests could not be parsed:", err);
    return [];
  }
};

// Returns null on success or a human-readable reason on failure. localStorage
// throws when the origin's quota is exhausted, and inlined upload content makes
// that reachable — swallowing it is how a test appears saved but is gone after
// a restart.
export const persistRecorded = (list) => writeJson(RECORDED_KEY, list, "your tests");

// ---- projects & suites ---------------------------------------------------
// Recorded tests are organised Project › Suite › Test case. The hierarchy is
// stored on its own and a test points at its suite by id, so there is exactly
// one place a name lives — renaming or deleting a suite can never leave a test
// claiming a project that no longer exists.
//
// The link is deliberately weak in one direction: a test whose suiteId is
// absent, or names a suite that has since been deleted, is *unfiled* rather
// than lost. It still shows, still runs, and can be filed later. That is what
// keeps every test recorded before this hierarchy existed working untouched.
export const PROJECTS_KEY = "testrunner.projects";
// [{ id, name, suites: [{ id, name }] }]

export const loadProjects = () => {
  try {
    const list = JSON.parse(localStorage.getItem(PROJECTS_KEY));
    if (!Array.isArray(list)) return [];
    // Normalise on the way in: a project written by an older build (or a
    // hand-edited export) may have no suites array, and the tree renderer
    // would throw on it.
    return list
      .filter((p) => p && p.id)
      .map((p) => ({ ...p, suites: Array.isArray(p.suites) ? p.suites.filter((s) => s && s.id) : [] }));
  } catch (err) {
    console.warn("[TestRunner] projects could not be parsed:", err);
    return [];
  }
};

// ---- the remaining storage keys -----------------------------------------
// Schedules and test data are read and written entirely inside TestRunner.jsx,
// so their load/persist helpers stay there. Only the key names live here, and
// only because a second reader now needs them: dbSync mirrors all four
// collections to the online database. A key string spelled out in two files is
// the drift that ends with data written under a name nothing reads back — the
// same reasoning that put RECORDED_KEY here rather than in the recorder.
//
// { [testId]: { mode, minutes, time, enabled, nextRunAt } }
export const SCHEDULES_KEY = "testrunner.schedules";
// { sets: [{ id, name, vars: [{ key, value, secret }] }], activeId }
export const TESTDATA_KEY = "testrunner.testData";
// Written test cases (Test Management → Test Cases), mirrored to the database
// by dbSync. [{ id, key, title, priority, type, status, review, source, tags,
// folderId, linkedTestId, steps: [{ action, expected, data }], ... }] — see
// ./testCases.js for the full shape.
export const CASES_KEY = "testrunner.testCases";

// ---- test data -----------------------------------------------------------
// The named values recordings refer to instead of the literal that was typed
// while recording — see ./testrunner/testdata for the substitution rules and why
// they live outside this file.
//
// Workspace-wide rather than per-test, because the point of a data set is that
// several tests share it: changing the staging login should not mean editing
// nine recordings. Which set is live is one choice here; a test that only ever
// makes sense against a particular set pins it by id (test.dataSetId).
//
// Here rather than in TestRunner.jsx because the Test Cases editor maps a
// step's test data to these sets too, and two loaders would normalise apart.

const EMPTY_TEST_DATA = { sets: [], activeId: null };

/** The workspace's test data sets, normalised: { sets, activeId }. */
export const loadTestData = () => {
  try {
    const parsed = JSON.parse(localStorage.getItem(TESTDATA_KEY));
    if (!parsed || typeof parsed !== "object") return EMPTY_TEST_DATA;
    // Normalised on the way in, like the project tree: this file is exportable
    // and therefore hand-editable, and every reader downstream indexes straight
    // into `vars`. One set written without it would throw inside the editor.
    const sets = (Array.isArray(parsed.sets) ? parsed.sets : [])
      .filter((s) => s && s.id)
      .map((s) => ({
        ...s,
        name: s.name || "Untitled",
        vars: (Array.isArray(s.vars) ? s.vars : [])
          .filter((v) => v && v.key)
          .map((v) => ({
            key: normKey(v.key),
            value: v.value == null ? "" : String(v.value),
            secret: !!v.secret,
            // Marks a value as a column of the row table rather than one shared
            // across every iteration — see ./testrunner/testdata.
            perRow: !!v.perRow,
          })),
        // The row table, normalised for the same reason the vars are: this file
        // is exportable and therefore hand-editable, and iterationsOf indexes
        // straight into `values`. A row written without one would throw inside
        // the grid. An id is minted when absent because React keys the rows by
        // it and a hand-written file has no reason to have supplied one.
        rows: (Array.isArray(s.rows) ? s.rows : [])
          .filter((r) => r && typeof r === "object")
          .map((r, i) => ({
            id: r.id || `dr-${i}-${Math.random().toString(36).slice(2, 8)}`,
            label: typeof r.label === "string" ? r.label : "",
            // Absent means enabled: a row that arrives without the flag is one
            // written before rows could be disabled, and silently skipping it
            // would drop an iteration nobody asked to drop.
            enabled: r.enabled !== false,
            values: rowValues(r),
          })),
      }));
    // An activeId naming a set that is gone would leave every test resolving
    // against nothing while the UI showed a set selected.
    const activeId = sets.some((s) => s.id === parsed.activeId)
      ? parsed.activeId
      : sets.length
        ? sets[0].id
        : null;
    return { sets, activeId };
  } catch (err) {
    console.warn("[testData] test data could not be parsed:", err);
    return EMPTY_TEST_DATA;
  }
};

// Same contract as persistRecorded: null on success, a reason on failure. Worth
// reporting rather than warning to the console — a data set that silently failed
// to save takes every test that refers to it down with it on the next reload.
export const persistTestData = (data) => writeJson(TESTDATA_KEY, data, "the test data sets");

/** Written test cases, or [] when none are stored or the entry is unreadable. */
export const loadCases = () => {
  try {
    const list = JSON.parse(localStorage.getItem(CASES_KEY));
    return Array.isArray(list) ? list.filter((c) => c && c.id) : [];
  } catch (err) {
    // Not overwritten: a corrupt entry is recoverable by hand, a clobbered one is not.
    console.warn("[TestRunner] test cases could not be parsed:", err);
    return [];
  }
};

/** Same contract as persistRecorded: null on success, a reason on failure. */
export const persistCases = (list) => writeJson(CASES_KEY, list, "the test cases");

// Saved test plans: named sets of tests run together as one batch.
// [{ id, name, testIds: string[], tags: string[], createdAt, updatedAt }]
// Not mirrored by dbSync yet, so plans live in this browser only.
export const PLANS_KEY = "testrunner.testPlans";

/** Saved test plans, or [] when none are stored or the entry is unreadable. */
export const loadPlans = () => {
  try {
    const list = JSON.parse(localStorage.getItem(PLANS_KEY));
    return Array.isArray(list) ? list.filter((p) => p && p.id) : [];
  } catch {
    return [];
  }
};

/** Same contract as persistRecorded: null on success, a reason on failure. */
export const persistPlans = (list) => writeJson(PLANS_KEY, list, "the test plans");

// The CI/CD dialog's choices: { provider, browsers, trigger, tag, branch }.
// Browser only, like the plans: they shape a file the person downloads, not
// anything the workspace shares.
export const PIPELINE_KEY = "testrunner.pipeline";

/** The saved CI/CD choices, or {} when none are stored or the entry is unreadable. */
export const loadPipelineSettings = () => {
  try {
    const v = JSON.parse(localStorage.getItem(PIPELINE_KEY));
    return v && typeof v === "object" && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
};

/** Same contract as persistRecorded: null on success, a reason on failure. */
export const persistPipelineSettings = (settings) => writeJson(PIPELINE_KEY, settings, "the pipeline settings");

// Same contract as persistRecorded: null on success, a reason on failure.
export const persistProjects = (list) => writeJson(PROJECTS_KEY, list, "the folders and projects");
