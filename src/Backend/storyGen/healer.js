// AI healer: one failing web step + the live page it failed on -> a proposed
// fix, which a person accepts or rejects.
//
// The rule-based healer (../../testrunner/selfHeal.js) runs first, inside every
// replay, and only loosens a step's own locators. This is for what it cannot
// fix: an element that was renamed or replaced, a step that now needs a wait, an
// assertion whose wording changed. Its one hard rule is the reason it proposes
// rather than applies: a healer that rewrites an assertion until it passes hides
// the regression the test exists to catch, so "the app is wrong" is an answer.

const { askForJson } = require('./ai');
const { ELEMENT_PROPS } = require('./common');
const { describeInventory, toSteps, ELEMENT_ACTIONS } = require('./web');

const KINDS = ['replace', 'wait_before', 'remove', 'app_bug'];

const SCHEMA = {
  type: 'object',
  properties: {
    diagnosis: { type: 'string', description: 'One or two sentences: why the step failed, from the error and the page.' },
    kind: { type: 'string', enum: KINDS },
    step: {
      type: 'object',
      description: 'For replace: the corrected step. For wait_before: only ms matters. Otherwise any values; they are ignored.',
      properties: Object.assign({ action: { type: 'string', enum: ELEMENT_ACTIONS } }, ELEMENT_PROPS),
      required: ['action'].concat(Object.keys(ELEMENT_PROPS)),
      additionalProperties: false,
    },
  },
  required: ['diagnosis', 'kind', 'step'],
  additionalProperties: false,
};

const SYSTEM = `You repair ONE failing step of an automated UI test for TestExpress. You are given the test's steps, the step that failed, the error, and an inventory of the page as it stood when that step ran.

Choose one kind:
- replace: the step targets an element that moved, was renamed or re-built, and the inventory has the element the step clearly meant. Return the corrected step with elementRef set to that element's ref. Keep the step's intent: same action, same value. For an assert, change expected only when the page shows the same outcome in different words.
- wait_before: the element is not on the page yet but the flow makes clear it will appear (a spinner, a request in flight). Set step.ms to the pause, at most 10000.
- remove: the step is redundant on the current page (for example it closes a banner that no longer exists) and removing it keeps the test's meaning.
- app_bug: the step is right and the application is wrong — the outcome it asserts did not happen, or the element it needs is genuinely missing. Never hide a real failure by weakening an assertion; when in doubt, choose app_bug.

Only use an elementRef from the inventory. Never invent one.`;

/** The steps, compacted to what judging the failure needs. */
function describeSteps(steps, index) {
  return steps
    .map((s, i) => {
      const bits = [`${i + 1}.${i === index ? ' [FAILED]' : ''} ${s.action}`];
      if (s.label) bits.push(`"${s.label}"`);
      if (s.selector) bits.push(`selector=${s.selector}`);
      if (s.pw) bits.push(`pw=${s.pw}`);
      if (s.value !== undefined && s.value !== '') bits.push(`value=${JSON.stringify(s.value)}`);
      if (s.assertType) bits.push(`assert=${s.assertType}`);
      if (s.expected) bits.push(`expected=${JSON.stringify(s.expected)}`);
      return bits.join(' ');
    })
    .join('\n');
}

function buildPrompt({ steps, index, error, inventory, pageUrl }) {
  const parts = ['# Test steps', describeSteps(steps, index), '', `# Error on step ${index + 1}`, String(error || 'no error message').slice(0, 1500), '', `# Page when it failed: ${pageUrl || 'unknown'}`];
  if (inventory && inventory.elements.length) parts.push(`# Page inventory ("${inventory.title}")`, describeInventory(inventory));
  else parts.push('The page could not be read. Choose replace only if the fix is certain from the error alone; otherwise app_bug.');
  return parts.join('\n');
}

/**
 * Proposes a fix for one failing step.
 *
 * @param {{steps: object[], index: number, error: string, inventory: object|null, pageUrl: string}} input
 * @returns {Promise<{diagnosis: string, kind: string, step: object|null, ms: number, usage: object}>}
 *   `step` is the replacement (replace only), mapped through the generator's
 *   element contract so it carries the recorder's own selectors. A replace whose
 *   element could not be mapped comes back as app_bug: no fix is better than a
 *   guessed one presented as a fix.
 */
async function proposeHeal({ steps, index, error, inventory, pageUrl }) {
  const { data, usage } = await askForJson({ system: SYSTEM, schema: SCHEMA, prompt: buildPrompt({ steps, index, error, inventory, pageUrl }) });
  const kind = KINDS.includes(data.kind) ? data.kind : 'app_bug';
  const diagnosis = data.diagnosis || '';
  if (kind === 'wait_before') {
    return { diagnosis, kind, step: null, ms: Math.min(Math.max(Number(data.step.ms) || 2000, 250), 10000), usage };
  }
  if (kind !== 'replace') return { diagnosis, kind, step: null, ms: 0, usage };
  const pagePath = steps[index].pagePath || (inventory && inventory.path) || '/';
  const mapped = toSteps([data.step], inventory, pagePath).steps[0];
  if (!mapped) return { diagnosis: `${diagnosis} (The proposed element could not be resolved, so no fix is offered.)`, kind: 'app_bug', step: null, ms: 0, usage };
  return { diagnosis, kind, step: mapped, ms: 0, usage };
}

module.exports = { proposeHeal, buildPrompt, describeSteps };
