// /api/my-connectors: an account's own Claude and Qase keys, from Settings →
// API tokens → Connectors.
//
// Any signed-in account, on any plan: bringing your own key costs the server
// nothing. A team owner's key is the "company key" every member of the team
// falls back to (see serviceCredentials.resolveFor), so there is no separate
// company record to manage -- the owner connects theirs here like anyone else.
//
// A Super Admin links a key for someone else by logging in as them; the record
// then says who really saved it (connectedBy), not the account it belongs to.
const express = require('express');
const { authenticate } = require('../requireRole');
const { requireConfig } = require('../accounts');
const { byId, publicCatalog } = require('../connectorCatalog');
const secrets = require('../connectorSecrets');
const connectors = require('../connectorsDb');
const teamDb = require('../teamDb');
const { ACCOUNT_SERVICES, resolveFor } = require('../serviceCredentials');

const router = express.Router();
router.use(requireConfig, authenticate);

const fail = (res, err) => res.status(err.status || 500).json({ error: err.message });

/** Refuses ids that have no personal key: every other connector is the server's alone. */
function accountService(req, res, next) {
  if (ACCOUNT_SERVICES[req.params.id] && byId(req.params.id)) return next();
  res.status(404).json({ error: 'That app does not take a personal key.' });
}

/**
 * The apps a Super Admin connected for everyone, as any account may see them:
 * what the app is, who added it, when, and whether its last test passed. No
 * settings or secrets: a Jira site or a Slack channel says more about the
 * organisation than a customer needs to know.
 */
async function providedApps() {
  return (await connectors.list())
    .map((c) => {
      const entry = byId(c.id);
      return {
        id: c.id,
        name: entry.name,
        category: entry.category,
        description: entry.description,
        connectedBy: c.connectedBy,
        updatedAt: c.updatedAt,
        working: c.lastTest ? c.lastTest.ok : null,
      };
    });
}

const actorOf = (req) => (req.impersonatedBy && req.impersonatedBy.email) || req.account.email;

// GET /api/my-connectors: per service, the caller's own key, their company's,
// whether a server default exists, and which of those their requests use; plus
// the apps a Super Admin connected for everyone (providedApps).
router.get('/', async (req, res) => {
  const email = req.account.email;
  try {
    const [team, members] = await Promise.all([teamDb.teamOf(email), teamDb.members(email)]);
    const companyOwner = (team && team.ownerEmail) || null;
    const catalog = publicCatalog().filter((e) => ACCOUNT_SERVICES[e.id]);
    const services = await Promise.all(
      catalog.map(async (entry) => {
        const [mine, company, resolved] = await Promise.all([
          connectors.one(entry.id, email),
          companyOwner ? connectors.one(entry.id, companyOwner) : null,
          resolveFor(email, entry.id),
        ]);
        return {
          entry,
          mine,
          company: companyOwner ? { owner: companyOwner, connected: !!company } : null,
          using: resolved.source,
        };
      }),
    );
    res.json({ services, provided: await providedApps(), sharedWith: members.length, encryptionReady: secrets.isReady() });
  } catch (err) {
    fail(res, err);
  }
});

// PUT /api/my-connectors/:id: connect or update the caller's own key. Blank secrets keep the stored ones.
router.put('/:id', accountService, async (req, res) => {
  try {
    res.json({ connection: await connectors.save(req.params.id, req.body || {}, actorOf(req), req.account.email) });
  } catch (err) {
    fail(res, err);
  }
});

// POST /api/my-connectors/:id/test: with a body, test the form without saving; without, test what is saved.
router.post('/:id/test', accountService, async (req, res) => {
  try {
    const input = req.body && Object.keys(req.body).length ? req.body : null;
    res.json({ result: await connectors.test(req.params.id, input, req.account.email) });
  } catch (err) {
    fail(res, err);
  }
});

// DELETE /api/my-connectors/:id: disconnect the caller's own key; their requests fall back to the next one.
router.delete('/:id', accountService, async (req, res) => {
  try {
    res.json({ removed: await connectors.remove(req.params.id, req.account.email) });
  } catch (err) {
    fail(res, err);
  }
});

module.exports = router;
