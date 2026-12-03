// Super Admin → Settings → Data: delete every record except what signing in
// needs, in one action.
//
// Kept: accounts (registrations), plans, connectors, app settings and the
// deleted-accounts archive (restoring an account reads it). Everything else
// (test runner data, clinic data, logs including the "log in as" history,
// checkouts, plan history, team memberships, API tokens) is deleted.
//
// Deleting the server's copy is not enough on its own. Every browser holds
// these collections in localStorage and its sync loop would upsert them
// straight back. So the wipe records an epoch (the instant it happened):
//   - each browser reads it on load and clears its own copy first
//     (src/dataWipe.js), and
//   - writeGuard refuses writes from any browser that has not done so yet,
//     which makes the stale browser clear itself and reload.
// Without the guard, one tab left open over the weekend would undo the wipe.
const pool = require('./db');
const { db: sqlite } = require('./actionsDb');
const sheetsDb = require('./sheetsDb');
const settings = require('./settingsDb');

const PG_TABLES = [
  'testrunner_tests',
  'testrunner_projects',
  'testrunner_schedules',
  'testrunner_data_sets',
  'testrunner_cases',
  'testrunner_plans',
  'appointments',
  'appointment_history',
  'patients',
  'doctors',
  'contact_messages',
  'homepage_events',
  'checkouts',
  'plan_changes',
  'team_members',
  'api_tokens',
  // The Activity panel's "log-ins as another account". Cleared on request,
  // although it is the audit trail for impersonation; the wipe's own entry in
  // action_logs still records who cleared it.
  'impersonations',
];

// The local SQLite file: the audit log, the legacy appointment and patient
// copies, and the recorded-test media kept out of Sheets.
const SQLITE_TABLES = ['action_logs', 'appointments', 'patients', 'test_media'];

// Every mirrored tab except the accounts.
const SHEET_TABS = Object.keys(sheetsDb.TABS).filter((tab) => tab !== 'users');

const EPOCH_KEY = 'data.clearedAt';
const CONFIRM_PHRASE = 'DELETE ALL DATA';
const EPOCH_HEADER = 'x-data-epoch';
const CACHE_MS = 30_000;

let cache = { value: null, at: 0 };

/**
 * When the data was last cleared (ISO string), or null if never.
 *
 * Cached for 30 seconds because writeGuard asks on every sync write. The
 * instance that performs a wipe updates the cache at once; another instance
 * would catch up within the window.
 *
 * @returns {Promise<string|null>}
 */
async function clearedAt() {
  if (!settings.isConfigured()) return null;
  if (Date.now() - cache.at < CACHE_MS) return cache.value;
  const stored = await settings.getSettings([EPOCH_KEY]);
  cache = { value: stored[EPOCH_KEY] || null, at: Date.now() };
  return cache.value;
}

/**
 * Deletes everything listed above.
 *
 * Postgres goes first and in one transaction together with the epoch, so the
 * database is either wiped and stamped or untouched. SQLite and Sheets follow;
 * a failure there is reported, not thrown, because the stamped database is
 * already the state every browser will converge to.
 *
 * @param {string} actorEmail the Super Admin doing it.
 * @returns {Promise<{clearedAt: string, deleted: Record<string, number>, warnings: string[]}>}
 */
async function wipeAll(actorEmail) {
  await settings.init();
  const stamp = new Date().toISOString();
  const deleted = {};
  const warnings = [];

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const table of PG_TABLES) {
      // A table that has never been written to may not exist yet; that is
      // "nothing to delete", not an error.
      const { rows } = await client.query('SELECT to_regclass($1) AS t', [table]);
      if (!rows[0].t) continue;
      const res = await client.query(`DELETE FROM ${table}`);
      deleted[table] = res.rowCount;
    }
    await client.query(
      `INSERT INTO settings (key, value) VALUES ($1, $2)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
      [EPOCH_KEY, stamp],
    );
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
  cache = { value: stamp, at: Date.now() };

  for (const table of SQLITE_TABLES) {
    try {
      const exists = sqlite.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(table);
      if (!exists) continue;
      deleted[`sqlite:${table}`] = Number(sqlite.prepare(`DELETE FROM ${table}`).run().changes);
    } catch (err) {
      warnings.push(`Local ${table} could not be cleared: ${err.message}`);
    }
  }

  // Browsers load these tabs at boot when a sheet is configured, so a sheet
  // left full would refill every browser on its next load.
  if (sheetsDb.isConfigured()) {
    for (const tab of SHEET_TABS) {
      try {
        await sheetsDb.writeTab(tab, []);
        deleted[`sheet:${tab}`] = 1;
      } catch (err) {
        warnings.push(`Google Sheets tab ${tab} could not be cleared: ${err.message}`);
      }
    }
  }

  // After the wipe, so the record of who did it is the one row the audit log keeps.
  try {
    sqlite
      .prepare('INSERT INTO action_logs (action, payload) VALUES (?, ?)')
      .run('data_cleared', JSON.stringify({ by: actorEmail, at: stamp }));
  } catch (err) {
    warnings.push(`The wipe was not written to the audit log: ${err.message}`);
  }

  return { clearedAt: stamp, deleted, warnings };
}

/**
 * Express middleware for the routes browsers sync data through. Refuses a
 * write (409, code DATA_CLEARED) from a browser whose X-Data-Epoch is older
 * than the last wipe, so it cannot push back data that was deleted. Reads pass.
 */
async function writeGuard(req, res, next) {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();
  let epoch;
  try {
    epoch = await clearedAt();
  } catch (err) {
    // An unreadable settings table must not take every sync write down with it.
    console.warn('[dataReset] could not read the wipe epoch:', err.message);
    return next();
  }
  if (!epoch || String(req.get(EPOCH_HEADER) || '') >= epoch) return next();
  res.status(409).json({
    error: 'All data was cleared by a Super Admin. This browser is clearing its copy and reloading.',
    code: 'DATA_CLEARED',
    clearedAt: epoch,
  });
}

module.exports = { CONFIRM_PHRASE, PG_TABLES, SQLITE_TABLES, SHEET_TABS, clearedAt, wipeAll, writeGuard };
