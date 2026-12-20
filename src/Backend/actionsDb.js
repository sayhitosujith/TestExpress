// Local SQLite store for all user actions (audit log).
// Uses Node's built-in SQLite (node:sqlite, Node >= 22.5) — no external DB or deps.
const { DatabaseSync } = require('node:sqlite');
const { randomUUID } = require('crypto');
const path = require('path');

const db = new DatabaseSync(path.join(__dirname, 'actions.db'));

// Named so the in-memory copy summariseEvents builds has exactly this shape.
const ACTION_LOGS_DDL = `
  CREATE TABLE IF NOT EXISTS action_logs (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    action         TEXT NOT NULL,
    appointment_id TEXT,
    patient_name   TEXT,
    phone          TEXT,
    payload        TEXT,
    created_at     TEXT DEFAULT (datetime('now'))
  );
`;
db.exec(ACTION_LOGS_DDL);

// A random id minted the first time this file is created. Row ids restart at 1
// in every new actions.db (a fresh laptop, every Render deploy), so anything
// copying rows elsewhere needs this to tell one log's row 1 from another's.
db.exec(`CREATE TABLE IF NOT EXISTS log_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);`);
db.prepare(`INSERT OR IGNORE INTO log_meta (key, value) VALUES ('log_id', ?)`).run(randomUUID());
/** Identifies this particular audit log file; stable for its lifetime. */
const LOG_ID = db.prepare(`SELECT value FROM log_meta WHERE key = 'log_id'`).get().value;

function logAction({ action, appointmentId, patientName, phone, payload }) {
  const info = db
    .prepare(
      `INSERT INTO action_logs (action, appointment_id, patient_name, phone, payload)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .run(
      action,
      appointmentId != null ? String(appointmentId) : null,
      patientName || null,
      phone || null,
      payload ? JSON.stringify(payload) : null,
    );
  return Number(info.lastInsertRowid);
}

function listActions({ limit = 100, action } = {}) {
  const rows = action
    ? db
        .prepare(
          `SELECT * FROM action_logs WHERE action = ? ORDER BY id DESC LIMIT ?`,
        )
        .all(action, limit)
    : db
        .prepare(`SELECT * FROM action_logs ORDER BY id DESC LIMIT ?`)
        .all(limit);

  // Parse the stored JSON payload back into an object for convenience.
  return rows.map((r) => ({
    ...r,
    payload: r.payload ? JSON.parse(r.payload) : null,
  }));
}

// ── HomePage analytics ──────────────────────────────────────────────────────
//
// The landing page writes three action names through the same POST above (see
// src/homePageTracking.js). Reading them back is a different job from reading
// the audit log: nobody wants ten thousand rows, they want the shape of them.
//
// Aggregated in SQL rather than in the route, deliberately. The alternative is
// listActions with a large limit and a reduce in JavaScript, which moves every
// row of a growing table across the wire to produce eight numbers, and quietly
// starts lying the moment the limit is reached.

const HOMEPAGE_VIEW = 'homepage_view';
const HOMEPAGE_CTA = 'homepage_cta';
const HOMEPAGE_SECTION = 'homepage_section';

/** A visit id, dug out of the JSON payload. Used often enough to name once. */
const VISIT = "json_extract(payload, '$.visitId')";

/**
 * Clamps a requested window to a whole number of days.
 *
 * The result is interpolated into a SQLite date modifier, so this is also what
 * keeps a query string out of the SQL: anything that is not a number becomes
 * the default, and the modifier is still bound as a parameter.
 */
const windowDays = (days) => {
  const n = Math.round(Number(days));
  if (!Number.isFinite(n)) return 30;
  return Math.min(365, Math.max(1, n));
};

/**
 * The viewer's offset from UTC, in whole minutes east, as a SQLite modifier.
 *
 * Minutes rather than hours because India is +5:30: bucketing by UTC hour and
 * shifting afterwards would put every visit in the wrong half of its hour.
 * Clamped to the real range of offsets (UTC-12 to UTC+14), so like windowDays
 * this is also what keeps a query string out of the SQL.
 */
const tzModifier = (tz) => {
  const n = Math.round(Number(tz));
  const minutes = Number.isFinite(n) ? Math.min(840, Math.max(-720, n)) : 0;
  return `${minutes >= 0 ? '+' : ''}${minutes} minutes`;
};

/**
 * The host a referrer URL names, without "www.", or null for none.
 *
 * Grouped by host rather than by full URL: a LinkedIn post and a LinkedIn
 * profile are the same source to someone asking where traffic comes from, and
 * a full URL can carry a person's search terms or tracking ids that have no
 * business in a summary.
 */
const referrerHost = (referrer) => {
  if (!referrer) return null;
  try {
    return new URL(String(referrer)).hostname.toLowerCase().replace(/^www\./, '') || null;
  } catch {
    return null;
  }
};

/**
 * What the landing page did over the last `days` days.
 *
 * Counts are deliberately of two kinds and the difference matters when reading
 * them: `clicks` is every press, `visits` is how many different people produced
 * them. A single visitor pressing one button eleven times is a real thing that
 * happens, and reporting only the first number would make it look like traffic.
 *
 * Timestamps are UTC, because created_at is written with datetime('now'),
 * except the weekday-and-hour grid, which is shifted to the viewer's `tz` so
 * "busiest at 10am" means 10am where they are reading it.
 *
 * Per-segment click rates (by source and by device) count a visit as having
 * clicked when any call-to-action row carries its visit id, which is the same
 * definition `visitsWithCta` uses for the whole window.
 *
 * @param {{days?: number, tz?: number, source?: DatabaseSync}} [options] the
 *   window, 1–365 days, default 30; the viewer's offset from UTC in minutes
 *   east, default 0; and the database whose action_logs to read, default the
 *   local log (summariseEvents passes an in-memory copy of the online rows).
 * @returns {{days: number, visits: number, ctaClicks: number,
 *   visitsWithCta: number, previous: {visits: number, ctaClicks: number,
 *   visitsWithCta: number}, daily: object[], ctas: object[],
 *   sections: object[], countries: {country: string|null, visits: number}[],
 *   referrers: {host: string|null, visits: number, clicked: number}[],
 *   devices: {device: string, visits: number, clicked: number}[],
 *   hours: {dow: number, hour: number, visits: number}[]}} the summary.
 */
function homePageSummary({ days, tz, source = db } = {}) {
  const span = windowDays(days);
  const since = `-${span} days`;
  // The window before this one, the same length, for "up 30% on last week".
  const before = `-${span * 2} days`;
  const local = tzModifier(tz);

  const one = (sql, ...params) => source.prepare(sql).get(...params);
  const many = (sql, ...params) => source.prepare(sql).all(...params);

  const visits = one(
    `SELECT COUNT(*) AS n FROM action_logs
      WHERE action = ? AND created_at >= datetime('now', ?)`,
    HOMEPAGE_VIEW,
    since,
  ).n;

  const cta = one(
    `SELECT COUNT(*) AS clicks, COUNT(DISTINCT ${VISIT}) AS visits
       FROM action_logs
      WHERE action = ? AND created_at >= datetime('now', ?)`,
    HOMEPAGE_CTA,
    since,
  );

  const daily = many(
    `SELECT date(created_at) AS day, COUNT(*) AS visits
       FROM action_logs
      WHERE action = ? AND created_at >= datetime('now', ?)
      GROUP BY day
      ORDER BY day`,
    HOMEPAGE_VIEW,
    since,
  );

  // Ranked, because "which button do people actually press" is the question.
  const ctas = many(
    `SELECT json_extract(payload, '$.target') AS target,
            COUNT(*) AS clicks,
            COUNT(DISTINCT ${VISIT}) AS visits
       FROM action_logs
      WHERE action = ? AND created_at >= datetime('now', ?)
      GROUP BY target
      ORDER BY clicks DESC`,
    HOMEPAGE_CTA,
    since,
  );

  // Not ranked: the caller puts these back into page order, which is the only
  // order in which "where do people stop" is a readable answer.
  const sections = many(
    `SELECT json_extract(payload, '$.section') AS section,
            COUNT(DISTINCT ${VISIT}) AS visits
       FROM action_logs
      WHERE action = ? AND created_at >= datetime('now', ?)
      GROUP BY section`,
    HOMEPAGE_SECTION,
    since,
  );

  // Ranked, for the map's table. A null country is a visit logged before
  // countries were recorded, or from an address the lookup cannot place; it
  // stays in the list so the map's total still matches `visits`.
  const countries = many(
    `SELECT json_extract(payload, '$.country') AS country, COUNT(*) AS visits
       FROM action_logs
      WHERE action = ? AND created_at >= datetime('now', ?)
      GROUP BY country
      ORDER BY visits DESC`,
    HOMEPAGE_VIEW,
    since,
  );

  const previous = one(
    `SELECT
       (SELECT COUNT(*) FROM action_logs
         WHERE action = ? AND created_at >= datetime('now', ?) AND created_at < datetime('now', ?)) AS visits,
       (SELECT COUNT(*) FROM action_logs
         WHERE action = ? AND created_at >= datetime('now', ?) AND created_at < datetime('now', ?)) AS ctaClicks,
       (SELECT COUNT(DISTINCT ${VISIT}) FROM action_logs
         WHERE action = ? AND created_at >= datetime('now', ?) AND created_at < datetime('now', ?)) AS visitsWithCta`,
    HOMEPAGE_VIEW, before, since,
    HOMEPAGE_CTA, before, since,
    HOMEPAGE_CTA, before, since,
  );

  // The visits in this window that pressed anything, joined back to each
  // visit's own row so a segment can say what share of its visits clicked.
  const VIEWS_WITH_CLICKS = `
    FROM action_logs v
    LEFT JOIN (SELECT DISTINCT ${VISIT} AS vid FROM action_logs
                WHERE action = ? AND created_at >= datetime('now', ?)) c
      ON c.vid = json_extract(v.payload, '$.visitId')
    WHERE v.action = ? AND v.created_at >= datetime('now', ?)`;

  // Grouped by raw referrer here and by host below: SQLite has no URL parser,
  // and the hosts are few enough that folding them in JavaScript costs nothing.
  const byReferrer = many(
    `SELECT json_extract(v.payload, '$.referrer') AS referrer,
            COUNT(*) AS visits, COUNT(c.vid) AS clicked
     ${VIEWS_WITH_CLICKS}
     GROUP BY referrer`,
    HOMEPAGE_CTA, since, HOMEPAGE_VIEW, since,
  );
  const hosts = new Map();
  for (const row of byReferrer) {
    const host = referrerHost(row.referrer);
    const into = hosts.get(host) || { host, visits: 0, clicked: 0 };
    into.visits += row.visits;
    into.clicked += row.clicked;
    hosts.set(host, into);
  }

  // The page's own breakpoints (Tailwind's sm and lg), so "tablet" here is
  // the layout a tablet visitor actually saw. Visits logged before the width
  // was recorded are "unknown" rather than dropped, so the rows still sum to
  // `visits`.
  const devices = many(
    `SELECT CASE
              WHEN json_extract(v.payload, '$.viewport') IS NULL THEN 'unknown'
              WHEN json_extract(v.payload, '$.viewport') < 640 THEN 'mobile'
              WHEN json_extract(v.payload, '$.viewport') < 1024 THEN 'tablet'
              ELSE 'desktop'
            END AS device,
            COUNT(*) AS visits, COUNT(c.vid) AS clicked
     ${VIEWS_WITH_CLICKS}
     GROUP BY device`,
    HOMEPAGE_CTA, since, HOMEPAGE_VIEW, since,
  );

  // %w is 0 for Sunday. Only the slots that had visits are returned; the
  // panel fills in the rest of the week.
  const hours = many(
    `SELECT CAST(strftime('%w', created_at, ?) AS INTEGER) AS dow,
            CAST(strftime('%H', created_at, ?) AS INTEGER) AS hour,
            COUNT(*) AS visits
       FROM action_logs
      WHERE action = ? AND created_at >= datetime('now', ?)
      GROUP BY dow, hour`,
    local, local, HOMEPAGE_VIEW, since,
  );

  return {
    days: span,
    visits,
    ctaClicks: cta.clicks,
    visitsWithCta: cta.visits,
    previous: { ...previous },
    referrers: [...hosts.values()].sort((a, b) => b.visits - a.visits),
    devices: devices.map((r) => ({ ...r })),
    hours: hours.map((r) => ({ ...r })),
    // Spread out of their null-prototype rows so the response serialises as
    // plain objects rather than as whatever node:sqlite handed back.
    daily: daily.map((r) => ({ ...r })),
    ctas: ctas.map((r) => ({ ...r })),
    sections: sections.map((r) => ({ ...r })),
    countries: countries.map((r) => ({ ...r })),
  };
}

// SQLite's datetime('now') writes "YYYY-MM-DD HH:MM:SS" in UTC, and the window
// comparisons above are string comparisons against that form. Rows mirrored
// from a live request carry an ISO string instead, so they are brought to the
// same form before they are counted.
const SQLITE_TIME = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/;
const toSqliteTime = (value) => {
  if (SQLITE_TIME.test(String(value))) return value;
  const t = new Date(value);
  return Number.isNaN(t.getTime()) ? null : t.toISOString().slice(0, 19).replace('T', ' ');
};

/**
 * The same summary as homePageSummary, over events that are not in the local
 * log — the online copy of every instance's landing-page events.
 *
 * Loaded into a throwaway in-memory action_logs table rather than aggregated a
 * second way, so there is still exactly one piece of SQL that decides what a
 * visit or a click is.
 *
 * Events are de-duplicated on (row id, action, payload): the online copy can
 * hold one event twice under an old and a new key, and the payload carries a
 * random per-visit id, so two different events never share all three.
 *
 * @param {object[]} events mirrored events: {id, action, created_at, payload}.
 * @param {{days?: number, tz?: number}} [options] the window and the viewer's
 *   offset from UTC, as for homePageSummary.
 * @returns {object} the summary, in homePageSummary's shape.
 */
function summariseEvents(events, { days, tz } = {}) {
  const mem = new DatabaseSync(':memory:');
  try {
    mem.exec(ACTION_LOGS_DDL);
    const insert = mem.prepare(
      `INSERT INTO action_logs (action, payload, created_at) VALUES (?, ?, ?)`,
    );
    const seen = new Set();
    mem.exec('BEGIN');
    for (const e of events || []) {
      const payload = e && e.payload ? JSON.stringify(e.payload) : null;
      const at = e && toSqliteTime(e.created_at);
      const dedupe = `${e && e.id}|${e && e.action}|${payload}`;
      if (!e || !e.action || !at || seen.has(dedupe)) continue;
      seen.add(dedupe);
      insert.run(e.action, payload, at);
    }
    mem.exec('COMMIT');
    return homePageSummary({ days, tz, source: mem });
  } finally {
    mem.close();
  }
}

module.exports = {
  db,
  logAction,
  listActions,
  homePageSummary,
  summariseEvents,
  HOMEPAGE_VIEW,
  LOG_ID,
};
