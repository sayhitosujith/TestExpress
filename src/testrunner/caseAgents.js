// The AI agents as a test case uses them: plan a case's steps, generate its
// test, and propose a heal for a failed run. One place, so Automate, the
// pipeline strip and the heal dialog make identical calls.

import { generateTestFromStory, startPageOf } from "../api/storyTest";
import { planTestCases, proposeStepHeal } from "../api/testAgents";
import { storyOfCase, testFromDraft } from "./caseAutomation";
import { plural } from "./viewKit";

/** A start page as both forms, resolved against this app's origin; null for none. */
export const pageFrom = (raw) => startPageOf(raw, window.location.origin);

/**
 * Planner, for one case: steps with expected results from its title,
 * description and URL.
 *
 * @param {object} c a normalised case.
 * @returns {Promise<{action: string, expected: string, data: string}[]>}
 */
export async function planStepsForCase(c) {
  const page = pageFrom(c.url);
  const story = [`Test case: ${c.title}`, c.description, c.preconditions && `Preconditions: ${c.preconditions}`].filter(Boolean).join("\n");
  const r = await planTestCases({ story, ...(page ? { url: page.startUrl } : {}), single: true });
  const steps = (r.cases[0] && r.cases[0].steps) || [];
  if (!steps.length) throw new Error("The planner returned no steps. Add a description to the case and try again.");
  return steps;
}

/**
 * Generator, for one case: writes its web test. Nothing is saved here.
 *
 * @param {object} c the case.
 * @param {{startUrl: string, startPath: string}|null} fallback the start page
 *   when the case has no URL of its own.
 * @returns {Promise<{test: object, summary: string}>}
 */
export async function writeTestForCase(c, fallback = null) {
  // A case's own URL wins: it is where that case begins.
  const from = pageFrom(c.url) || fallback;
  const draft = await generateTestFromStory("web", { story: storyOfCase(c), ...(from || {}) });
  if (!draft.steps || !draft.steps.length) throw new Error("No runnable steps came back. Add steps with expected results to the case and try again.");
  const guessed = draft.steps.filter((s) => s.unverified).length;
  return {
    test: testFromDraft(c, draft, from ? from.startPath : ""),
    summary: `${draft.name} · ${plural(draft.steps.length, "step")}${guessed ? `, ${guessed} unverified` : ""}`,
  };
}

/**
 * Healer: proposes a fix for a failed step of `test`.
 *
 * @param {object} test the recorded test (its steps as stored, data references included).
 * @param {{index: number, error: string}} failure from failureOf.
 * @param {string} [runFrom] where the run started, when it was not the test's own start page.
 */
export function healTest(test, failure, runFrom) {
  const page = pageFrom(runFrom || test.startUrl);
  return proposeStepHeal({ steps: test.steps, index: failure.index, error: failure.error, startUrl: page ? page.startUrl : "" });
}
