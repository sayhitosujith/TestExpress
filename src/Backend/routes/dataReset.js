// /api/data: the "clear all data" action and the epoch browsers check against.
// See ../dataReset.js for what is deleted, what is kept, and why browsers have
// to take part.
const express = require('express');
const { authenticate, requireRole, refuseWhileImpersonating } = require('../requireRole');
const { PRIVILEGED_ROLES, requireConfig } = require('../accounts');
const dataReset = require('../dataReset');

const router = express.Router();

// GET /api/data/epoch: when data was last cleared. Open, because a browser
// checks it before anyone has signed in (the sign-in screen's boot), and an
// instant reveals nothing.
router.get('/epoch', async (req, res) => {
  try {
    res.json({ clearedAt: await dataReset.clearedAt() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/data/scope: what a wipe deletes, for the confirmation screen.
router.get('/scope', requireConfig, authenticate, requireRole(...PRIVILEGED_ROLES), (req, res) => {
  res.json({
    postgres: dataReset.PG_TABLES,
    sqlite: dataReset.SQLITE_TABLES,
    sheets: dataReset.SHEET_TABS,
    confirmPhrase: dataReset.CONFIRM_PHRASE,
  });
});

// POST /api/data/wipe { confirm: "DELETE ALL DATA" }
// The phrase is checked here as well as in the dialog, so a stray request
// (a replayed call, a script) cannot wipe the database.
router.post(
  '/wipe',
  requireConfig,
  authenticate,
  requireRole(...PRIVILEGED_ROLES),
  refuseWhileImpersonating,
  async (req, res) => {
    if (!req.body || req.body.confirm !== dataReset.CONFIRM_PHRASE) {
      res.status(400).json({ error: `Type ${dataReset.CONFIRM_PHRASE} to confirm.` });
      return;
    }
    try {
      const result = await dataReset.wipeAll(req.account.email);
      console.warn(`[dataReset] all data cleared by ${req.account.email} at ${result.clearedAt}`);
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: `Nothing was deleted: ${err.message}` });
    }
  },
);

module.exports = router;
