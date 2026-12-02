// The one Claude call every story generator makes, and the HTTP answers for its
// failures.
//
// Web, API and mobile tests are written from different prompts into different
// step shapes, but how the model is asked (strict JSON schema, refusal check,
// fallback routing) and what a broken key looks like to the browser are the same
// for all three. Kept here once: the 401-means-sign-out trap below was found in
// one route, and a second copy is where it would come back.

const Anthropic = require('@anthropic-ai/sdk');
const { isConfigured } = require('../storyToCases');
const { anthropicKey } = require('../serviceCredentials');

const MODEL = 'claude-opus-5-5';

/**
 * Asks Claude for JSON matching `schema`, and parses it.
 *
 * @param {{system: string, schema: object, prompt: string}} req
 * @returns {Promise<{data: object, usage: {inputTokens: number, outputTokens: number, model: string}}>}
 *   Rejects with the SDK's typed error (carrying `status`) so the route can tell
 *   a bad key from a rate limit.
 */
async function askForJson({ system, schema, prompt }) {
  if (!isConfigured()) throw new Error('ANTHROPIC_API_KEY is not set');
  // Explicit key: it may come from Settings → Connectors rather than the env.
  const client = new Anthropic({ apiKey: anthropicKey() });
  const response = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 16000,
    system,
    // Opus 5.5 defaults to medium; choosing real elements and endpoints from an
    // inventory is the correctness-sensitive work the higher setting is for.
    output_config: { effort: 'high', format: { type: 'json_schema', schema } },
    // A false-positive safety decline on an ordinary login story would leave the
    // user with nothing; let the API re-route it instead.
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    messages: [{ role: 'user', content: prompt }],
  });

  // A decline arrives as HTTP 200; reading content without this check would
  // report it as "0 steps generated".
  if (response.stop_reason === 'refusal') {
    throw new Error(
      `Claude declined this request${response.stop_details?.explanation ? `: ${response.stop_details.explanation}` : '.'}`,
    );
  }
  const text = response.content.find((b) => b.type === 'text')?.text;
  if (!text) throw new Error('Claude returned no text block');
  return {
    data: JSON.parse(text),
    usage: {
      inputTokens: response.usage.input_tokens,
      outputTokens: response.usage.output_tokens,
      model: response.model,
    },
  };
}

const SETUP = [
  'Create a key at https://console.anthropic.com/settings/keys (it starts with sk-ant-api).',
  'A Super Admin connects it in Settings → API tokens → Connectors → Anthropic Claude,',
  'or set ANTHROPIC_API_KEY in src/Backend/.env (or on the host) and restart the backend.',
];

/** Middleware: answers 501 with setup steps when no key is configured at all. */
function requireClaude(req, res, next) {
  if (isConfigured()) return next();
  res.status(501).json({
    error: 'Generating tests needs the Claude API, which is not configured on the server',
    setup: SETUP,
  });
}

/**
 * Answers a failed generation.
 *
 * Anthropic refusing the server's key is the server's misconfiguration, so it
 * must never reach the browser as a 401: src/api/authToken.js reads any 401 as
 * "your session has ended" and signs the user out.
 *
 * @param {import('express').Response} res
 * @param {Error & {status?: number}} err
 */
function sendGenerationError(res, err) {
  console.error('story generation failed:', err.message);
  if (err.status === 401 || err.status === 403) {
    res.status(503).json({ error: 'The Claude API key on the server was rejected', setup: SETUP });
    return;
  }
  res.status(err.status === 429 ? 429 : 502).json({ error: err.message });
}

module.exports = { askForJson, requireClaude, sendGenerationError, MODEL };
