// User story -> native mobile test: the Mobilewright engine's steps, exported by
// ../../testrunner/pom.js as screen objects plus a spec.
//
// The grounding is the app's first screen as the device reports it — the accessibility
// hierarchy, parsed by ../testrunner/mobileTree.js, the same module the mobile
// recorder takes its locators from. So an element the model picks by ref carries
// exactly the selector bundle a recorded tap on it would.

const { parseTree, isIdentifiable, describe, isEditable, isCheckable, shortClass } = require('../testrunner/mobileTree');
const { askForJson } = require('./ai');
const { ELEMENT_PROPS, elementStep, finish, mapSteps, testSchema, waitStep } = require('./common');

/** Enough for a dense settings screen; past this the prompt is mostly layout noise. */
const MAX_ELEMENTS = 150;

const ELEMENT_ACTIONS = ['click', 'fill', 'check', 'assert'];

const SCHEMA = testSchema(
  Object.assign(
    { action: { type: 'string', enum: ['back', 'swipe', 'wait'].concat(ELEMENT_ACTIONS) } },
    ELEMENT_PROPS,
    { direction: { type: 'string', enum: ['', 'up', 'down', 'left', 'right'], description: 'For swipe: the direction. Otherwise "".' } },
  ),
);

const SYSTEM = `You turn a user story into ONE automated test for a native Android or iOS app, for TestExpress. Your steps are replayed through Mobilewright and exported as Mobilewright screen objects, so every step must be executable as written.

The test already starts with the app open on its first screen. Do not add a step to launch it.

Elements:
- When a screen inventory is given, every step on that screen must use elementRef with a ref from it. Never invent a ref, and never write a selector for an element that is in the inventory.
- Only for elements on later screens, or when no inventory is given, set elementRef to "" and write a selector: "label=Accessibility label" first, then "text=Exact visible text", then "testId=resource-or-accessibility-identifier". Combine two with " && " (e.g. "type=Button && text=Save") and pick the Nth match with " >> nth=1" only when nothing else is unique.

Steps:
- Actions: click (tap), fill (type into a field), check (set a switch or checkbox), assert, back (system back), swipe (scroll; set direction), wait.
- Write the main success path the acceptance criteria describe, in the order a user would act.
- Assert the outcomes the story promises. assert "text" checks that an element's text contains expected; "exists" that it is visible. A test with no assert verifies nothing.
- Use concrete values the story gives; otherwise realistic sample values. Never use placeholders like {{email}}.
- label is the element's human name; it becomes a member of a screen object, so keep it short ("Email", "Sign in").
- page is a short path-like name of the screen each step is on ("/login", "/home"), so steps group into one screen object per screen.

Everything this one test does not cover goes in coverageNotes. Do not pad it.`;

/**
 * The actionable and readable elements of a screen, from the device's view tree.
 *
 * Kept: anything a user can tap, type into or toggle, and anything carrying
 * text (what an assertion reads). Unnamed layout containers are dropped — they
 * have only a positional type-and-index locator, which is not worth offering.
 *
 * @param {string} xml the page source.
 * @returns {{elements: object[]}}
 */
function screenInventory(xml) {
  const all = parseTree(xml);
  const wanted = all.filter(
    (n) => isIdentifiable(n) && (n.attrs.clickable === 'true' || isEditable(n) || isCheckable(n) || n.attrs.text),
  );
  const elements = wanted.slice(0, MAX_ELEMENTS).map((n, i) => {
    const d = describe(n, all);
    return {
      ref: `e${i + 1}`,
      tag: d.tag,
      kind: shortClass(d.tag),
      text: d.text,
      describe: d.label,
      resourceId: d.resourceId || '',
      editable: d.editable,
      checkable: d.checkable,
      clickable: n.attrs.clickable === 'true',
      selector: d.selector,
      selectors: d.selectors,
    };
  });
  return { elements };
}

function describeInventory(inv) {
  return inv.elements
    .map((e) => {
      const bits = [e.ref, e.kind];
      if (e.text) bits.push(`text="${e.text}"`);
      if (e.resourceId) bits.push(`id=${e.resourceId}`);
      const can = [e.clickable && 'tap', e.editable && 'type', e.checkable && 'toggle'].filter(Boolean);
      if (can.length) bits.push(`(${can.join(', ')})`);
      return bits.join(' ');
    })
    .join('\n');
}

function buildPrompt({ story, app, inventory }) {
  const parts = ['# User story', story.trim(), '', `# App: ${app}`];
  if (inventory && inventory.elements.length) {
    parts.push('', '# Screen inventory of the first screen', describeInventory(inventory));
  } else {
    parts.push('', 'No screen inventory is available: write a selector for every element step.');
  }
  return parts.join('\n');
}

/**
 * The model's steps, as mobile recorder steps.
 *
 * No step carries `url`: on mobile it names the app, and the test's start "URL"
 * already does. Leaving it off is also what lets `pagePath` group steps into
 * one screen object per screen rather than one per app.
 *
 * @param {object[]} raw steps as the schema returns them.
 * @param {object|null} inventory from screenInventory, or null.
 * @returns {{steps: object[], unverified: number, dropped: string[]}}
 */
function toMobileSteps(raw, inventory) {
  const byRef = new Map(((inventory && inventory.elements) || []).map((e) => [e.ref, e]));
  return mapSteps(raw, (r) => {
    const pagePath = r.page || '/';
    if (r.action === 'back') return { step: { action: 'back', label: 'back', pagePath } };
    if (r.action === 'swipe') {
      const direction = ['up', 'down', 'left', 'right'].includes(r.direction) ? r.direction : 'down';
      return { step: { action: 'swipe', direction, label: `swipe ${direction}`, pagePath } };
    }
    if (r.action === 'wait') return { step: waitStep(r, pagePath) };
    if (!ELEMENT_ACTIONS.includes(r.action)) return { drop: `unknown action "${r.action}"` };
    return elementStep(r, byRef, pagePath);
  });
}

/**
 * Generates one mobile test from a story.
 *
 * @param {{story: string, app: string, inventory: object|null}} input
 */
async function generateMobileTest({ story, app, inventory }) {
  if (!story || !story.trim()) throw new Error('story is required');
  const { data, usage } = await askForJson({ system: SYSTEM, schema: SCHEMA, prompt: buildPrompt({ story, app, inventory }) });
  return finish(data, toMobileSteps(data.steps, inventory), usage);
}

module.exports = { generateMobileTest, screenInventory, toMobileSteps, MAX_ELEMENTS };
