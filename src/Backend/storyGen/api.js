// User story -> API test: REST steps in the shape ../../testrunner/apiStep.js
// defines, which the recorder runs through the backend proxy and the exporter
// writes as Playwright request calls.
//
// The grounding is an OpenAPI/Swagger document when one is given. It goes to
// the model as text — JSON or YAML, both of which it reads — rather than through
// a parser this backend would have to carry for one feature. What is checked
// afterwards is cheap and format-agnostic: every path the spec declares is
// pulled out by pattern, and a generated step whose path is not among them is
// marked `unverified`, exactly as a guessed web selector is.

const { METHODS, ASSERT_TYPES, OPS, normalize } = require('../../testrunner/apiStep');
const { askForJson } = require('./claude');
const { finish, mapSteps, testSchema } = require('./common');

/** ~100k tokens. A spec larger than this should be trimmed to the endpoints the story touches. */
const MAX_SPEC_CHARS = 400000;

const SCHEMA = testSchema({
  method: { type: 'string', enum: METHODS },
  url: { type: 'string', description: 'Path such as "/api/users/{{userId}}", or an absolute URL when a base URL is given.' },
  headers: {
    type: 'array',
    items: {
      type: 'object',
      properties: { name: { type: 'string' }, value: { type: 'string' } },
      required: ['name', 'value'],
      additionalProperties: false,
    },
  },
  body: { type: 'string', description: 'Raw request body (usually JSON text). "" for GET/HEAD or no body.' },
  asserts: {
    type: 'array',
    items: {
      type: 'object',
      properties: {
        type: { type: 'string', enum: ASSERT_TYPES.map((t) => t.id) },
        path: { type: 'string', description: 'For jsonPath: e.g. "data.items[0].id". For header: the header name. Otherwise "".' },
        op: { type: 'string', enum: OPS.map((o) => o.id) },
        expected: { type: 'string', description: 'Value to compare with. "" for exists/empty.' },
      },
      required: ['type', 'path', 'op', 'expected'],
      additionalProperties: false,
    },
  },
  extract: {
    type: 'array',
    items: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Variable name later steps use as {{name}}.' },
        from: { type: 'string', enum: ['json', 'header', 'status', 'body'] },
        path: { type: 'string', description: 'For json: the field path. For header: the header name. Otherwise "".' },
      },
      required: ['name', 'from', 'path'],
      additionalProperties: false,
    },
  },
  label: { type: 'string', description: 'What the call does, e.g. "Sign in", "Create order".' },
});

const SYSTEM = `You turn a user story into ONE automated API test for TestExpress: a sequence of HTTP requests, each with checks on its response. The steps are run for real and exported as Playwright request code, so every request must be executable as written.

Endpoints:
- When an OpenAPI/Swagger document is given, use only operations it declares: its paths, methods, required fields and response codes. Fill path parameters with real values or {{variables}} extracted earlier.
- When none is given, infer endpoints from the story and keep them conventional.
- When a base URL is given, write absolute URLs starting with it; otherwise write paths.

Steps:
- Write the main success flow the acceptance criteria describe, in order. If later calls need something an earlier one returns (a token, an id), extract it ("extract": name + where from) and use it as {{name}} in later URLs, headers or bodies.
- Every request asserts at least its status code, plus the response fields the story promises.
- Headers as name/value pairs; include Content-Type for JSON bodies and Authorization when the API needs it.
- Use concrete values the story gives; otherwise realistic sample values. Only use {{name}} for values extracted by an earlier step.

Everything this one test does not cover goes in coverageNotes: error responses, validation, auth failures, edge cases, and anything the story or spec leaves unclear. Do not pad it.`;

/**
 * Every path an OpenAPI/Swagger document declares, from its raw text.
 *
 * Matches the two ways a path key is written: `"/users/{id}": {` in JSON and
 * `  /users/{id}:` on a line of its own in YAML. A pattern rather than a parser
 * so YAML needs no dependency; a stray non-path key that happens to start with
 * "/" only makes the check more lenient, never wrongly strict.
 *
 * @param {string} text the document.
 * @returns {string[]} path templates, e.g. ["/users", "/users/{id}"].
 */
function specPaths(text) {
  const out = new Set();
  const src = String(text || '');
  for (const m of src.matchAll(/"(\/[^"\s]*)"\s*:\s*\{/g)) out.add(m[1]);
  for (const m of src.matchAll(/^[ \t]+['"]?(\/[^\s'":]*)['"]?[ \t]*:[ \t]*$/gm)) out.add(m[1]);
  return [...out];
}

/**
 * Whether a request URL is one of the spec's paths.
 *
 * Matched against the end of the URL's path, so a server base ("/api/v1") in
 * front still counts, and with {{variables}} standing in for path parameters.
 */
function declared(url, templates) {
  let path = String(url || '').replace(/\{\{[^}]+\}\}/g, 'x');
  try {
    path = new URL(path, 'http://x').pathname;
  } catch {
    return false;
  }
  path = path.replace(/\/+$/, '') || '/';
  return templates.some((t) => {
    const body = t
      .replace(/\/+$/, '')
      .split(/\{[^}]+\}/)
      .map((s) => s.replace(/[.*+?^$()|[\]\\]/g, '\\$&'))
      .join('[^/]+');
    return new RegExp(`(^|/)${body.replace(/^\//, '')}$`).test(path.replace(/^\//, '')) || (t === '/' && path === '/');
  });
}

function buildPrompt({ story, baseUrl, specText }) {
  const parts = ['# User story', story.trim()];
  if (baseUrl) parts.push('', `# Base URL: ${baseUrl}`);
  if (specText) parts.push('', '# OpenAPI document', '```', specText, '```');
  else parts.push('', 'No OpenAPI document is available: infer the endpoints from the story.');
  return parts.join('\n');
}

/**
 * The model's requests, as API steps.
 *
 * @param {object[]} raw steps as the schema returns them.
 * @param {string[]|null} templates the spec's paths, or null without a spec —
 *   in which case every endpoint is a guess.
 * @returns {{steps: object[], unverified: number, dropped: string[]}}
 */
function toApiSteps(raw, templates) {
  return mapSteps(raw, (r) => {
    if (!r.url) return { drop: `${r.method || 'request'} with no URL` };
    const step = normalize({
      method: r.method,
      url: r.url,
      headersText: (r.headers || []).filter((h) => h.name).map((h) => `${h.name}: ${h.value}`).join('\n'),
      body: r.body,
      asserts: r.asserts,
      extract: r.extract,
    });
    if (r.label) step.label = r.label;
    if (!templates || !declared(r.url, templates)) step.unverified = true;
    return { step };
  });
}

/**
 * Generates one API test from a story.
 *
 * @param {{story: string, baseUrl?: string, specText?: string}} input
 */
async function generateApiTest({ story, baseUrl, specText }) {
  if (!story || !story.trim()) throw new Error('story is required');
  const templates = specText ? specPaths(specText) : null;
  const { data, usage } = await askForJson({ system: SYSTEM, schema: SCHEMA, prompt: buildPrompt({ story, baseUrl, specText }) });
  return Object.assign(finish(data, toApiSteps(data.steps, templates && templates.length ? templates : null), usage), {
    specPaths: templates ? templates.length : 0,
  });
}

module.exports = { generateApiTest, specPaths, declared, toApiSteps, MAX_SPEC_CHARS };
