// The landing page's own events, copied into the online database.
//
// Every instance writes them to its local SQLite audit log (actionsDb), but that
// file does not survive the machine: each Render deploy and each new laptop
// starts from zero. The online copy collects every instance's events, so it is
// what the panel summarises whenever it is configured (see summariseEvents in
// actionsDb, which runs the same SQL over it). The local log is the fallback.
const { createCollectionStore } = require('./collectionStore');
const { LOG_ID } = require('./actionsDb');

const store = createCollectionStore({
  table: 'homepage_events',
  keyColumn: 'event_key',
  // The local row id, qualified by which log it came from. Row ids restart at 1
  // in every new actions.db, so the id alone let one instance's events
  // overwrite another's. Rows stored before this change keep their old
  // `local-<id>` keys; summariseEvents collapses any event held under both.
  keyOf: (e) => (e && e.id != null ? `${LOG_ID}-${e.id}` : ''),
  keyHint: 'must have an id',
  indexes: ['action', 'visit_id'],
  columns: [
    { name: 'action', from: (e) => e.action },
    // What ties a click to the visit it came from, and the only column the
    // summary's funnel actually groups on.
    { name: 'visit_id', from: (e) => e.appointmentId },
    { name: 'logged_at', from: (e) => e.created_at },
  ],
});

/** The landing page writes exactly these three action names. */
const HOMEPAGE_ACTIONS = ['homepage_view', 'homepage_section', 'homepage_cta'];

const isHomepage = (row) => row && HOMEPAGE_ACTIONS.includes(row.action);

/**
 * Mirrors one freshly logged event.
 *
 * Fire-and-forget, and deliberately not awaited by the route that logs it: an
 * anonymous visitor opening the landing page must not wait on a round trip to
 * Postgres, and must not see an error if it is down. Nothing is lost when it
 * fails — the row is in the local log, and `backfill` will carry it over.
 *
 * @param {object} row an action_logs row.
 * @returns {Promise<void>} resolves either way; never rejects.
 */
async function mirror(row) {
  if (!store.isConfigured() || !isHomepage(row)) return;
  try {
    await store.upsert(row);
  } catch (err) {
    console.warn('[homepage_events] not mirrored:', err.message);
  }
}

/**
 * Copies the local log's landing-page events across.
 *
 * Upserts keyed on this log's id and the row id, so running it twice copies nothing twice —
 * which is what makes it safe to offer as a button rather than as a one-off
 * migration somebody has to be told about.
 *
 * @param {object[]} rows action_logs rows, from actionsDb.listActions.
 * @returns {Promise<{mirrored: number, skipped: number}>}
 */
async function backfill(rows) {
  if (!store.isConfigured()) {
    throw new Error(
      'No online database configured. Set DATABASE_URL in src/Backend/.env to a Postgres connection string.',
    );
  }
  const events = (rows || []).filter(isHomepage);
  const saved = await store.upsertMany(events);
  return { mirrored: saved.length, skipped: events.length - saved.length };
}

// Far above today's volume. A ceiling rather than none, so a table that grew
// unexpectedly slows the panel down instead of exhausting the backend's memory.
const EVENT_LIMIT = 200000;

/**
 * Every landing-page event in the online copy, from every instance.
 *
 * @returns {Promise<object[]>} the stored events, as mirrored.
 */
async function events() {
  return store.list({ limit: EVENT_LIMIT });
}

/** How much is over there, so the panel can say whether the mirror is current. */
async function status() {
  if (!store.isConfigured()) return { configured: false, events: 0 };
  try {
    const rows = await store.list({ limit: 5000 });
    return { configured: true, events: rows.length };
  } catch (err) {
    return { configured: true, events: 0, error: err.message };
  }
}

module.exports = { mirror, backfill, events, status, HOMEPAGE_ACTIONS, store };
