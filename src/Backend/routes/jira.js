// /api/jira: the Jira test flow, against the site connected in Settings →
// Connectors → Jira. See ../jiraClient.js for why only these two calls exist.
//
// Every signed-in account, as with /api/git: connecting Jira is the privileged
// act. Commenting is refused while impersonating, because the comment is posted
// under the organisation's Jira account on someone else's behalf.
const express = require('express');
const { authenticate, refuseWhileImpersonating } = require('../requireRole');
const { requireConfig } = require('../accounts');
const jira = require('../jiraClient');

const router = express.Router();
router.use(requireConfig, authenticate);

/** Wraps an async handler so every route reports failures the same way. */
const handle = (fn) => async (req, res) => {
  try {
    res.json(await fn(req));
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
};

// GET /api/jira/issue/PROJ-123: the issue as a story to write a test from.
router.get('/issue/:key', handle((req) => jira.getIssue(req.params.key)));

// POST /api/jira/issue/PROJ-123/comment { text }
// Signed with who sent it, since the Jira account is shared.
router.post(
  '/issue/:key/comment',
  refuseWhileImpersonating,
  handle((req) => {
    const text = String((req.body && req.body.text) || '').trim();
    return jira.addComment(req.params.key, text && `${text}\nPosted from TestExpress by ${req.account.email}.`);
  }),
);

module.exports = router;
