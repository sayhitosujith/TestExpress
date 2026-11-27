// Every time a Super Admin logged in as someone else.
//
// The safeguard that makes "log in as" acceptable at all: anything done during
// an impersonation is recorded against the user's account, so without this log
// there is no way to tell their actions from an administrator's.
//
// Append-only, one row per impersonation started. Keyed on actor, target and
// instant so two visits are two rows.
const { createCollectionStore } = require('./collectionStore');

const store = createCollectionStore({
  table: 'impersonations',
  keyColumn: 'impersonation_key',
  keyOf: (r) => {
    const actor = String(r?.actorKey ?? '').trim();
    const target = String(r?.targetKey ?? '').trim();
    const at = String(r?.at ?? '').trim();
    return actor && target && at ? `${actor}>${target}@${at}` : '';
  },
  keyHint: 'must have an actorKey, a targetKey and an at',
  indexes: ['actor_key', 'target_key'],
  columns: [
    { name: 'actor_key', from: (r) => r.actorKey },
    { name: 'actor_email', from: (r) => r.actorEmail },
    { name: 'target_key', from: (r) => r.targetKey },
    { name: 'target_email', from: (r) => r.targetEmail },
  ],
});

/**
 * Records that an impersonation is starting.
 *
 * Unlike planChangesDb.record this REJECTS on failure, and the caller must not
 * issue the token if it does. A plan change that loses its history row is still
 * a plan change; an impersonation with no record is exactly the untraceable
 * access this log exists to rule out.
 *
 * @param {{actorKey: string, actorEmail: string, targetKey: string, targetEmail: string}} entry
 * @returns {Promise<object>} the stored row.
 */
async function record(entry) {
  const row = { at: new Date().toISOString(), ...entry };
  await store.upsert(row);
  return row;
}

/**
 * The log, newest first.
 *
 * Sorted here rather than trusted from the store, for the reason planChangesDb
 * gives: `list` orders by write time, not by when the event happened.
 *
 * @param {{limit?: number}} [opts]
 * @returns {Promise<object[]>}
 */
async function history({ limit = 500 } = {}) {
  if (!store.isConfigured()) return [];
  const rows = await store.list({ limit: 2000 });
  return rows
    .sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')))
    .slice(0, Math.min(Number(limit) || 500, 2000));
}

module.exports = { record, history, store };
