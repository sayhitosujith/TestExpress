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
  {
    startPageFit: {
      type: 'string',
      description:
        '"" when the start page has what the story needs. Otherwise one sentence: what is missing there and which page has it, e.g. "There is no sign-in form here; it is at /login, behind the Sign in link."',
    },
  },
);

const SYSTEM = `You turn a user story into ONE automated UI test for TestExpress, a record-and-replay tool. Your steps are replayed in a real browser and exported as Playwright page objects, so every step must be executable as written.

The test already starts on the start page. Do not add a navigate step to open it.

Elements:
- When a page inventory is given, every step on that page must use elementRef with a ref from it. Never invent a ref, and never write a selector for an element that is in the inventory.
- The inventory is everything the start page offers. If an element the story needs is not in it, it is not on the start page: never write a selector for it on the start page. Reach the page that has it through an inventory element (e.g. click the "Sign in" link), then continue with page set to that page's path. If no inventory element leads there, say so in startPageFit and return no steps.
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

/** A page path in one spelling: "https://x.com/" and "/" and "" are all "/". */
function samePath(p) {
  let path = String(p || '');
  try {
    if (/^https?:\/\//i.test(path)) path = new URL(path).pathname;
  } catch {
    /* not a URL: compare as written */
  }
  path = path.split(/[?#]/)[0].replace(/\/+$/, '');
  return path || '/';
}

/**
 * Element steps the model placed on the start page without taking them from
 * its inventory: selectors for things the page was seen not to have. Empty
 * when there is no inventory, since then every step is a declared guess.
 *
 * @param {object[]} steps mapped steps (see toSteps).
 * @param {object|null} inventory the start page's inventory.
 * @param {string[]} startPaths every spelling of the start page's path.
 */
function guessesOnStartPage(steps, inventory, startPaths) {
  if (!inventory || !inventory.elements.length) return [];
  const start = new Set(startPaths.filter(Boolean).map(samePath));
  return steps.filter((s) => s.unverified && start.has(samePath(s.pagePath)));
}

/**
 * Raised instead of returning a test whose first steps would fail: the start
 * page was read, and what the story needs is not on it. The route answers 422
 * with the message, which says what is missing and where to start instead.
 */
class StartPageMismatch extends Error {
  constructor(message) {
    super(message);
    this.code = 'start-page-mismatch';
    this.status = 422;
  }
}

/** The refusal's text: the page, what it lacks, and where to start instead. */
function mismatchMessage(pageUrl, inventory, missing, advice) {
  const page = `${pageUrl}${inventory.title ? ` ("${inventory.title}")` : ''}`;
  const names = [...new Set(missing)];
  const lacks = names.length ? `has no ${names.join(', ')}` : 'does not have what this story needs';
  const where = advice || `Use the page that has ${names.length > 1 ? 'them' : 'it'} as the start page.`;
  return `The start page ${page} ${lacks}. ${where} Nothing was generated, so no step guesses at a selector the page does not have.`;
}

/**
 * Generates one web test from a story.
 *
 * Refuses (StartPageMismatch) when the start page was read and the story's
 * elements are not on it: a test that guesses selectors for a form the page
 * does not have fails at step 1 every time, and reads as the app's fault.
 *
 * @param {{story: string, startUrl: string, startPath: string, inventory: object|null, pageUrl?: string}} input
 *   `startUrl` is what the model is told; `startPath` the portable form steps
 *   are filed under; `pageUrl` where the crawl actually landed.
 */
async function generateWebTest({ story, startUrl, startPath, inventory, pageUrl }) {
  if (!story || !story.trim()) throw new Error('story is required');
  const { data, usage } = await askForJson({ system: SYSTEM, schema: SCHEMA, prompt: buildPrompt({ story, startUrl, inventory }) });
  const mapped = toSteps(data.steps, inventory, startPath);
  const guesses = guessesOnStartPage(mapped.steps, inventory, [startPath, startUrl, pageUrl, inventory && inventory.path]);
  const advice = String(data.startPageFit || '').trim();
  if (inventory && (guesses.length || (advice && !mapped.steps.length))) {
    throw new StartPageMismatch(mismatchMessage(pageUrl || startUrl, inventory, guesses.map((s) => s.label), advice));
  }
  return finish(data, mapped, usage);
}

module.exports = { generateWebTest, toSteps, describeInventory, guessesOnStartPage, mismatchMessage, StartPageMismatch, ELEMENT_ACTIONS };
