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
const { getDefaultProvider, setDefaultProvider, serverReady } = require('../ai/choice');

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
      // Which AI writes tests for anyone without their own Claude key: the
      // chosen default (null: first connected) and the providers that can be chosen.
      ai: { defaultProvider: await getDefaultProvider(), ready: serverReady() },
    });
  } catch (err) {
    fail(res, err);
  }
});

// PUT /api/connectors/default-ai {provider}: the AI that writes tests by default; null for "first connected".
// Before PUT /:id, which would otherwise take "default-ai" for an app id.
router.put('/default-ai', async (req, res) => {
  try {
    const provider = (req.body && req.body.provider) || null;
    if (provider && !serverReady().includes(provider)) {
      res.status(400).json({ error: 'Connect that AI before making it the default.' });
      return;
    }
    await setDefaultProvider(provider);
    res.json({ defaultProvider: provider });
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

/**
 * GET /api/connector-catalog: the apps TestExpress can connect to, for the
 * public home page. Open to anyone, unlike the router above, so it carries only
 * what the product supports (name, category, description), never what any
 * organisation has connected or which fields hold its credentials.
 */
const publicCatalogRouter = express.Router();
publicCatalogRouter.get('/', (req, res) => {
  res.json({ catalog: publicCatalog().map(({ id, name, category, description }) => ({ id, name, category, description })) });
});

module.exports = router;
module.exports.publicCatalogRouter = publicCatalogRouter;
