// The apps a Super Admin can connect, what each needs, and how to check it.
//
// Each entry is a Strategy: the same shape (fields + test) with its own way of
// proving the credentials work, and optionally a validate(values) that returns
// a sentence when the form is unusable. Adding an app is adding an entry here; the
// store, routes and Settings UI read the catalog and need no change.
//
// A test makes one harmless, read-only call to the app ("who am I" or "list
// projects"). Nothing is posted, so testing never sends a Slack message or
// creates a Jira issue.
const { isPrivateName, allowPrivateNetwork, HOW_TO_ALLOW } = require('./privateNetwork');
const { signRequest } = require('./awsSigV4');

const TIMEOUT_MS = 10_000;

/**
 * Why `raw` is not an address the server should call, or null when it is fine.
 *
 * The server makes these requests, so an address on its own network would let
 * a connector probe it. Only https to a public host name is accepted. A name
 * that RESOLVES to a private address is not caught here; this stops the
 * obvious cases (localhost, private IP literals).
 *
 * `allowLocal` lifts both rules (http and private hosts) for the one kind of
 * connector whose whole point is a model on this machine or network -- see
 * localAiUrlProblem for who may switch that on.
 *
 * @param {string} raw the URL as typed.
 * @param {{allowLocal?: boolean}} [options]
 * @returns {string|null}
 */
function urlProblem(raw, { allowLocal = false } = {}) {
  let u;
  try {
    u = new URL(String(raw || '').trim());
  } catch {
    return 'Enter a full address, starting with https://';
  }
  if (allowLocal) return u.protocol === 'http:' || u.protocol === 'https:' ? null : 'The address must start with http:// or https://';
  if (u.protocol !== 'https:') return 'The address must start with https://';
  // The same ranges the test runner's browsers refuse -- see ./privateNetwork.
  if (isPrivateName(u.hostname)) return 'That address is on a private network.';
  return null;
}


/**
 * Why a local model's address cannot be used right now, or null. Checked when
 * the connector is saved and again before every call, so turning
 * ALLOW_PRIVATE_NETWORK off disconnects a saved localhost model instead of
 * leaving it callable.
 *
 * @param {string} raw the base URL.
 * @returns {string|null}
 */
const localAiUrlProblem = (raw) => {
  const problem = urlProblem(raw, { allowLocal: allowPrivateNetwork() });
  if (!problem || allowPrivateNetwork()) return problem;
  return `${problem} ${HOW_TO_ALLOW}`;
};

/** The base of a URL field, without a trailing slash. */
const base = (raw) => String(raw).trim().replace(/\/+$/, '');

/**
 * A Jira Cloud site's root, from whatever was pasted as its address. People
 * paste the page they are looking at (a board, an issue, a filter), and the
 * REST API lives only at the root, so everything after the host is dropped.
 *
 * @param {string} raw e.g. "https://team.atlassian.net/jira/software/projects/X/boards/1".
 * @returns {string} e.g. "https://team.atlassian.net".
 */
const jiraSite = (raw) => {
  try {
    return new URL(String(raw).trim()).origin;
  } catch {
    return base(raw);
  }
};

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

/**
 * Why a typed model name cannot be used, or null. It becomes part of the
 * request (Gemini and Bedrock put it in the URL path), so only the characters
 * real model ids use are accepted.
 */
const modelProblem = (model, { slash = true } = {}) =>
  model && !(slash ? /^[\w.:/-]{1,200}$/ : /^[\w.-]{1,100}$/).test(model) ? 'Model: use the model id exactly as the provider lists it.' : null;

/** An optional "Model" field for an AI connector; blank uses the default named. */
const modelField = (fallback, help) => ({
  key: 'model',
  label: 'Model',
  type: 'text',
  placeholder: fallback,
  required: false,
  help: help || `Used when this AI writes tests. Leave blank for ${fallback}.`,
});

/**
 * A connector for a model served on the operator's own hardware through an
 * OpenAI-compatible API. Ollama and LM Studio differ only in name, port and
 * where their model names come from, so they share this one shape rather than
 * two near-identical entries.
 *
 * The model is required: there is no sensible default, only whatever the
 * operator has downloaded. The key is optional, for a server put behind an
 * authenticating proxy; neither app asks for one by default.
 */
function localAiConnector({ id, name, defaultUrl, modelExample, modelHelp }) {
  return {
    id,
    name,
    category: 'AI · local',
    description: `Models running in ${name} on your own hardware, free and private. Can write tests when chosen as the default AI. Needs a self-hosted server with ALLOW_PRIVATE_NETWORK=true for local addresses.`,
    fields: [
      {
        key: 'baseUrl',
        label: 'Server address',
        type: 'url',
        allowLocal: true,
        placeholder: defaultUrl,
        required: true,
        help: `${name}'s OpenAI-compatible address, ending in /v1. ${defaultUrl} when it runs on the same machine as this server.`,
      },
      { ...modelField(modelExample, modelHelp), required: true, placeholder: modelExample },
      { key: 'apiKey', label: 'API key', type: 'secret', required: false, help: 'Only if you put a proxy in front of it that asks for one.' },
    ],
    validate: (v) => localAiUrlProblem(v.baseUrl) || modelProblem(v.model),
    async test(v) {
      // Listing models is read-only, and it also proves the model typed above
      // is one this server actually has.
      const { body } = await call(`${base(v.baseUrl)}/models`, {
        headers: { Accept: 'application/json', ...(v.apiKey ? { Authorization: `Bearer ${v.apiKey}` } : {}) },
      });
      const ids = body && Array.isArray(body.data) ? body.data.map((m) => m.id) : [];
      if (v.model && ids.length && !ids.includes(v.model)) {
        throw new Error(`${name} answered, but has no model "${v.model}". It has: ${ids.slice(0, 8).join(', ')}${ids.length > 8 ? ', …' : ''}.`);
      }
      return `Connected to ${name}. ${ids.length} model${ids.length === 1 ? '' : 's'} available.`;
    },
  };
}

/**
 * Why `raw` is not a usable Google service-account key, or null when it is.
 * Checked on save as well as on test, because sheetsDb parses whatever is
 * stored and a bad paste must not reach it.
 */
function serviceAccountProblem(raw) {
  let key;
  try {
    key = JSON.parse(raw);
  } catch {
    return 'Service account key: paste the whole JSON key file.';
  }
  if (!key || !key.client_email || !key.private_key) {
    return 'Service account key: the JSON has no client_email or private_key. Is it a service-account key?';
  }
  return null;
}

// The first three back features the runner already has (story-to-test
// generation, the Qase push, the Sheets sync). `envVars` names the server
// variables a stored connection takes precedence over, so Settings can say
// where a working credential is coming from. serviceCredentials.js reads them.
const CATALOG = [
  {
    id: 'anthropic',
    name: 'Anthropic Claude',
    category: 'AI',
    description: 'Writes test cases and runnable tests from user stories.',
    envVars: ['ANTHROPIC_API_KEY'],
    fields: [
      {
        key: 'apiKey',
        label: 'API key',
        type: 'secret',
        placeholder: 'sk-ant-api…',
        required: true,
        help: 'Create one at console.anthropic.com → Settings → API keys.',
      },
    ],
    async test(v) {
      // Required here, not at the top: only this test and the generators need the SDK.
      const Anthropic = require('@anthropic-ai/sdk');
      const client = new Anthropic({ apiKey: v.apiKey, maxRetries: 0, timeout: TIMEOUT_MS });
      try {
        // Listing models is free and read-only, and fails the same way a real call would.
        await client.models.list({ limit: 1 });
      } catch (err) {
        if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) {
          throw new Error('Anthropic refused this key.');
        }
        if (err instanceof Anthropic.APIConnectionError) throw new Error('Could not reach Anthropic.');
        throw new Error(`Anthropic answered with an error (${err.status || err.message}).`);
      }
      return 'Key accepted by Anthropic.';
    },
  },
  {
    id: 'qase',
    name: 'Qase',
    category: 'Test management',
    description: 'Pushes generated test cases into your Qase projects.',
    envVars: ['QASE_API_TOKEN'],
    fields: [
      { key: 'apiToken', label: 'API token', type: 'secret', required: true, help: 'In Qase: your avatar → API tokens.' },
    ],
    async test(v) {
      const { body } = await call('https://api.qase.io/v1/project?limit=100', {
        headers: { Token: v.apiToken, Accept: 'application/json' },
      });
      const n = body && body.result && body.result.total;
      return typeof n === 'number' ? `Connected. ${n} project${n === 1 ? '' : 's'} visible.` : 'Connected.';
    },
  },
  {
    id: 'sheets',
    name: 'Google Sheets',
    category: 'Data sync',
    description: "Syncs the app's collections to a spreadsheet, both ways.",
    envVars: ['GOOGLE_SHEET_ID', 'GOOGLE_SERVICE_ACCOUNT_KEY', 'GOOGLE_SERVICE_ACCOUNT_KEY_FILE'],
    fields: [
      {
        key: 'sheetId',
        label: 'Spreadsheet ID',
        type: 'text',
        placeholder: '1AbC…xyz',
        required: true,
        help: 'The long ID in the sheet URL, between /d/ and /edit.',
      },
      {
        key: 'serviceAccountKey',
        label: 'Service account key (JSON)',
        type: 'secret',
        required: true,
        help: 'Paste the service account’s JSON key, and share the sheet with its client_email as an Editor.',
      },
    ],
    validate: (v) => (v.sheetId && !/^[\w-]{20,}$/.test(v.sheetId) ? 'Spreadsheet ID: copy only the ID from the URL.' : serviceAccountProblem(v.serviceAccountKey)),
    async test(v) {
      const { google } = require('googleapis');
      const sheets = google.sheets({
        version: 'v4',
        auth: new google.auth.GoogleAuth({
          credentials: JSON.parse(v.serviceAccountKey),
          scopes: ['https://www.googleapis.com/auth/spreadsheets'],
        }),
      });
      try {
        const res = await sheets.spreadsheets.get({ spreadsheetId: v.sheetId, fields: 'properties.title' }, { timeout: TIMEOUT_MS });
        return `Connected to “${res.data.properties.title}”.`;
      } catch (err) {
        const status = err.code || (err.response && err.response.status);
        if (status === 403) throw new Error('The service account cannot open that sheet. Share it with the key’s client_email as an Editor.');
        if (status === 404) throw new Error('No spreadsheet has that ID.');
        throw new Error(`Google refused the request (${err.message}).`);
      }
    },
  },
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
      const { body } = await call(`${jiraSite(v.siteUrl)}/rest/api/3/myself`, {
        headers: { Authorization: basic(v.email, v.apiToken), Accept: 'application/json' },
      });
      // A web page instead of an account means the address is not a Jira
      // Cloud site; passing the test on it would only defer the failure.
      if (!body || !body.accountId) throw new Error('That address did not answer as a Jira Cloud site. Use the site root, e.g. https://your-team.atlassian.net.');
      return `Signed in as ${body.displayName || v.email}.`;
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
  {
    id: 'openai',
    name: 'OpenAI ChatGPT',
    category: 'AI',
    description: 'GPT models from OpenAI. Can write tests when chosen as the default AI.',
    fields: [
      { key: 'apiKey', label: 'API key', type: 'secret', placeholder: 'sk-…', required: true, help: 'Create one at platform.openai.com → API keys.' },
      { key: 'organization', label: 'Organization ID', type: 'text', placeholder: 'org-…', required: false, help: 'Only if the key belongs to more than one organization.' },
      modelField('gpt-5-mini'),
    ],
    validate: (v) => (v.organization && !/^org-[\w-]+$/.test(v.organization) ? 'Organization ID starts with org-.' : modelProblem(v.model)),
    async test(v) {
      // Listing models is free and read-only; nothing is generated or billed.
      const headers = { Authorization: `Bearer ${v.apiKey}`, Accept: 'application/json' };
      if (v.organization) headers['OpenAI-Organization'] = v.organization;
      const { body } = await call('https://api.openai.com/v1/models', { headers });
      const n = body && Array.isArray(body.data) ? body.data.length : null;
      return n == null ? 'Key accepted by OpenAI.' : `Key accepted by OpenAI. ${n} models available.`;
    },
  },
  {
    id: 'bedrock',
    name: 'Amazon Bedrock (Kiro)',
    category: 'AI',
    // Kiro itself has no API; Bedrock is the AWS service its models run on, and the closest thing to connect.
    description: 'Claude and other models through your AWS account, the service Kiro runs on. Can write tests when chosen as the default AI.',
    fields: [
      { key: 'accessKeyId', label: 'Access key ID', type: 'text', placeholder: 'AKIA…', required: true, help: 'An IAM user or role key allowed bedrock:ListFoundationModels and bedrock:InvokeModel.' },
      { key: 'secretAccessKey', label: 'Secret access key', type: 'secret', required: true },
      { key: 'region', label: 'Region', type: 'text', placeholder: 'us-east-1', required: true, help: 'A region where Bedrock model access is enabled.' },
      { key: 'sessionToken', label: 'Session token', type: 'secret', required: false, help: 'Only for temporary (ASIA…) credentials.' },
      modelField('us.anthropic.claude-…', 'Required for writing tests: a model or inference profile id enabled in your Bedrock console.'),
    ],
    validate(v) {
      if (v.accessKeyId && !/^(AKIA|ASIA)[A-Z0-9]{16}$/.test(v.accessKeyId)) return 'Access key ID: 20 characters, starting AKIA or ASIA.';
      // Checked strictly: the region becomes part of the host the server calls.
      if (v.region && !/^[a-z]{2}(-gov)?-[a-z]+-\d$/.test(v.region)) return 'Region: an AWS region code such as us-east-1.';
      return modelProblem(v.model);
    },
    async test(v) {
      const url = `https://bedrock.${v.region}.amazonaws.com/foundation-models`;
      const headers = signRequest({ url, region: v.region, service: 'bedrock', credentials: v });
      const { body } = await call(url, { headers: { ...headers, Accept: 'application/json' } });
      const n = body && Array.isArray(body.modelSummaries) ? body.modelSummaries.length : null;
      return n == null ? `Connected to Bedrock in ${v.region}.` : `Connected to Bedrock in ${v.region}. ${n} models listed.`;
    },
  },
  {
    id: 'gemini',
    name: 'Google Gemini',
    category: 'AI · free tier',
    description: 'Gemini models from Google. Free API key with daily limits. Can write tests when chosen as the default AI.',
    fields: [
      { key: 'apiKey', label: 'API key', type: 'secret', placeholder: 'AIza…', required: true, help: 'Free at aistudio.google.com → Get API key.' },
      modelField('gemini-2.5-flash'),
    ],
    validate: (v) => modelProblem(v.model, { slash: false }),
    async test(v) {
      try {
        // Listing models is free and read-only.
        const { body } = await call('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000', {
          headers: { 'x-goog-api-key': v.apiKey, Accept: 'application/json' },
        });
        const n = body && Array.isArray(body.models) ? body.models.length : null;
        return n == null ? 'Key accepted by Google.' : `Key accepted by Google. ${n} models available.`;
      } catch (err) {
        // Google answers a bad key with 400, not 401.
        if (/HTTP 400/.test(err.message)) throw new Error('Google refused this key.');
        throw err;
      }
    },
  },
  {
    id: 'groq',
    name: 'Groq',
    category: 'AI · free tier',
    description: 'Fast open models (Llama, Qwen and others). Free API key with rate limits. Can write tests when chosen as the default AI.',
    fields: [
      { key: 'apiKey', label: 'API key', type: 'secret', placeholder: 'gsk_…', required: true, help: 'Free at console.groq.com → API Keys.' },
      modelField('openai/gpt-oss-120b'),
    ],
    validate: (v) => modelProblem(v.model),
    async test(v) {
      const { body } = await call('https://api.groq.com/openai/v1/models', {
        headers: { Authorization: `Bearer ${v.apiKey}`, Accept: 'application/json' },
      });
      const n = body && Array.isArray(body.data) ? body.data.length : null;
      return n == null ? 'Key accepted by Groq.' : `Key accepted by Groq. ${n} models available.`;
    },
  },
  localAiConnector({
    id: 'ollama',
    name: 'Ollama',
    defaultUrl: 'http://localhost:11434/v1',
    modelExample: 'qwen2.5-coder:14b',
    modelHelp: 'A model you have pulled, exactly as `ollama list` shows it.',
  }),
  localAiConnector({
    id: 'lmstudio',
    name: 'LM Studio',
    defaultUrl: 'http://localhost:1234/v1',
    modelExample: 'qwen2.5-coder-14b-instruct',
    modelHelp: 'A downloaded model, exactly as LM Studio\'s Developer tab lists it.',
  }),
  {
    id: 'msteams',
    name: 'Microsoft Teams',
    category: 'Notifications',
    description: 'Post run results to a Teams channel.',
    fields: [
      {
        key: 'webhookUrl',
        label: 'Workflow webhook URL',
        type: 'secret',
        placeholder: 'https://…logic.azure.com/… or https://…webhook.office.com/…',
        required: true,
        help: 'In the Teams channel: ⋯ → Workflows → "Post to a channel when a webhook request is received", then copy its URL.',
      },
    ],
    // Secret, not url: the address itself is the credential, as anyone holding
    // it can post to the channel. So its shape is checked here instead.
    validate(v) {
      const problem = urlProblem(v.webhookUrl);
      if (problem) return `Workflow webhook URL: ${problem}`;
      const host = new URL(v.webhookUrl).hostname.toLowerCase();
      const teamsHost = ['.logic.azure.com', '.webhook.office.com', '.powerplatform.com', '.powerautomate.com'].some((h) => host.endsWith(h));
      return teamsHost ? null : 'Workflow webhook URL: that is not a Teams workflow or webhook address.';
    },
    async test() {
      // A Teams webhook has no read-only call: anything sent to it is posted to
      // the channel. Testing never posts, so validate() is the whole check.
      return 'The address is a valid Teams webhook. It is not called, so nothing is posted; the first run result confirms delivery.';
    },
  },
  {
    id: 'ringcentral',
    name: 'RingCentral',
    category: 'Notifications',
    description: 'Send run results to RingCentral team chats.',
    fields: [
      { key: 'clientId', label: 'Client ID', type: 'text', required: true, help: 'From your app in the RingCentral developer console.' },
      { key: 'clientSecret', label: 'Client secret', type: 'secret', required: true },
      { key: 'jwt', label: 'JWT credential', type: 'secret', required: true, help: 'Developer console → Credentials → JWT. The app needs JWT auth enabled.' },
      {
        key: 'serverUrl',
        label: 'Server',
        type: 'url',
        placeholder: 'https://platform.ringcentral.com',
        required: false,
        help: 'Leave blank for production; https://platform.devtest.ringcentral.com for the sandbox.',
      },
    ],
    // The client secret is sent to this address, so only RingCentral's own hosts are accepted.
    validate: (v) =>
      v.serverUrl && !/\.ringcentral\.com$/i.test(new URL(v.serverUrl).hostname) ? 'Server: use a ringcentral.com address.' : null,
    async test(v) {
      const server = base(v.serverUrl || 'https://platform.ringcentral.com');
      // Exchanging the JWT for a token proves all three credentials and changes nothing.
      let res;
      try {
        res = await fetch(`${server}/restapi/oauth/token`, {
          method: 'POST',
          redirect: 'manual',
          signal: AbortSignal.timeout(TIMEOUT_MS),
          headers: { Authorization: basic(v.clientId, v.clientSecret), 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: v.jwt }),
        });
      } catch (err) {
        if (err.name === 'TimeoutError') throw new Error('RingCentral did not answer within 10 seconds.');
        throw new Error(`Could not reach RingCentral (${err.cause?.code || err.message}).`);
      }
      const token = await res.json().catch(() => null);
      // OAuth failures come back as 400/401 with a reason worth showing.
      if (!res.ok || !token || !token.access_token) {
        throw new Error(`RingCentral refused these credentials (${(token && (token.error_description || token.error)) || `HTTP ${res.status}`}).`);
      }
      const { body } = await call(`${server}/restapi/v1.0/account/~/extension/~`, {
        headers: { Authorization: `Bearer ${token.access_token}`, Accept: 'application/json' },
      });
      return `Signed in as ${(body && body.name) || 'your RingCentral user'}.`;
    },
  },
];

/** The catalog as the browser may see it: no test or validate functions. */
const publicCatalog = () =>
  CATALOG.map(({ test, validate, ...entry }) => entry);

const byId = (id) => CATALOG.find((c) => c.id === id) || null;

module.exports = { CATALOG, publicCatalog, byId, urlProblem, jiraSite, localAiUrlProblem };
