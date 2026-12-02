// Where the runner's own services (Claude, Qase, Google Sheets) get their
// credentials: a connection saved in Settings → Connectors first, the server's
// env vars second.
//
// Stored connections live in Postgres, but every caller asks synchronously
// (isConfigured() runs as route middleware). So the decrypted values are held
// in memory: loaded at boot and reloaded whenever a connection is saved or
// removed through /api/connectors. A second backend instance only sees another
// instance's change after its own next refresh() -- fine for the one instance
// this app runs on; call refresh() on a timer if that ever changes.
const fs = require('fs');
const path = require('path');
const connectors = require('./connectorsDb');

const SERVICE_IDS = ['anthropic', 'qase', 'sheets'];

/** id -> the stored, decrypted fields, or null when nothing usable is saved. */
const stored = new Map();

/**
 * Reloads every service's stored connection. Never throws: a database outage
 * at boot leaves the env vars in charge rather than taking the server down.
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

/** The Anthropic API key, or '' when there is none. */
const anthropicKey = () => (stored.get('anthropic') || {}).apiKey || process.env.ANTHROPIC_API_KEY || '';

/** The Qase API token, or '' when there is none. */
const qaseToken = () => (stored.get('qase') || {}).apiToken || process.env.QASE_API_TOKEN || '';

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

module.exports = { SERVICE_IDS, refresh, anthropicKey, qaseToken, sheets };
