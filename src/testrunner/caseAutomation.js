// Turning written test cases into automated ones: the user story the AI test
// writer is given for a case, and the recorded test it is filed as. Pure, so
// the Test Cases page and anything else that automates a case agree on both.

/**
 * A case as a user story for the test writer (POST /api/testrunner/story).
 *
 * The steps go in numbered, each with its data and expected result, because
 * the writer turns "do X, expect Y" into an action and an assertion: a case
 * that only has a title gets a test that only guesses.
 *
 * @param {object} c a normalised case (see normalizeCase).
 * @returns {string}
 */
export function storyOfCase(c) {
  const lines = [`Test case ${c.key}: ${c.title}`];
  if (c.description) lines.push(c.description);
  if (c.preconditions) lines.push(`Preconditions: ${c.preconditions}`);
  const steps = (c.steps || []).filter((s) => s && (s.action || s.expected));
  if (steps.length) {
    lines.push("Steps:");
    steps.forEach((s, i) => {
      const data = s.data ? ` (data: ${s.data})` : "";
      const expected = s.expected ? ` Expected: ${s.expected}` : "";
      lines.push(`${i + 1}. ${s.action || "Check the page"}${data}.${expected}`);
    });
  }
  // Mapped test data stays a reference: playback fills it from Test Data, so a
  // mapped password is never sent to the AI and never baked into the test.
  if (lines.some((l) => /\{\{[^}]+\}\}/.test(l))) {
    lines.push("Values written as {{name}} are test data references filled in when the test runs: use them exactly as written, braces included, and do not replace them with example values.");
  }
  return lines.join("\n");
}

/**
 * The recorded test a generated draft is filed as: in the case's folder (case
 * folders are the suites), tagged with the case's tags as well as the
 * writer's, so a plan that runs "@smoke" picks it up.
 *
 * @param {object} c the case being automated.
 * @param {{name: string, tags?: string[], steps: object[]}} draft what the writer returned.
 * @param {string} startPath where the test starts, as the recorder stores it ("" for none).
 * @param {number} now
 * @returns {object}
 */
export function testFromDraft(c, draft, startPath, now = Date.now()) {
  return {
    id: `rec-${now}-${c.id}`,
    name: draft.name || c.title,
    tags: [...new Set([...(draft.tags || []), ...(c.tags || [])])],
    steps: draft.steps,
    startUrl: startPath || "",
    suiteId: c.folderId || null,
  };
}
