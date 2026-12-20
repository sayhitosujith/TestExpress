// The AI providers a test can be written with, one Strategy each.
//
// Every adapter answers the same question -- "here is a system prompt, a JSON
// schema and a user prompt; give back JSON matching the schema" -- with its own
// API. Adapters take credentials explicitly (never from the environment), so
// which account's key is used is decided once, in choice.js.
//
// A rejected call rejects with an Error carrying the HTTP `status`, so the
// route can tell a bad key (401/403) from a rate limit (429) from an outage.
//
// Each adapter may also define ready(creds): whether stored credentials are
// enough to call it at all. Without one, an API key is what it takes.
const Anthropic = require('@anthropic-ai/sdk');
const { signRequest } = require('../awsSigV4');
const { localAiUrlProblem } = require('../connectorCatalog');

// Writing a test can mean reading a whole page inventory; allow minutes, not seconds.
const TIMEOUT_MS = 5 * 60 * 1000;

const ANTHROPIC_MODEL = 'claude-opus-5-5';

/** For providers with no schema-constrained output: the schema goes in the prompt. */
const schemaInstruction = (schema) =>
  `\n\nReply with one JSON object and nothing else (no prose, no code fences). It must match this JSON Schema:\n${JSON.stringify(schema)}`;

/** Parses a model's JSON reply, tolerating code fences or a sentence around it. */
function parseJson(text, name) {
  const trimmed = String(text || '').trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(trimmed.slice(start, end + 1));
      } catch {
        // Falls through to the error below.
      }
    }
    throw new Error(`${name} did not reply with valid JSON. Try again, or choose another model.`);
  }
}

/** POSTs JSON and returns the parsed reply; a failure carries the HTTP status and the provider's own reason. */
async function postJson(url, headers, body, name) {
  const text = JSON.stringify(body);
  let res;
  try {
    res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers(text) }, body: text, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (err) {
    if (err.name === 'TimeoutError') throw new Error(`${name} did not answer within ${TIMEOUT_MS / 60000} minutes.`);
    throw new Error(`Could not reach ${name} (${err.cause?.code || err.message}).`);
  }
  const reply = await res.json().catch(() => null);
  if (!res.ok) {
    const reason = (reply && ((reply.error && (reply.error.message || reply.error)) || reply.message)) || `HTTP ${res.status}`;
    throw Object.assign(new Error(`${name}: ${typeof reason === 'string' ? reason : JSON.stringify(reason)}`), { status: res.status });
  }
  return reply;
}

const anthropic = {
  id: 'anthropic',
  name: 'Anthropic Claude',
  defaultModel: ANTHROPIC_MODEL,
  async ask({ apiKey }, { system, schema, prompt }) {
    const client = new Anthropic({ apiKey });
    const response = await client.beta.messages.create({
      model: ANTHROPIC_MODEL,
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
      throw new Error(`Claude declined this request${response.stop_details?.explanation ? `: ${response.stop_details.explanation}` : '.'}`);
    }
    const text = response.content.find((b) => b.type === 'text')?.text;
    if (!text) throw new Error('Claude returned no text block');
    return {
      data: JSON.parse(text),
      usage: { inputTokens: response.usage.input_tokens, outputTokens: response.usage.output_tokens, model: response.model },
    };
  },
};

/**
 * OpenAI's Chat Completions shape, which Groq, Ollama and LM Studio also speak.
 *
 * @param {object} spec
 * @param {boolean} spec.jsonSchema whether the API constrains output to a schema;
 *   without it (Groq, across its models) JSON mode is used and the schema goes in the prompt.
 * @param {string} [spec.baseUrl] the fixed API root of a hosted provider.
 * @param {boolean} [spec.local] a self-hosted server: its root is the
 *   connector's `baseUrl`, its key is optional, and its address must still pass
 *   the private-network rule at the moment of the call -- see
 *   connectorCatalog's localAiUrlProblem.
 */
function chatCompletions({ id, name, baseUrl, defaultModel, jsonSchema, local = false }) {
  const root = (creds) => (local ? String(creds.baseUrl).trim().replace(/\/+$/, '') : baseUrl);
  return {
    id,
    name,
    defaultModel,
    ready: local ? (creds) => !!(creds.baseUrl && creds.model) && !localAiUrlProblem(creds.baseUrl) : undefined,
    async ask(creds, { system, schema, prompt }) {
      if (local) {
        const problem = localAiUrlProblem(creds.baseUrl);
        if (problem) throw Object.assign(new Error(`${name}: ${problem}`), { status: 400 });
      }
      const model = creds.model || defaultModel;
      const reply = await postJson(
        `${root(creds)}/chat/completions`,
        () => ({
          ...(creds.apiKey ? { Authorization: `Bearer ${creds.apiKey}` } : {}),
          ...(creds.organization ? { 'OpenAI-Organization': creds.organization } : {}),
        }),
        {
          model,
          messages: [
            { role: 'system', content: jsonSchema ? system : system + schemaInstruction(schema) },
            { role: 'user', content: prompt },
          ],
          // Not strict: strict mode rejects schemas with optional fields, and the
          // generators' schemas are written for Claude's structured outputs.
          response_format: jsonSchema ? { type: 'json_schema', json_schema: { name: 'result', schema, strict: false } } : { type: 'json_object' },
        },
        name,
      );
      const message = reply.choices && reply.choices[0] && reply.choices[0].message;
      if (message && message.refusal) throw new Error(`${name} declined this request: ${message.refusal}`);
      if (!message || !message.content) throw new Error(`${name} returned no text`);
      return {
        data: parseJson(message.content, name),
        usage: { inputTokens: reply.usage?.prompt_tokens || 0, outputTokens: reply.usage?.completion_tokens || 0, model: reply.model || model },
      };
    },
  };
}

const openai = chatCompletions({ id: 'openai', name: 'OpenAI ChatGPT', baseUrl: 'https://api.openai.com/v1', defaultModel: 'gpt-5-mini', jsonSchema: true });
const groq = chatCompletions({ id: 'groq', name: 'Groq', baseUrl: 'https://api.groq.com/openai/v1', defaultModel: 'openai/gpt-oss-120b', jsonSchema: false });
// Both accept response_format json_schema (and LM Studio refuses the
// json_object fallback), so the schema is enforced rather than only asked for.
// No default model: the connector requires one, as only the operator knows
// what they have downloaded.
const ollama = chatCompletions({ id: 'ollama', name: 'Ollama', defaultModel: null, jsonSchema: true, local: true });
const lmstudio = chatCompletions({ id: 'lmstudio', name: 'LM Studio', defaultModel: null, jsonSchema: true, local: true });

const gemini = {
  id: 'gemini',
  name: 'Google Gemini',
  defaultModel: 'gemini-2.5-flash',
  async ask(creds, { system, schema, prompt }) {
    const model = creds.model || this.defaultModel;
    const call = (generationConfig, systemText) =>
      postJson(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        () => ({ 'x-goog-api-key': creds.apiKey }),
        { systemInstruction: { parts: [{ text: systemText }] }, contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig },
        this.name,
      );
    let reply;
    try {
      reply = await call({ responseMimeType: 'application/json', responseJsonSchema: schema }, system);
    } catch (err) {
      // Gemini accepts only part of JSON Schema; a schema it cannot take is a 400.
      // Asked again with the schema in the prompt instead of enforced.
      if (err.status !== 400 || !/schema/i.test(err.message)) throw err;
      reply = await call({ responseMimeType: 'application/json' }, system + schemaInstruction(schema));
    }
    const candidate = reply.candidates && reply.candidates[0];
    if (!candidate || candidate.finishReason === 'SAFETY' || candidate.finishReason === 'PROHIBITED_CONTENT') {
      throw new Error('Gemini declined this request.');
    }
    const text = (candidate.content?.parts || []).map((p) => p.text || '').join('');
    if (!text) throw new Error('Gemini returned no text');
    return {
      data: parseJson(text, this.name),
      usage: { inputTokens: reply.usageMetadata?.promptTokenCount || 0, outputTokens: reply.usageMetadata?.candidatesTokenCount || 0, model: reply.modelVersion || model },
    };
  },
};

const bedrock = {
  id: 'bedrock',
  name: 'Amazon Bedrock',
  defaultModel: null,
  ready: (creds) => !!(creds.accessKeyId && creds.secretAccessKey && creds.region),
  async ask(creds, { system, schema, prompt }) {
    if (!creds.model) {
      throw Object.assign(new Error('Amazon Bedrock needs a Model ID: add one to Amazon Bedrock in Super Admin → Settings → MCP servers.'), { status: 400 });
    }
    // Encoded once here (a model id carries ":"); the signer encodes again, as AWS expects.
    const url = `https://bedrock-runtime.${creds.region}.amazonaws.com/model/${encodeURIComponent(creds.model)}/converse`;
    const reply = await postJson(
      url,
      (body) => signRequest({ url, method: 'POST', body, region: creds.region, service: 'bedrock', credentials: creds }),
      {
        system: [{ text: system + schemaInstruction(schema) }],
        messages: [{ role: 'user', content: [{ text: prompt }] }],
        inferenceConfig: { maxTokens: 16000 },
      },
      this.name,
    );
    if (reply.stopReason === 'guardrail_intervened' || reply.stopReason === 'content_filtered') throw new Error('Bedrock declined this request.');
    const text = (reply.output?.message?.content || []).map((c) => c.text || '').join('');
    if (!text) throw new Error('Bedrock returned no text');
    return {
      data: parseJson(text, this.name),
      usage: { inputTokens: reply.usage?.inputTokens || 0, outputTokens: reply.usage?.outputTokens || 0, model: creds.model },
    };
  },
};

/**
 * Every provider, in the order used when the Super Admin's default is
 * unavailable. Local models come last: a slow model on somebody's own
 * hardware should be chosen deliberately, not fallen into.
 */
const PROVIDERS = [anthropic, openai, gemini, groq, bedrock, ollama, lmstudio];

const providerById = (id) => PROVIDERS.find((p) => p.id === id) || null;

module.exports = { PROVIDERS, providerById, ANTHROPIC_MODEL, parseJson };
