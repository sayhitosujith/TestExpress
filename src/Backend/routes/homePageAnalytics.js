// What the public landing page is doing, for the Super Admin panel.
//
// A router of its own rather than another endpoint on routes/actions.js, which
// is the audit log's write-and-list API and is open on purpose: the landing
// page is served to anonymous visitors, so they have to be able to POST a row.
// Reading the aggregate back is the opposite question with the opposite answer,
// and putting the two behind one router would mean either exposing traffic
// figures to the public or shutting anonymous visitors out of the log.
//
// Not on routes/admin.js either, for two reasons: that router is about accounts
// and this is not one, and it opens with requireConfig, which refuses every
// call until DATABASE_URL is set. This falls back to the local SQLite audit
// log, which needs no such configuration.
const express = require('express');
const { homePageSummary, summariseEvents, listActions } = require('../actionsDb');
const homeAnalytics = require('../homeAnalyticsDb');
const { authenticate, requireRole } = require('../requireRole');
const { PRIVILEGED_ROLES } = require('../accounts');

const router = express.Router();

// On the router, not the endpoint, so anything added here later inherits the
// guard instead of relying on someone remembering it.
router.use(authenticate, requireRole(...PRIVILEGED_ROLES));

// GET /api/homepage-analytics?days=30&tz=330
//
// `tz` is the reader's offset from UTC in minutes east, for the weekday-and-
// hour grid; every other figure is UTC.
//
// From the online copy when there is one: it holds every instance's events,
// where the local log holds only this machine's, since its last deploy. The
// local log answers when there is no database or it cannot be reached, so the
// panel degrades to partial figures rather than to an error. `source` says
// which one answered.
router.get('/', async (req, res) => {
  const { days, tz } = req.query;
  if (homeAnalytics.store.isConfigured()) {
    try {
      const events = await homeAnalytics.events();
      return res.json({ ...summariseEvents(events, { days, tz }), source: 'online' });
    } catch (err) {
      console.warn('[homepage-analytics] online copy unavailable, using the local log:', err.message);
    }
  }
  try {
    res.json({ ...homePageSummary({ days, tz }), source: 'local' });
  } catch (err) {
    console.error('homePageSummary failed:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/homepage-analytics/online — is the mirror configured, and how much
// is in it? Answers rather than refuses when there is no database, because
// "not set up" is the useful answer to that question.
router.get('/online', async (req, res) => {
  try {
    res.json(await homeAnalytics.status());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/homepage-analytics/online — copy the local log across.
//
// Idempotent: the rows are keyed on this log's id and the row id, so pressing it twice
// copies nothing twice. That is what makes it safe as a button rather than a
// migration somebody has to be told to run once.
router.post('/online', async (req, res) => {
  try {
    const rows = listActions({ limit: 20000 });
    res.json(await homeAnalytics.backfill(rows));
  } catch (err) {
    // No database configured is a setup answer, not a server fault — the same
    // 501 the other online routes give.
    const unset = /No online database configured/.test(err.message);
    res.status(unset ? 501 : 500).json({ error: err.message });
  }
});

module.exports = router;
