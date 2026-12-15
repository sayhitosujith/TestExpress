// What the story generators and their routes share: the AI call, the
// middleware that picks the AI, and the HTTP answers for its failures.
//
// Web, API and mobile tests are written from different prompts into different
// step shapes, but how the AI is asked (ai/choice.js picks the provider and the
// key) and what a broken key looks like to the browser are the same for all
// three. Kept here once: the 401-means-sign-out trap below was found in one
// route, and a second copy is where it would come back.
const { isConfigured: claudeConfigured } = require('../storyToCases');
const { withAccountCredentials } = require('../serviceCredentials');
const { askForJson, requireAi, SETUP } = require('../ai/choice');
const { ANTHROPIC_MODEL } = require('../ai/providers');

const CLAUDE_SETUP = [
  'Create a key at https://console.anthropic.com/settings/keys (it starts with sk-ant-api).',
  'Connect it as your own key in Settings → API tokens → MCP servers → Anthropic Claude.',
  'A team owner\'s key is used by the whole team; a Super Admin can also set a default for everyone there,',
  'or set ANTHROPIC_API_KEY in src/Backend/.env (or on the host) and restart the backend.',
];

function checkClaude(req, res, next) {
  if (claudeConfigured()) return next();
  res.status(501).json({
    error: 'This needs the Claude API, and no key is connected for you, your team or the server',
    setup: CLAUDE_SETUP,
  });
}

/**
 * Middleware for the one feature that is still Claude-only (Qase case
 * generation, storyToCases.js): puts the caller's own or company Anthropic key
 * in scope, then answers 501 with setup steps when there is no key at all.
 * Test generation uses requireAi instead, which accepts any connected AI.
 */
const requireClaude = [withAccountCredentials('anthropic'), checkClaude];

/**
 * Answers a failed generation.
 *
 * The AI refusing the key (the caller's, their company's or the server's) is a
 * key problem, not a session one, so it must never reach the browser as a 401:
 * src/api/authToken.js reads any 401 as "your session has ended" and signs the
 * user out.
 *
 * @param {import('express').Response} res
 * @param {Error & {status?: number, providerName?: string}} err
 */
function sendGenerationError(res, err) {
  console.error('story generation failed:', err.message);
  const who = err.providerName || 'Claude API';
  if (err.status === 401 || err.status === 403) {
    res.status(503).json({ error: `The ${who} key in use was rejected (check yours, your team's or the server's in Settings → MCP servers)`, setup: SETUP });
    return;
  }
  res.status(err.status === 429 ? 429 : 502).json({ error: err.message });
}

module.exports = { askForJson, requireAi, requireClaude, sendGenerationError, MODEL: ANTHROPIC_MODEL };
