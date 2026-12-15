// Builds a Postgres pool for a given connection string.
//
// Extracted from db.js because the migration script needs a second pool -- for the
// source database -- with exactly the same TLS and error handling. A second copy of
// those rules is how the two would drift apart, and the one that drifted would be
// the one handling someone else's credential.
const { Pool } = require('pg');

/**
 * @param {string} url    Postgres connection string. An empty string yields a pool
 *   that never connects, which is what lets a no-database install boot.
 * @param {string} label  Prefix for the idle-client warning, so a failure names
 *   which database it came from.
 */
function createPool(url, label = 'db') {
  // Hosted providers (Neon, Supabase, Render, Railway) require TLS; a local or
  // containerised server generally does not offer it, and forcing it there fails
  // the handshake. Certificate verification stays ON -- those providers all present
  // publicly trusted certs, and these pools carry registration PII, so silently
  // accepting any certificate would defeat the point of using TLS at all.
  // DATABASE_SSL_NO_VERIFY exists only for a self-hosted server with a self-signed
  // cert, where the alternative is no encryption.
  const isLocal = /@(localhost|127\.0\.0\.1|\[::1\])[:/]/.test(url);
  const sslDisabled = /[?&]sslmode=disable\b/.test(url);

  const pool = new Pool({
    connectionString: url,
    ssl:
      !url || isLocal || sslDisabled
        ? false
        : { rejectUnauthorized: process.env.DATABASE_SSL_NO_VERIFY !== 'true' },
  });

  // Without a listener, a dropped backend connection raises an unhandled 'error'
  // on the pool and takes the whole server down -- the pool replaces the socket on
  // its own, so logging is the right response.
  pool.on('error', (err) => {
    console.warn(`[${label}] idle client error:`, err.message);
  });

  // A DNS lookup for the database host fails now and then (seen locally against
  // Neon as getaddrinfo ENOTFOUND), and one such blip used to fail whatever
  // request was running, now including every few-second poll of an AI job.
  // Only the promise forms are wrapped: pg-pool's own query() calls connect()
  // with a callback, which passes straight through.
  pool.query = retryingUnsent(pool.query.bind(pool), label);
  pool.connect = retryingUnsent(pool.connect.bind(pool), label);

  return pool;
}

// Raised before any connection exists, so the statement never reached the
// server and running it again cannot apply it twice. ECONNRESET and timeouts
// are left out on purpose: they can strike after a write was sent.
const UNSENT_CODES = new Set(['ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED']);
const RETRY_DELAYS_MS = [300, 1200];

/** Wraps a pool method so a failure from UNSENT_CODES is tried again, twice. */
function retryingUnsent(call, label) {
  return async function retrying(...args) {
    if (typeof args[args.length - 1] === 'function') return call(...args);
    for (let attempt = 0; ; attempt++) {
      try {
        // eslint-disable-next-line no-await-in-loop
        return await call(...args);
      } catch (err) {
        if (!UNSENT_CODES.has(err.code) || attempt >= RETRY_DELAYS_MS.length) throw err;
        console.warn(`[${label}] ${err.code}, retrying (${attempt + 1}/${RETRY_DELAYS_MS.length})`);
        // eslint-disable-next-line no-await-in-loop
        await new Promise((r) => setTimeout(r, RETRY_DELAYS_MS[attempt]));
      }
    }
  };
}

module.exports = { createPool, UNSENT_CODES };
