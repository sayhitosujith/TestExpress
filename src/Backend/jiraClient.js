// The Jira Cloud site a Super Admin connected in Settings → MCP servers → Jira.
//
// A narrow client for the two things the Jira test flow does: read one issue
// to write a test from, and add one comment saying how that test did. Nothing
// else is reachable through it, so a signed-in account cannot use the
// organisation's token to edit, move or delete issues.
const connectors = require('./connectorsDb');
const { urlProblem, jiraSite } = require('./connectorCatalog');

const TIMEOUT_MS = 15_000;

// PROJ-123: a project key (a letter, then letters, digits or underscores) and
// an issue number. Checked before the key reaches a URL path.
const ISSUE_KEY = /^[A-Z][A-Z0-9_]+-\d+$/;

const httpError = (status, message) => Object.assign(new Error(message), { status });

/**
 * A typed or pasted key in canonical form, or null. Accepts a browse URL too,
 * because copying the address bar is how most people grab an issue.
 *
 * @param {string} raw e.g. "proj-123" or "https://x.atlassian.net/browse/PROJ-123".
 * @returns {string|null}
 */
function issueKeyOf(raw) {
  const text = String(raw || '').trim();
  const fromUrl = text.match(/\/browse\/([A-Za-z][A-Za-z0-9_]+-\d+)/);
  const key = (fromUrl ? fromUrl[1] : text).toUpperCase();
  return ISSUE_KEY.test(key) ? key : null;
}

/** The stored site and credentials, or a 409 explaining what to set up. */
async function credentials() {
  const c = await connectors.plainCredentials('jira');
  if (!c || !c.siteUrl || !c.email || !c.apiToken) {
    throw httpError(409, 'Jira is not connected. A Super Admin can connect it in Settings → MCP servers.');
  }
  const bad = urlProblem(c.siteUrl);
  if (bad) throw httpError(409, `The Jira site address is not usable: ${bad}`);
  return {
    site: jiraSite(c.siteUrl),
    auth: `Basic ${Buffer.from(`${c.email}:${c.apiToken}`).toString('base64')}`,
  };
}

/** One Jira REST call, with Jira's own error sentence surfaced on failure. */
async function jira(creds, method, path, body) {
  let res;
  try {
    res = await fetch(`${creds.site}${path}`, {
      method,
      headers: {
        Authorization: creds.auth,
        Accept: 'application/json',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    throw httpError(502, `Jira could not be reached (${err.message}).`);
  }
  const data = await res.json().catch(() => null);
  if (res.ok && data) return data;
  if (res.ok) {
    throw httpError(502, 'Jira answered with a web page instead of data. Check that the Jira site address in Settings → MCP servers is the site root, e.g. https://your-team.atlassian.net.');
  }
  if (res.status === 401) throw httpError(502, 'Jira refused the stored credentials. Re-test Jira in Settings → MCP servers.');
  if (res.status === 404) throw httpError(404, 'No such issue, or the connected account cannot see it.');
  const said = (data && ((data.errorMessages || [])[0] || Object.values(data.errors || {})[0])) || res.statusText;
  throw httpError(502, `Jira answered ${res.status}: ${said}`);
}

/**
 * Atlassian Document Format to plain text. Jira Cloud's v3 API returns rich
 * fields as ADF trees; the test generator wants the words, with lists kept as
 * lines so acceptance criteria stay one per line.
 */
function adfToText(node) {
  if (node == null) return '';
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) return node.map(adfToText).join('');
  const inner = () => adfToText(node.content || []);
  switch (node.type) {
    case 'text':
      return node.text || '';
    case 'hardBreak':
      return '\n';
    case 'listItem':
      return `- ${inner().trim()}\n`;
    case 'bulletList':
    case 'orderedList':
      return `${inner()}\n`;
    case 'paragraph':
    case 'heading':
    case 'blockquote':
    case 'codeBlock':
      return `${inner().trim()}\n\n`;
    default:
      return inner();
  }
}

const tidy = (text) => text.replace(/\n{3,}/g, '\n\n').trim();

/**
 * One issue, shaped as the story the test generator reads.
 *
 * Acceptance criteria are a custom field whose id differs per site, so it is
 * found by its display name rather than by a hard-coded customfield_ number.
 *
 * @param {string} rawKey the key or browse URL.
 * @returns {Promise<{key: string, url: string, summary: string, type: string|null,
 *   status: string|null, story: string}>}
 */
async function getIssue(rawKey) {
  const key = issueKeyOf(rawKey);
  if (!key) throw httpError(400, 'That is not a Jira issue key. Use the form PROJ-123.');
  const creds = await credentials();
  const issue = await jira(creds, 'GET', `/rest/api/3/issue/${key}?expand=names`);
  const fields = issue.fields || {};
  const names = issue.names || {};

  const criteria = Object.keys(names)
    .filter((id) => /acceptance\s*criteria/i.test(names[id]) && fields[id])
    .map((id) => tidy(adfToText(fields[id])))
    .filter(Boolean)
    .join('\n');
  const description = tidy(adfToText(fields.description));
  const summary = String(fields.summary || '').trim();

  const story = [summary, description, criteria && `Acceptance criteria:\n${criteria}`].filter(Boolean).join('\n\n');
  if (!story) throw httpError(422, `${key} has no summary or description to write a test from.`);

  return {
    key,
    url: `${creds.site}/browse/${key}`,
    summary,
    type: (fields.issuetype && fields.issuetype.name) || null,
    status: (fields.status && fields.status.name) || null,
    story,
  };
}

/**
 * Adds a comment to an issue. Lines become paragraphs, and an http(s) address
 * inside a line becomes a link, so the pull request can be opened from Jira.
 *
 * @param {string} rawKey the issue.
 * @param {string} text the comment, plain text.
 * @returns {Promise<{id: string, url: string}>}
 */
async function addComment(rawKey, text) {
  const key = issueKeyOf(rawKey);
  if (!key) throw httpError(400, 'That is not a Jira issue key. Use the form PROJ-123.');
  const body = String(text || '').trim();
  if (!body) throw httpError(400, 'The comment is empty.');
  if (body.length > 10_000) throw httpError(400, 'The comment is too long.');

  const paragraph = (line) => ({
    type: 'paragraph',
    content: line
      .split(/(https?:\/\/\S+)/)
      .filter(Boolean)
      .map((part) =>
        /^https?:\/\//.test(part)
          ? { type: 'text', text: part, marks: [{ type: 'link', attrs: { href: part } }] }
          : { type: 'text', text: part },
      ),
  });
  const doc = {
    type: 'doc',
    version: 1,
    content: body
      .split('\n')
      .filter((line) => line.trim())
      .map(paragraph),
  };

  const creds = await credentials();
  const saved = await jira(creds, 'POST', `/rest/api/3/issue/${key}/comment`, { body: doc });
  return { id: saved && saved.id, url: `${creds.site}/browse/${key}?focusedCommentId=${saved && saved.id}` };
}

module.exports = { getIssue, addComment, issueKeyOf, adfToText };
