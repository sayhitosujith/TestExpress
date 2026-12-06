// User story -> web test: the Studio's browser steps, which both web engines
// replay and ../../testrunner/pom.js exports as page objects plus a spec.
//
// The start page is crawled first when it can be (../testrunner/pageInventory.js)
// and the model may only point at elements from that list by reference. Steps it
// had to write without the list — on pages past the first, or with no backend
// browser at all — are marked `unverified` so nobody mistakes a guess for a
// recorded locator.

const { askForJson } = require('./ai');
const { ELEMENT_PROPS, elementStep, finish, mapSteps, testSchema, waitStep } = require('./common');

const ELEMENT_ACTIONS = ['click', 'fill', 'select', 'check', 'hover', 'assert'];

const SCHEMA = testSchema(
  Object.assign(
    { action: { type: 'string', enum: ['navigate', 'wait'].concat(ELEMENT_ACTIONS) } },
    ELEMENT_PROPS,
    { url: { type: 'string', description: 'For navigate: the path or URL. Otherwise "".' } },
  ),
);

const SYSTEM = `You turn a user story into ONE automated UI test for TestExpress, a record-and-replay tool. Your steps are replayed in a real browser and exported as Playwright page objects, so every step must be executable as written.

The test already starts on the start page. Do not add a navigate step to open it.

Elements:
- When a page inventory is given, every step on that page must use elementRef with a ref from it. Never invent a ref, and never write a selector for an element that is in the inventory.
- Only for elements the inventory cannot contain (pages reached later in the flow), or when no inventory is given, set elementRef to "" and write a CSS selector. Prefer [data-testid], #id, [name], [aria-label], [placeholder], in that order. Plain CSS only: no :has-text, no text=, no XPath.

Steps:
- Write the main success path the acceptance criteria describe, start to finish, in the order a user would act.
- Assert the outcomes the story promises: a text that appears, a field's value, an element that exists. A test with no assert verifies nothing.
- Use concrete values the story gives; otherwise realistic sample values. Never use placeholders like {{email}}.
- label is the element's human name; it becomes a method name on a page object, so keep it short and specific ("Email", "Sign in").
- page is the path of the page each step happens on. Use the start page's path until the flow leaves it, then your best guess of the next page's path, so steps group into one page object per page.
- Add a wait only where the story implies an asynchronous delay with nothing to assert on.

Everything this one test does not cover goes in coverageNotes: negative cases, validation, edge cases, and anything the story leaves ambiguous. Do not pad it.`;

/** The inventory, compacted to what choosing an element needs. */
function describeInventory(inv) {
  return inv.elements
    .map((e) => {
      const bits = [e.ref, e.tag + (e.type ? `[type=${e.type}]` : '')];
      if (e.role) bits.push(`role=${e.role}`);
      if (e.label) bits.push(`label="${e.label}"`);
      if (e.text && e.text !== e.label) bits.push(`text="${e.text}"`);
      if (e.placeholder) bits.push(`placeholder="${e.placeholder}"`);
      if (e.name) bits.push(`name="${e.name}"`);
      if (e.options) bits.push(`options=${e.options.map((o) => o.value).join('|')}`);
      return bits.join(' ');
    })
    .join('\n');
}

function buildPrompt({ story, startUrl, inventory }) {
  const parts = ['# User story', story.trim(), '', `# Start page: ${startUrl}`];
  if (inventory && inventory.elements.length) {
    parts.push('', `# Page inventory of the start page ("${inventory.title}")`, describeInventory(inventory));
  } else {
    parts.push('', 'No page inventory is available: write a CSS selector for every element step.');
  }
  return parts.join('\n');
}

/**
 * The model's steps, as browser recorder steps.
 *
 * `url` is set on navigate steps only. On any other step the engines treat it
 * as "this step happens there" and force a goto when the page differs, so a
 * guessed path would break a working flow. The guess goes in `pagePath`, which
 * only the page-object exporter reads.
 *
 * @param {object[]} raw steps as the schema returns them.
 * @param {object|null} inventory from pageInventory, or null.
 * @param {string} startPath the start page's path, the default page.
 * @returns {{steps: object[], unverified: number, dropped: string[]}}
 */
function toSteps(raw, inventory, startPath) {
  const byRef = new Map(((inventory && inventory.elements) || []).map((e) => [e.ref, e]));
  return mapSteps(raw, (r) => {
    const pagePath = r.page || startPath;
    if (r.action === 'navigate') {
      return r.url ? { step: { action: 'navigate', url: r.url, label: r.url, pagePath: r.url } } : { drop: 'navigate with no URL' };
    }
    if (r.action === 'wait') return { step: waitStep(r, pagePath) };
    if (!ELEMENT_ACTIONS.includes(r.action)) return { drop: `unknown action "${r.action}"` };
    return elementStep(r, byRef, pagePath);
  });
}

/**
 * Generates one web test from a story.
 *
 * @param {{story: string, startUrl: string, startPath: string, inventory: object|null}} input
 *   `startUrl` is what the model is told; `startPath` the portable form steps
 *   are filed under.
 */
async function generateWebTest({ story, startUrl, startPath, inventory }) {
  if (!story || !story.trim()) throw new Error('story is required');
  const { data, usage } = await askForJson({ system: SYSTEM, schema: SCHEMA, prompt: buildPrompt({ story, startUrl, inventory }) });
  return finish(data, toSteps(data.steps, inventory, startPath), usage);
}

module.exports = { generateWebTest, toSteps, describeInventory, ELEMENT_ACTIONS };
