// /api/connectors: the apps a Super Admin has connected (Claude, Qase, Google
// Sheets, Jira, Slack, GitHub, TestRail), managed from Settings → Connectors.
//
// Super Admin only, for every route: a connector holds an organisation's
// credentials, and even reading which apps are connected says something about
// the organisation that an ordinary account has no need to know.
const express = require('express');
const { authenticate, requireRole } = require('../requireRole');
const { PRIVILEGED_ROLES, requireConfig } = require('../accounts');
const { publicCatalog } = require('../connectorCatalog');
const secrets = require('../connectorSecrets');
const connectors = require('../connectorsDb');
const serviceCredentials = require('../serviceCredentials');

const router = express.Router();
router.use(requireConfig, authenticate, requireRole(...PRIVILEGED_ROLES));

/** Answers with the error's own status when it has one, else 500. */
const fail = (res, err) => res.status(err.status || 500).json({ error: err.message });

// GET /api/connectors: the catalog, what is connected, and whether credentials can be stored.
router.get('/', async (req, res) => {
  try {
    res.json({
      catalog: publicCatalog(),
      connections: await connectors.list(),
      encryptionReady: secrets.isReady(),
    });
  } catch (err) {
    fail(res, err);
  }
});

// PUT /api/connectors/:id: connect an app or update it. Blank secrets keep the stored ones.
// The refresh makes a new Claude, Qase or Sheets credential live at once, with no restart.
router.put('/:id', async (req, res) => {
  try {
    const connection = await connectors.save(req.params.id, req.body || {}, req.account.email);
    await serviceCredentials.refresh();
    res.json({ connection });
  } catch (err) {
    fail(res, err);
  }
});

// POST /api/connectors/:id/test: with a body, test the form without saving; without, test what is saved.
router.post('/:id/test', async (req, res) => {
  try {
    const input = req.body && Object.keys(req.body).length ? req.body : null;
    res.json({ result: await connectors.test(req.params.id, input) });
  } catch (err) {
    fail(res, err);
  }
});

// DELETE /api/connectors/:id: disconnect, deleting the stored credentials.
router.delete('/:id', async (req, res) => {
  try {
    const removed = await connectors.remove(req.params.id);
    // Drops back to the env var (if any) for a disconnected service.
    await serviceCredentials.refresh();
    res.json({ removed });
  } catch (err) {
    fail(res, err);
  }
});

module.exports = router;
