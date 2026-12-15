// Which automation engine (Settings → Skills) runs each kind of test, and the
// engine a finished run used. One table, read by the New Test chooser, the run
// report and the Results and Dashboard views, so they cannot disagree.
//
// The engine list comes from GET /api/testrunner/engines: `version` is what the
// backend has loaded, null when the engine is not installed.

/**
 * The engine behind each kind in New Test. `required` means the kind cannot
 * run without it; a web test can always be recorded in this browser, so
 * Playwright is only what drives a real one. An API test plays in this
 * browser and needs no engine at all.
 */
export const KIND_ENGINES = {
  web: { id: "playwright", required: false },
  api: null,
  mobile: { id: "mobilewright", required: true },
  load: { id: "k6", required: true },
};

const NAMES = { playwright: "Playwright", mobilewright: "Mobilewright", k6: "k6" };

/** The engine called `id` in the list, or null when the list has none (or is not loaded). */
const find = (engines, id) => (engines || []).find((e) => e.id === id) || null;

/** "Playwright 1.66.0", or just the name when the version is not known. */
export const engineLabel = (id, version) => [NAMES[id] || id, version].filter(Boolean).join(" ");

/**
 * What New Test says about a kind's engine: a short line for its card, and a
 * reason when the kind has to be blocked because its engine is missing.
 * While the list is still loading nothing is blocked; the server refuses a
 * run it cannot do anyway.
 *
 * @param {"web"|"api"|"mobile"|"load"} kind
 * @param {object[]|null} engines the engine list, null until it loads.
 * @returns {{line: string|null, blocked: string|null}}
 */
export function kindEngine(kind, engines) {
  const spec = KIND_ENGINES[kind];
  if (!spec) return { line: "Runs in this browser, no engine needed", blocked: null };
  if (!engines) return { line: null, blocked: null };
  const engine = find(engines, spec.id);
  const name = NAMES[spec.id];
  if (engine && engine.version) {
    const label = engineLabel(spec.id, engine.version);
    return { line: spec.required ? `Runs on ${label}` : `Records here, or on ${label} for a real browser`, blocked: null };
  }
  if (!spec.required) return { line: `Records here; ${name} is not installed for real browsers`, blocked: null };
  return {
    line: `${name} is not installed`,
    blocked: `${name} is not installed on the server, so this kind of test cannot run. A Super Admin can check it in Settings → Skills.`,
  };
}

/**
 * The engine a finished run used, for its report: Mobilewright for a mobile
 * test, Playwright for a web or API test played in a backend browser, and
 * null for one played in this browser, which no engine drove.
 *
 * @param {{mobile: boolean, browser: string}} run whether the test is a mobile
 *   one, and the backend browser it played in ("" when it played here).
 * @param {object[]|null} engines the engine list at the time of the run.
 * @returns {{id: string, version: string|null}|null}
 */
export function runEngine({ mobile, browser }, engines) {
  const id = mobile ? "mobilewright" : browser ? "playwright" : null;
  if (!id) return null;
  const engine = find(engines, id);
  return { id, version: engine ? engine.version : null };
}

/**
 * An execution's engines as one cell: e.g. "Playwright 1.66.0"; "In-page" when
 * every run played in this browser, so no engine drove it; "—" for a backend
 * run saved before runs recorded their engine, which is not known.
 *
 * @param {{engines: string[], browsers: string[]}} execution a row from recentExecutions.
 */
export function executionEngines({ engines, browsers }) {
  if (engines.length) return engines.join(", ");
  return browsers.every((b) => !b) ? "In-page" : "—";
}

/** A run's engine as text, e.g. "Playwright 1.66.0"; null for a run with none recorded. */
export const runEngineLabel = (run) => (run && run.engine ? engineLabel(run.engine.id, run.engine.version) : null);
