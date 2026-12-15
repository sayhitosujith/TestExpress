// The Plan → Generate → Execute → Heal pipeline a test case moves through.
//
// Pure, like ./testCases.js: which stage a case is at is derived from records
// that already exist (its steps, its linked test, that test's runs), never
// stored, so the strip cannot disagree with the table beside it.

import { automationStale } from "./testCases";

/** The stages, in order. */
export const STAGES = [
  { id: "plan", label: "Plan", hint: "Steps with expected results, written or planned by AI" },
  { id: "generate", label: "Generate", hint: "An automated test, recorded or written by AI" },
  { id: "execute", label: "Execute", hint: "The automated test's latest run" },
  { id: "heal", label: "Heal", hint: "AI fix proposals for a failing step" },
];

/**
 * The step that failed in a run report, or null when it did not fail.
 * Data-driven reports keep their steps per iteration; the first failing one is used.
 *
 * @param {object|null} report a run report (see recordRun in TestRunner.jsx).
 * @returns {{index: number, error: string, label: string}|null}
 */
export function failureOf(report) {
  if (!report || report.status !== "failed") return null;
  const lists = report.iterations ? report.iterations.map((it) => it.steps || []) : [report.steps || []];
  for (const steps of lists) {
    const index = steps.findIndex((s) => s && s.status === "failed");
    if (index >= 0) return { index, error: steps[index].error || "", label: steps[index].label || "" };
  }
  return null;
}

/**
 * Why a failure lies with where the test ran rather than with the test, or
 * null. These are not the healer's to fix: no step edit makes the in-page
 * runner drive another origin, so sending one to the AI only buys a wrong
 * "fix" or a wasted call.
 *
 * @param {string} error a failed step's error.
 * @returns {string|null} what to do instead.
 */
export function environmentFailure(error) {
  if (/different origin|cannot drive/i.test(String(error || ""))) {
    return "The page is on another site, and the in-page runner is not allowed to drive it. Run the test again: it now opens in the real (backend) browser for other sites. If your plan has no real browser, upgrade it in Settings → Plan.";
  }
  return null;
}

/**
 * Each stage's state for one case.
 *
 * @param {object} c a normalised case.
 * @param {object|null} test the recorded test it is automated by.
 * @param {object[]} history that test's runs since it was linked, newest first.
 * @param {string|null} busy the stage running for this case right now.
 * @returns {{id: string, label: string, hint: string, state: "done"|"todo"|"busy"|"failed"|"blocked", note: string}[]}
 */
export function stagesOf(c, test, history, busy = null) {
  const latest = (history && history[0]) || null;
  const failure = failureOf(latest);
  const healed = !!(test && test.steps.some((s) => s && s.aiHealedAt));
  const state = {
    plan: c.steps.length ? ["done", `${c.steps.length} steps`] : ["todo", "No steps yet"],
    // Steps edited after the test was generated: Generate is to do again, and
    // waits for a click rather than rewriting the test on its own, which would
    // throw away heals and hand edits without anyone choosing to.
    generate: test && automationStale(c) ? ["todo", "Steps changed: regenerate"] : test ? ["done", test.name] : c.steps.length ? ["todo", "Not automated"] : ["blocked", "Plan first"],
    execute: !test ? ["blocked", "Generate first"] : !latest ? ["todo", "Not run"] : [latest.status === "failed" ? "failed" : "done", latest.status === "failed" ? "Failed" : "Passed"],
    heal: failure && environmentFailure(failure.error) ? ["todo", "Not a test fault: run again"] : failure ? ["todo", `Step ${failure.index + 1} failed`] : healed ? ["done", "AI fix applied"] : ["blocked", "Nothing to heal"],
  };
  // Named for what clicking it does now: rewriting the existing test, not making a first one.
  const relabel = test && automationStale(c) ? { generate: "Re-Generate" } : {};
  return STAGES.map((s) => {
    const [st, note] = busy === s.id ? ["busy", "Working…"] : state[s.id];
    return { ...s, label: relabel[s.id] || s.label, state: st, note };
  });
}

// Steps whose whole job is to check the app. Changing one can turn a real
// regression into a pass, so a fix to one always goes to a person.
const CHECKING_ACTIONS = new Set(["assert", "api"]);

/**
 * Whether a heal proposal may be applied without a person accepting it.
 *
 * Only fixes that change *how* a step finds its element or *when* it acts:
 * an inserted wait, or a replacement that keeps the same action and the same
 * typed value. Anything that changes what the test checks or does (an
 * assertion, a different action, other data, removing the step) is the
 * person's call, and app_bug has nothing to apply.
 *
 * @param {object[]} steps the test's steps.
 * @param {number} index the failed step.
 * @param {{kind: string, step: object|null}} proposal from the healer.
 * @returns {boolean}
 */
export function autoHealable(steps, index, proposal) {
  const old = steps[index];
  if (!proposal || !old || CHECKING_ACTIONS.has(old.action)) return false;
  if (proposal.kind === "wait_before") return true;
  if (proposal.kind !== "replace" || !proposal.step) return false;
  const next = proposal.step;
  return next.action === old.action && (next.value ?? "") === (old.value ?? "");
}

/**
 * The steps with an accepted heal proposal applied. The replacement keeps the
 * old step's `url` (where it runs) and `pagePath`, because the healer only
 * judged the element, not which page the step belongs to.
 *
 * @param {object[]} steps the test's steps.
 * @param {number} index the failed step.
 * @param {{kind: string, step: object|null, ms: number, diagnosis: string}} proposal
 * @param {number} now
 * @returns {object[]} unchanged (same array) for app_bug.
 */
export function applyHeal(steps, index, proposal, now = Date.now()) {
  const old = steps[index];
  const stamp = { aiHealedAt: now, aiHealNote: proposal.diagnosis || "" };
  if (proposal.kind === "replace" && proposal.step) {
    const fixed = { ...proposal.step, ...stamp, healedFrom: old.selector || null };
    if (old.url) fixed.url = old.url;
    if (old.pagePath) fixed.pagePath = old.pagePath;
    delete fixed.unverified;
    return steps.map((s, i) => (i === index ? fixed : s));
  }
  if (proposal.kind === "wait_before") {
    const wait = { action: "wait", ms: proposal.ms, label: "AI heal: wait", pagePath: old.pagePath, ...stamp };
    return [...steps.slice(0, index), wait, ...steps.slice(index)];
  }
  if (proposal.kind === "remove") return steps.filter((_, i) => i !== index);
  return steps;
}
