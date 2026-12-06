// Planner: a story and/or a page -> written test cases (title, priority, steps
// with expected results), the records a tester reviews on Test Cases before
// anything is automated.
//
// Deliberately a different output from ./web.js. The generator writes ONE
// executable test with selectors; the planner writes the list of what ought to
// be tested, in words, so a reviewer can cut it down before any quota is spent
// generating tests for cases nobody wanted.

const { askForJson } = require('./ai');
const { describeInventory } = require('./web');

/** More than this is a test plan nobody reviews; the model is asked to rank instead. */
const MAX_CASES = 12;
const PRIORITIES = ['critical', 'high', 'medium', 'low'];
// A subset of the client's TYPES: the ones a plan written from a story or one
// page can honestly claim. normalizeCase on the client is the final check.
const TYPES = ['functional', 'e2e', 'smoke', 'regression', 'integration', 'security', 'accessibility'];

const SCHEMA = {
  type: 'object',
  properties: {
    cases: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'The behaviour verified, e.g. "Sign-in fails with a wrong password".' },
          priority: { type: 'string', enum: PRIORITIES },
          type: { type: 'string', enum: TYPES },
          tags: { type: 'array', items: { type: 'string' }, description: 'Lowercase, no @.' },
          steps: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                action: { type: 'string', description: 'What the tester does, in words.' },
                expected: { type: 'string', description: 'What should happen. "" only when the step just sets up the next one.' },
                data: { type: 'string', description: 'Values typed or chosen. "" when none.' },
              },
              required: ['action', 'expected', 'data'],
              additionalProperties: false,
            },
          },
        },
        required: ['title', 'priority', 'type', 'tags', 'steps'],
        additionalProperties: false,
      },
    },
    notes: { type: 'string', description: 'Assumptions made and anything the input left unclear. "" if nothing.' },
  },
  required: ['cases', 'notes'],
  additionalProperties: false,
};

const SYSTEM = `You are the test planner for TestExpress. You write manual test cases that a tester reviews before any are automated. You do not write code or selectors.

- Cover the main success path first, then the negative, validation and edge cases that matter most. Rank by risk: the cases a release must not ship without come first and get critical or high priority.
- One behaviour per case. The title states that behaviour.
- Steps are short imperative actions in words a tester follows by hand ("Enter a registered email"). Every case ends with a step whose expected result is the outcome it verifies.
- When a page inventory is given, name controls by the labels and texts it lists; do not invent fields the page does not have.
- Use concrete sample data in data. Keep any {{name}} reference you are given exactly as written.
- Never write more than ${MAX_CASES} cases.`;

const SINGLE = 'Write exactly ONE case: the steps for the case named in the story. Keep its title.';

function buildPrompt({ story, url, inventory, single }) {
  const parts = [];
  if (story) parts.push('# What to test', story.trim());
  if (url) parts.push('', `# Page: ${url}`);
  if (inventory && inventory.elements.length) {
    parts.push('', `# What the page offers ("${inventory.title}")`, describeInventory(inventory));
  } else if (url) {
    parts.push('', 'The page could not be read: plan from the story and the address alone.');
  }
  if (single) parts.push('', SINGLE);
  return parts.join('\n');
}

const trimStep = (s) => ({ action: String(s.action || '').trim(), expected: String(s.expected || '').trim(), data: String(s.data || '').trim() });

/**
 * Plans test cases from a story, a page, or both.
 *
 * @param {{story?: string, url?: string, inventory?: object|null, single?: boolean}} input
 *   `single` asks for the steps of one named case rather than a plan.
 * @returns {Promise<{cases: object[], notes: string, usage: object}>} cases
 *   without a title or without steps are dropped: neither is reviewable.
 */
async function planCases({ story, url, inventory, single }) {
  if (!(story && story.trim()) && !url) throw new Error('story or url is required');
  const { data, usage } = await askForJson({ system: SYSTEM, schema: SCHEMA, prompt: buildPrompt({ story, url, inventory, single }) });
  const cases = (data.cases || [])
    .map((c) => ({
      title: String(c.title || '').trim(),
      priority: PRIORITIES.includes(c.priority) ? c.priority : 'medium',
      type: TYPES.includes(c.type) ? c.type : 'functional',
      tags: (c.tags || []).map((t) => String(t).replace(/^@/, '').trim().toLowerCase()).filter(Boolean),
      steps: (c.steps || []).map(trimStep).filter((s) => s.action || s.expected),
    }))
    .filter((c) => c.title && c.steps.length)
    .slice(0, single ? 1 : MAX_CASES);
  return { cases, notes: data.notes || '', usage };
}

module.exports = { planCases, buildPrompt, MAX_CASES };
