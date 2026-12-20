// Connected apps: one record per catalog entry, holding its settings and its
// encrypted credentials.
//
// A record is either the server's default (keyed by the catalog id, set by a
// Super Admin) or one account's own (keyed acct:<email>:<id>). The two share
// the table and every rule below; only the key differs, so the default rows
// that existed before personal keys are read exactly as before.
//
// Secrets never leave this module in the clear except to the app they belong
// to (inside test()) and to plainCredentials(). What the routes return is
// publicConnection(): the plain settings, and for each secret only whether one
// is set.
const { createCollectionStore } = require('./collectionStore');
const { byId, urlProblem } = require('./connectorCatalog');
const secrets = require('./connectorSecrets');

const store = createCollectionStore({
  table: 'connectors',
  keyColumn: 'connector_id',
  keyOf: (c) => String(c && c.id ? c.id : '').trim(),
  keyHint: 'must have an id',
  columns: [
    { name: 'connected_by', from: (c) => c.connectedBy },
    // Not indexed: every lookup is by key, and collectionStore creates indexes
    // before it adds new columns, so an index here would fail on the existing table.
    { name: 'owner_email', from: (c) => c.owner },
  ],
});

const normalEmail = (email) => String(email || '').trim().toLowerCase();

/** The record key: the catalog id for the server default, scoped for an account. */
const keyFor = (id, owner) => (owner ? `acct:${normalEmail(owner)}:${id}` : id);

/** Which catalog entry a record belongs to, whichever scope it is in. */
const catalogIdOf = (c) => c.connectorId || c.id;

/** A connection as it may be shown: secrets reduced to "is it set". */
function publicConnection(c) {
  const id = catalogIdOf(c);
  const entry = byId(id);
  const secretKeys = entry ? entry.fields.filter((f) => f.type === 'secret').map((f) => f.key) : [];
  return {
    id,
    values: c.values || {},
    secretsSet: Object.fromEntries(secretKeys.map((k) => [k, !!(c.secrets && c.secrets[k])])),
    connectedBy: c.connectedBy || null,
    updatedAt: c.updatedAt || null,
    lastTest: c.lastTest || null,
  };
}

/**
 * Every server-default connection, as publicConnection. Personal records are
 * left out by byId(): their keys are not catalog ids.
 */
async function list() {
  if (!store.isConfigured()) return [];
  const rows = await store.list({ limit: 200 });
  return rows.filter((c) => byId(c.id)).map(publicConnection);
}

async function find(id, owner) {
  if (!store.isConfigured()) return null;
  return store.get(keyFor(id, owner));
}

/** One connection as publicConnection, or null when it is not connected. */
async function one(id, owner) {
  const stored = await find(id, owner);
  return stored ? publicConnection(stored) : null;
}

/**
 * Merges what was typed over what is stored, and checks it against the catalog.
 *
 * A secret field left blank keeps the stored one, so editing a URL never means
 * re-entering a token. Returns plain values and plain secrets; the caller
 * decides whether to encrypt and store them or only test them.
 *
 * @returns {{values: object, plainSecrets: object}}
 * @throws {Error} with `status` 400 for anything the form should fix.
 */
function resolveInput(entry, input, stored) {
  const values = {};
  const plainSecrets = {};
  const bad = (msg) => Object.assign(new Error(msg), { status: 400 });
  for (const f of entry.fields) {
    const typed = String((input && input[f.key]) ?? '').trim();
    if (f.type === 'secret') {
      if (typed) plainSecrets[f.key] = typed;
      else if (stored && stored.secrets && stored.secrets[f.key]) plainSecrets[f.key] = secrets.decrypt(stored.secrets[f.key]);
      else if (f.required) throw bad(`${f.label} is required.`);
      continue;
    }
    if (!typed) {
      if (f.required) throw bad(`${f.label} is required.`);
      continue;
    }
    if (f.type === 'url') {
      // allowLocal fields are re-checked with the server's own setting by the
      // connector's validate, which also says how to enable it.
      const problem = urlProblem(typed, { allowLocal: Boolean(f.allowLocal) });
      if (problem) throw bad(`${f.label}: ${problem}`);
    }
    values[f.key] = typed;
  }
  const problem = entry.validate && entry.validate({ ...values, ...plainSecrets });
  if (problem) throw bad(problem);
  return { values, plainSecrets };
}

/**
 * One app's stored settings and secrets, decrypted and merged, for the server
 * code that calls the app. Null when it is not connected or cannot be read.
 *
 * A secret that will not decrypt (CONNECTOR_SECRET_KEY changed) reads as "not
 * connected" rather than throwing, so the caller falls back to the next key
 * instead of failing every request.
 *
 * @param {string} id a catalog id.
 * @param {string} [owner] an account's email; omitted for the server default.
 * @returns {Promise<object|null>}
 */
async function plainCredentials(id, owner) {
  const stored = await find(id, owner);
  if (!stored || !secrets.isReady()) return null;
  try {
    const plain = Object.fromEntries(Object.entries(stored.secrets || {}).map(([k, v]) => [k, secrets.decrypt(v)]));
    return { ...(stored.values || {}), ...plain };
  } catch (err) {
    console.warn(`[connectors] ${keyFor(id, owner)}: ${err.message}`);
    return null;
  }
}

/**
 * Connects an app, or updates its settings.
 *
 * @param {string} id a catalog id.
 * @param {object} input field values as typed; blank secrets keep the stored ones.
 * @param {string} actorEmail who made the change (a Super Admin may act for an owner).
 * @param {string} [owner] the account the key belongs to; omitted for the server default.
 * @returns {Promise<object>} the publicConnection.
 */
async function save(id, input, actorEmail, owner) {
  const entry = byId(id);
  if (!entry) throw Object.assign(new Error('Unknown app.'), { status: 404 });
  if (!secrets.isReady()) {
    throw Object.assign(new Error('Set CONNECTOR_SECRET_KEY on the server before connecting apps.'), { status: 503 });
  }
  const stored = await find(id, owner);
  const { values, plainSecrets } = resolveInput(entry, input, stored);
  const record = {
    id: keyFor(id, owner),
    ...(owner ? { connectorId: id, owner: normalEmail(owner) } : {}),
    values,
    secrets: Object.fromEntries(Object.entries(plainSecrets).map(([k, v]) => [k, secrets.encrypt(v)])),
    connectedBy: actorEmail,
    updatedAt: new Date().toISOString(),
    // Settings changed, so an earlier test result no longer describes them.
    lastTest: null,
  };
  await store.upsert(record);
  return publicConnection(record);
}

/**
 * Tests an app's credentials with one read-only call.
 *
 * With `input`, tests what is in the form (falling back to stored secrets for
 * blank ones) without saving it. Without, tests the stored connection and
 * records the outcome on it.
 *
 * @param {string} id a catalog id.
 * @param {object} [input]
 * @param {string} [owner] an account's email; omitted for the server default.
 * @returns {Promise<{ok: boolean, detail: string, at: string}>}
 */
async function test(id, input, owner) {
  const entry = byId(id);
  if (!entry) throw Object.assign(new Error('Unknown app.'), { status: 404 });
  const stored = await find(id, owner);
  if (!input && !stored) throw Object.assign(new Error('That app is not connected.'), { status: 404 });
  const { values, plainSecrets } = resolveInput(entry, input || { ...stored.values }, stored);
  let outcome;
  try {
    outcome = { ok: true, detail: await entry.test({ ...values, ...plainSecrets }) };
  } catch (err) {
    outcome = { ok: false, detail: err.message };
  }
  outcome.at = new Date().toISOString();
  if (!input && stored) await store.upsert({ ...stored, lastTest: outcome });
  return outcome;
}

/** Disconnects an app, deleting its stored credentials. */
async function remove(id, owner) {
  return store.remove(keyFor(id, owner));
}

module.exports = { list, one, save, test, remove, plainCredentials, isStorageConfigured: () => store.isConfigured() };
