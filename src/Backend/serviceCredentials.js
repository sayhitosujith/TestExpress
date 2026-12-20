// Where the runner's own services (Claude, Qase, Google Sheets) get their
// credentials.
//
// For Claude and Qase a request made by a signed-in account uses, in order:
// the account's own key, its company's key (the owner of the team it belongs
// to), then the server default -- a connection a Super Admin saved in Settings
// → Connectors, else the server's env vars. Sheets and the other AI providers
// (OpenAI, Gemini, Groq, Bedrock) have only the server default.
//
// The server default is read synchronously by every caller, so its decrypted
// values are held in memory: loaded at boot and reloaded whenever it is saved
// or removed through /api/connectors. A second backend instance only sees
// another instance's change after its own next refresh() -- fine for the one
// instance this app runs on; call refresh() on a timer if that ever changes.
//
// Personal and company keys are looked up per request instead (they change
// per caller, so caching them all would be a cache of every customer's
// secrets) and put in an AsyncLocalStorage scope by withAccountCredentials().
// anthropicKey() and qaseToken() read that scope first, which is what lets the
// code that calls Claude or Qase stay unaware of whose key it is using.
const fs = require('fs');
const path = require('path');
const { AsyncLocalStorage } = require('async_hooks');
const connectors = require('./connectorsDb');
const teamDb = require('./teamDb');

// Every service whose server default is cached here: the runner's own three,
// and the AI providers tests can be written with (see ai/choice.js).
const SERVICE_IDS = ['anthropic', 'qase', 'sheets', 'openai', 'gemini', 'groq', 'bedrock', 'ollama', 'lmstudio'];

/** The services an account may bring its own key for, and the field that holds it. */
const ACCOUNT_SERVICES = { anthropic: 'apiKey', qase: 'apiToken' };

const ENV_KEYS = { anthropic: 'ANTHROPIC_API_KEY', qase: 'QASE_API_TOKEN' };

/** id -> the stored, decrypted server default, or null when nothing usable is saved. */
const stored = new Map();

/** Per request: id -> the account's or company's credentials. */
const scope = new AsyncLocalStorage();

/**
 * Reloads every service's stored server default. Never throws: a database
 * outage at boot leaves the env vars in charge rather than taking the server down.
 *
 * @returns {Promise<void>}
 */
async function refresh() {
  if (!connectors.isStorageConfigured()) return;
  await Promise.all(
    SERVICE_IDS.map(async (id) => {
      try {
        stored.set(id, await connectors.plainCredentials(id));
      } catch (err) {
        console.warn(`[connectors] could not load ${id}: ${err.message}`);
      }
    }),
  );
}

// The shape a real key has. A stored connection was tested against the provider
// when it was saved; an env var never was, so a placeholder left in .env used to
// count as "connected", win Automatic over a working Groq key, and fail every
// call with "key rejected".
const ENV_KEY_SHAPE = { anthropic: /^sk-ant-/ };
const warnedShape = new Set();

/** An env var key, or '' when it is missing or cannot be a key for `id`. */
const envKey = (id) => {
  const value = (process.env[ENV_KEYS[id]] || '').trim();
  const shape = ENV_KEY_SHAPE[id];
  if (value && shape && !shape.test(value)) {
    if (!warnedShape.has(id)) {
      warnedShape.add(id);
      console.warn(`[connectors] ${ENV_KEYS[id]} is set but is not a valid key (expected ${shape.source.replace('^', '')}…); ignoring it.`);
    }
    return '';
  }
  return value;
};

/** The server default's key for an account service, or ''. */
const defaultKey = (id) => (stored.get(id) || {})[ACCOUNT_SERVICES[id]] || envKey(id);

/** The key in force for this request: the scoped one if any, else the server default. */
const keyInScope = (id) => {
  const scoped = (scope.getStore() || {})[id];
  return (scoped && scoped[ACCOUNT_SERVICES[id]]) || defaultKey(id);
};

/**
 * A service's server-default credentials (the Super Admin's connection, or for
 * Anthropic the env var), or null. Never the caller's own or company key.
 *
 * @param {string} id
 * @returns {object|null}
 */
function serverCredentials(id) {
  if (id === 'anthropic') {
    const apiKey = defaultKey('anthropic');
    return apiKey ? { ...(stored.get('anthropic') || {}), apiKey } : null;
  }
  return stored.get(id) || null;
}

/** The Anthropic API key, or '' when there is none. */
const anthropicKey = () => keyInScope('anthropic');

/** The Qase API token, or '' when there is none. */
const qaseToken = () => keyInScope('qase');

/**
 * Which key an account would use for a service, and the credentials when that
 * is its own or its company's.
 *
 * A stored key that cannot be read (CONNECTOR_SECRET_KEY changed) is skipped
 * like a missing one, so the caller falls back rather than failing.
 *
 * @param {string} email the account; empty for an anonymous caller.
 * @param {'anthropic'|'qase'} id
 * @returns {Promise<{source: 'personal'|'company'|'default'|'none', creds: object|null, companyOwner: string|null}>}
 */
async function resolveFor(email, id) {
  const field = ACCOUNT_SERVICES[id];
  const usable = (creds) => Boolean(creds && creds[field]);
  let companyOwner = null;
  if (email && connectors.isStorageConfigured()) {
    const mine = await connectors.plainCredentials(id, email);
    if (usable(mine)) return { source: 'personal', creds: mine, companyOwner };
    const team = await teamDb.teamOf(email);
    companyOwner = (team && team.ownerEmail) || null;
    if (companyOwner) {
      const company = await connectors.plainCredentials(id, companyOwner);
      if (usable(company)) return { source: 'company', creds: company, companyOwner };
    }
  }
  return { source: defaultKey(id) ? 'default' : 'none', creds: null, companyOwner };
}

/**
 * Middleware: runs the rest of the request with the caller's own or company
 * key for `id` in scope, when they have one. Mount after authenticate; without
 * a signed-in account it changes nothing and the server default applies.
 *
 * A lookup failure (database down) falls back to the server default rather
 * than failing a request that the default may well be able to serve.
 *
 * @param {'anthropic'|'qase'} id
 */
function withAccountCredentials(id) {
  return async (req, res, next) => {
    let creds = null;
    try {
      ({ creds } = await resolveFor(req.account && req.account.email, id));
    } catch (err) {
      console.warn(`[connectors] could not look up the caller's ${id} key: ${err.message}`);
    }
    if (!creds) return next();
    // Merged, so a request scoped for both Claude and Qase keeps both.
    scope.run({ ...(scope.getStore() || {}), [id]: creds }, next);
  };
}

/**
 * The Sheets target and how to authenticate to it, or null when it is not set up.
 *
 * Saved connections carry the key inline. The env path keeps its two forms; a
 * relative key file resolves against this directory, as it always has, because
 * the server is started from two different working directories.
 *
 * @returns {{sheetId: string, credentials?: object, keyFile?: string}|null}
 */
function sheets() {
  const s = stored.get('sheets');
  // The key was checked when it was saved (connectorCatalog validate), so it parses.
  if (s && s.sheetId && s.serviceAccountKey) return { sheetId: s.sheetId, credentials: JSON.parse(s.serviceAccountKey) };

  const sheetId = process.env.GOOGLE_SHEET_ID;
  const inline = process.env.GOOGLE_SERVICE_ACCOUNT_KEY;
  const file = process.env.GOOGLE_SERVICE_ACCOUNT_KEY_FILE;
  if (!sheetId) return null;
  if (inline) return { sheetId, credentials: JSON.parse(inline) };
  if (file) {
    const keyFile = path.isAbsolute(file) ? file : path.join(__dirname, file);
    // A key file named in .env but missing from disk is the usual half-done
    // state; reporting it as unconfigured surfaces the setup steps instead of an
    // ENOENT from inside googleapis.
    return fs.existsSync(keyFile) ? { sheetId, keyFile } : null;
  }
  return null;
}

module.exports = {
  SERVICE_IDS,
  ACCOUNT_SERVICES,
  refresh,
  anthropicKey,
  qaseToken,
  resolveFor,
  serverCredentials,
  withAccountCredentials,
  sheets,
};
