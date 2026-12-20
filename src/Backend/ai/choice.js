// Which AI writes a test for a given request, and with whose key.
//
// In order: the caller's own Claude key, their team owner's, then the server's
// AI -- the provider the Super Admin chose as the default, or, when that one is
// not connected, the first provider that is (in PROVIDERS order). The choice is
// made once per request by requireAi and kept in an AsyncLocalStorage scope, so
// the generators call askForJson without knowing which provider answers.
const { AsyncLocalStorage } = require('async_hooks');
const settingsDb = require('../settingsDb');
const { resolveFor, serverCredentials } = require('../serviceCredentials');
const { PROVIDERS, providerById } = require('./providers');

/** The settings key holding the Super Admin's choice; absent means "first connected". */
const DEFAULT_KEY = 'default_ai_provider';

const scope = new AsyncLocalStorage();

/** Whether stored credentials are enough to call the provider at all; each provider says what that takes. */
const usable = (id, creds) => {
  const provider = providerById(id);
  return !!creds && !!provider && (provider.ready ? provider.ready(creds) : !!creds.apiKey);
};

/** The Super Admin's chosen default provider id, or null for "first connected". */
async function getDefaultProvider() {
  if (!settingsDb.isConfigured()) return null;
  const id = (await settingsDb.getSettings([DEFAULT_KEY]))[DEFAULT_KEY];
  return providerById(id) ? id : null;
}

/**
 * Sets the Super Admin's default provider.
 *
 * @param {string|null} id a provider id, or null for "first connected".
 * @throws {Error} with status 400 for an unknown id.
 */
async function setDefaultProvider(id) {
  if (id && !providerById(id)) throw Object.assign(new Error('Unknown AI provider.'), { status: 400 });
  await settingsDb.putSettings({ [DEFAULT_KEY]: id || null });
}

/** The providers the server itself can call right now, in PROVIDERS order. */
const serverReady = () => PROVIDERS.filter((p) => usable(p.id, serverCredentials(p.id))).map((p) => p.id);

/**
 * The AI a request from `email` would use, or null when none is available.
 *
 * @param {string} [email] the signed-in account; empty for the server's choice alone.
 * @returns {Promise<{provider: object, creds: object, source: 'personal'|'company'|'default'}|null>}
 */
async function resolveAi(email) {
  if (email) {
    const own = await resolveFor(email, 'anthropic');
    if (own.source === 'personal' || own.source === 'company') return { provider: providerById('anthropic'), creds: own.creds, source: own.source };
  }
  // A failed settings read is not a reason to refuse: the fixed order still applies.
  const preferred = await getDefaultProvider().catch(() => null);
  const ready = serverReady();
  const id = ready.includes(preferred) ? preferred : ready[0];
  return id ? { provider: providerById(id), creds: serverCredentials(id), source: 'default' } : null;
}

const SETUP = [
  'A Super Admin connects an AI in Super Admin → Settings → MCP servers (Anthropic Claude, OpenAI ChatGPT, Google Gemini, Groq, Amazon Bedrock, Ollama or LM Studio)',
  'and picks the default there. Gemini and Groq have free keys; Ollama and LM Studio run free models on your own hardware.',
  'You can also add your own Claude key in Settings → MCP servers.',
];

/**
 * Middleware: picks the AI for this request and runs the rest of it with that
 * choice in scope, or answers 501 with setup steps when there is none. Mount
 * after authenticate, or every caller gets the server's choice.
 */
async function requireAi(req, res, next) {
  let choice = null;
  try {
    choice = await resolveAi(req.account && req.account.email);
  } catch (err) {
    console.warn(`[ai] could not choose a provider: ${err.message}`);
  }
  if (!choice) {
    res.status(501).json({ error: 'Writing tests needs an AI, and none is connected for you, your team or the server', setup: SETUP });
    return;
  }
  scope.run({ choice }, next);
}

/**
 * Asks the AI chosen for this request for JSON matching `schema`.
 *
 * @param {{system: string, schema: object, prompt: string}} req
 * @returns {Promise<{data: object, usage: {inputTokens: number, outputTokens: number, model: string}}>}
 *   Rejects with an Error carrying `status` and `providerName`.
 */
async function askForJson(req) {
  const { choice } = scope.getStore() || {};
  if (!choice) throw new Error('No AI was chosen for this request: mount requireAi on the route.');
  try {
    return await choice.provider.ask(choice.creds, req);
  } catch (err) {
    err.providerName = choice.provider.name;
    throw err;
  }
}

module.exports = { resolveAi, requireAi, askForJson, getDefaultProvider, setDefaultProvider, serverReady, SETUP };
