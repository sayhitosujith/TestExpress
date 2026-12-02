// The apps a Super Admin can connect, what each needs, and how to check it.
//
// Each entry is a Strategy: the same shape (fields + test) with its own way of
// proving the credentials work. Adding an app is adding an entry here; the
// store, routes and Settings UI read the catalog and need no change.
//
// A test makes one harmless, read-only call to the app ("who am I" or "list
// projects"). Nothing is posted, so testing never sends a Slack message or
// creates a Jira issue.
const net = require('net');

const TIMEOUT_MS = 10_000;

/**
 * Why `raw` is not an address the server should call, or null when it is fine.
 *
 * The server makes these requests, so an address on its own network would let
 * a connector probe it. Only https to a public host name is accepted. A name
 * that RESOLVES to a private address is not caught here; this stops the
 * obvious cases (localhost, private IP literals).
 *
 * @param {string} raw the URL as typed.
 * @returns {string|null}
 */
function urlProblem(raw) {
  let u;
  try {
    u = new URL(String(raw || '').trim());
  } catch {
    return 'Enter a full address, starting with https://';
  }
  if (u.protocol !== 'https:') return 'The address must start with https://';
  const host = u.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) {
    return 'That address is on a private network.';
  }
  if (net.isIP(host)) {
    const v4 = host.split('.').map(Number);
    const privateV4 =
      net.isIPv4(host) &&
      (v4[0] === 10 || v4[0] === 127 || v4[0] === 0 || (v4[0] === 169 && v4[1] === 254) ||
        (v4[0] === 172 && v4[1] >= 16 && v4[1] <= 31) || (v4[0] === 192 && v4[1] === 168));
    const privateV6 = net.isIPv6(host) && (host === '::1' || /^f[cd]/.test(host) || host.startsWith('fe80'));
    if (privateV4 || privateV6) return 'That address is on a private network.';
  }
  return null;
}

/** The base of a URL field, without a trailing slash. */
const base = (raw) => String(raw).trim().replace(/\/+$/, '');

const basic = (user, secret) => 'Basic ' + Buffer.from(`${user}:${secret}`).toString('base64');

/**
 * Makes a request with a timeout and turns the common failures into sentences.
 *
 * @returns {Promise<{res: Response, body: any}>}
 */
async function call(url, init = {}) {
  let res;
  try {
    res = await fetch(url, { ...init, redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (err) {
    if (err.name === 'TimeoutError') throw new Error('The app did not answer within 10 seconds.');
    throw new Error(`Could not reach the app (${err.cause?.code || err.message}).`);
  }
  if (res.status >= 300 && res.status < 400) throw new Error('The app redirected the request. Check the address.');
  const text = await res.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  if (res.status === 401 || res.status === 403) throw new Error('The app refused these credentials.');
  if (res.status === 404) throw new Error('Nothing answered at that address. Check it.');
  if (!res.ok) throw new Error(`The app answered with an error (HTTP ${res.status}).`);
  return { res, body };
}

const CATALOG = [
  {
    id: 'jira',
    name: 'Jira',
    category: 'Issue tracking',
    description: 'Read stories and file defects in Jira Cloud.',
    fields: [
      { key: 'siteUrl', label: 'Site address', type: 'url', placeholder: 'https://your-team.atlassian.net', required: true },
      { key: 'email', label: 'Account email', type: 'text', placeholder: 'you@company.com', required: true },
      {
        key: 'apiToken',
        label: 'API token',
        type: 'secret',
        required: true,
        help: 'Create one at id.atlassian.com → Security → API tokens.',
      },
    ],
    async test(v) {
      const { body } = await call(`${base(v.siteUrl)}/rest/api/3/myself`, {
        headers: { Authorization: basic(v.email, v.apiToken), Accept: 'application/json' },
      });
      return `Signed in as ${(body && body.displayName) || v.email}.`;
    },
  },
  {
    id: 'slack',
    name: 'Slack',
    category: 'Notifications',
    description: 'Post run results to a Slack channel.',
    fields: [
      { key: 'botToken', label: 'Bot token', type: 'secret', placeholder: 'xoxb-…', required: true, help: 'From your Slack app → OAuth & Permissions.' },
      { key: 'channel', label: 'Default channel', type: 'text', placeholder: '#qa-alerts', required: false },
    ],
    async test(v) {
      const { body } = await call('https://slack.com/api/auth.test', {
        method: 'POST',
        headers: { Authorization: `Bearer ${v.botToken}` },
      });
      // Slack answers 200 with ok:false for a bad token.
      if (!body || !body.ok) throw new Error(`Slack refused the token (${(body && body.error) || 'unknown error'}).`);
      return `Connected to ${body.team} as ${body.user}.`;
    },
  },
  {
    id: 'github',
    name: 'GitHub',
    category: 'Source control',
    description: 'Commit generated specs and trigger workflows.',
    fields: [
      { key: 'token', label: 'Personal access token', type: 'secret', required: true, help: 'A fine-grained token with access to the repository.' },
      { key: 'repo', label: 'Repository', type: 'text', placeholder: 'your-org/your-repo', required: false },
    ],
    async test(v) {
      const headers = {
        Authorization: `Bearer ${v.token}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'TestExpress',
      };
      const { body } = await call('https://api.github.com/user', { headers });
      if (v.repo) {
        if (!/^[\w.-]+\/[\w.-]+$/.test(v.repo)) throw new Error('Repository must look like owner/name.');
        await call(`https://api.github.com/repos/${v.repo}`, { headers });
        return `Signed in as ${body.login}, with access to ${v.repo}.`;
      }
      return `Signed in as ${body.login}.`;
    },
  },
  {
    id: 'testrail',
    name: 'TestRail',
    category: 'Test management',
    description: 'Push test cases and results to TestRail.',
    fields: [
      { key: 'url', label: 'TestRail address', type: 'url', placeholder: 'https://your-team.testrail.io', required: true },
      { key: 'username', label: 'Username', type: 'text', placeholder: 'you@company.com', required: true },
      { key: 'apiKey', label: 'API key', type: 'secret', required: true, help: 'From My Settings → API Keys in TestRail.' },
    ],
    async test(v) {
      const { body } = await call(`${base(v.url)}/index.php?/api/v2/get_projects`, {
        headers: { Authorization: basic(v.username, v.apiKey), 'Content-Type': 'application/json' },
      });
      const n = Array.isArray(body) ? body.length : Array.isArray(body && body.projects) ? body.projects.length : null;
      return n == null ? 'Connected.' : `Connected. ${n} project${n === 1 ? '' : 's'} visible.`;
    },
  },
];

/** The catalog as the browser may see it: no test functions. */
const publicCatalog = () =>
  CATALOG.map(({ test, ...entry }) => entry);

const byId = (id) => CATALOG.find((c) => c.id === id) || null;

module.exports = { CATALOG, publicCatalog, byId, urlProblem };
