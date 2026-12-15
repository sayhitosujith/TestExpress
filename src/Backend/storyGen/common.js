// What the three story generators share: the test-level fields every answer
// carries, the element-step contract web and mobile both use, and the shaping of
// the final result.
//
// The element contract is the part worth having once. A step either points at an
// element the server actually saw (by inventory ref, taking the recorder's own
// selectors), or carries a selector the model wrote and is marked `unverified`,
// or is dropped with a reason. Web and mobile differ in which actions exist, not
// in that rule.

// The Studio's own tag rule, so a generated "@Smoke Test" is stored exactly as
// one typed into the tag box would be.
const { parseTags } = require('../../testrunner/spec');

// One story is one flow. Past this it is several tests wearing one name, and the
// recorder's step list stops being reviewable.
const MAX_STEPS = 40;

/** The longest deliberate pause a generated test may contain. */
const MAX_WAIT_MS = 30000;

const META_PROPS = {
  name: { type: 'string', description: 'Test case name: the outcome verified, e.g. "Signed-in user lands on the dashboard".' },
  tags: { type: 'array', items: { type: 'string' }, description: 'Lowercase tags such as "smoke", "login". No @.' },
  coverageNotes: {
    type: 'string',
    description: 'What this single test does not cover (negative paths, edge cases) and anything the story left unclear. Empty string if nothing.',
  },
};

/** Fields an element step carries, in web and mobile alike. */
const ELEMENT_PROPS = {
  elementRef: { type: 'string', description: 'The ref ("e12") of an element from the inventory, or "" when the element is not in it.' },
  selector: { type: 'string', description: 'Only when elementRef is "" and the action targets an element: a selector for it. Otherwise "".' },
  label: { type: 'string', description: 'Short human name of the element, e.g. "Email", "Sign in". Becomes a page/screen-object member name.' },
  page: { type: 'string', description: 'Path-like name of the page or screen this step happens on, e.g. "/login". Groups steps into page objects.' },
  value: { type: 'string', description: 'Text to type (fill) or option value (select). Otherwise "".' },
  checked: { type: 'boolean', description: 'For check: the state to set. Otherwise false.' },
  assertType: { type: 'string', enum: ['', 'exists', 'text', 'value'] },
  expected: { type: 'string', description: 'For assert text/value: the expected text. Otherwise "".' },
  ms: { type: 'integer', description: 'For wait: milliseconds. Otherwise 0.' },
};

/**
 * A complete strict schema: the test-level fields plus a list of steps.
 *
 * @param {object} stepProps the step object's properties; all become required,
 *   because strict structured output needs every field present.
 * @param {object} [extraProps] test-level fields one generator adds; required too.
 */
function testSchema(stepProps, extraProps = {}) {
  return {
    type: 'object',
    properties: Object.assign({}, META_PROPS, extraProps, {
      steps: {
        type: 'array',
        items: {
          type: 'object',
          properties: stepProps,
          required: Object.keys(stepProps),
          additionalProperties: false,
        },
      },
    }),
    required: ['name', 'tags', 'coverageNotes', 'steps'].concat(Object.keys(extraProps)),
    additionalProperties: false,
  };
}

/**
 * One element step from the model, as a recorder step.
 *
 * @param {object} r the model's step.
 * @param {Map<string, object>} byRef inventory elements by ref.
 * @param {string} pagePath where the step is believed to happen.
 * @returns {{step: object}|{drop: string}}
 */
function elementStep(r, byRef, pagePath) {
  const hit = r.elementRef ? byRef.get(r.elementRef) : null;
  let target;
  if (hit) {
    target = { selector: hit.selector, selectors: hit.selectors, pw: hit.pw || null, tag: hit.tag, text: hit.text };
  } else if (r.selector) {
    target = { selector: r.selector, selectors: [r.selector], tag: null, text: '', unverified: true };
  } else {
    return { drop: `${r.action} ${r.label || ''}`.trim() + ': no element to act on' };
  }

  const step = Object.assign({ action: r.action }, target, {
    label: r.label || (hit && hit.describe) || target.selector,
    pagePath,
  });
  if (r.action === 'fill' || r.action === 'select') step.value = r.value || '';
  if (r.action === 'check') step.value = !!r.checked;
  if (r.action === 'assert') {
    const type = ['exists', 'text', 'value'].includes(r.assertType) ? r.assertType : 'exists';
    // A text check with nothing to expect would assert "" and pass on anything.
    step.assertType = type === 'exists' || r.expected ? type : 'exists';
    step.expected = step.assertType === 'exists' ? '' : r.expected;
    if (step.expected) step.label = step.expected;
  }
  return { step };
}

/** A capped deliberate pause. */
const waitStep = (r, pagePath) => ({
  action: 'wait',
  ms: Math.min(Math.max(Number(r.ms) || 1000, 0), MAX_WAIT_MS),
  pagePath,
});

/**
 * Runs `mapOne` over the model's steps, collecting drops and counting guesses.
 *
 * @param {object[]} raw the model's steps.
 * @param {(r: object) => ({step: object}|{drop: string})} mapOne
 * @returns {{steps: object[], unverified: number, dropped: string[]}}
 */
function mapSteps(raw, mapOne) {
  const steps = [];
  const dropped = [];
  (raw || []).slice(0, MAX_STEPS).forEach((r, i) => {
    const out = mapOne(r);
    if (out.step) steps.push(out.step);
    else dropped.push(`step ${i + 1} (${out.drop})`);
  });
  return { steps, unverified: steps.filter((s) => s.unverified).length, dropped };
}

/** The response every generator returns: the model's test fields plus the mapped steps. */
function finish(data, mapped, usage) {
  return Object.assign(
    {
      name: data.name || 'Generated test',
      tags: parseTags((data.tags || []).join(' ')),
      coverageNotes: data.coverageNotes || '',
    },
    mapped,
    { usage },
  );
}

module.exports = { ELEMENT_PROPS, MAX_STEPS, MAX_WAIT_MS, elementStep, finish, mapSteps, testSchema, waitStep };
