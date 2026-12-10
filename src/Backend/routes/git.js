// /api/git: Project → Git, against the repository connected in Settings →
// Connectors → GitHub. See ../githubRepo.js for what each call does and why a
// push never touches the default branch.
//
// Every signed-in account, not only Super Admins: connecting the repository is
// the privileged act, and using it is the point of connecting it. Pushing is
// refused while impersonating, so a Super Admin acting as someone cannot
// commit in their name.
const express = require('express');
const { authenticate, refuseWhileImpersonating } = require('../requireRole');
const { requireConfig } = require('../accounts');
const github = require('../githubRepo');

const router = express.Router();
router.use(requireConfig, authenticate);

/** Answers with the error's own status when it has one, else 500. */
const fail = (res, err) => res.status(err.status || 500).json({ error: err.message });

/** Wraps an async handler so every route reports failures the same way. */
const handle = (fn) => async (req, res) => {
  try {
    res.json(await fn(req));
  } catch (err) {
    fail(res, err);
  }
};

// GET /api/git/status: the connected repository, or why there is none.
router.get('/status', handle(() => github.status()));

// GET /api/git/branches
router.get('/branches', handle(async () => ({ branches: await github.branches() })));

// GET /api/git/commits?branch=name
router.get('/commits', handle(async (req) => ({ commits: await github.commits(String(req.query.branch || '')) })));

// POST /api/git/push { branch, message, files: [{ path, source }] }
router.post(
  '/push',
  refuseWhileImpersonating,
  handle(async (req) => github.push({ ...(req.body || {}), message: commitMessage(req) })),
);

// POST /api/git/pull-request { branch, title, body }
// The body says who asked, for the same reason the commit message does.
router.post(
  '/pull-request',
  refuseWhileImpersonating,
  handle(async (req) => {
    const body = String((req.body && req.body.body) || '').trim();
    return github.openPullRequest({
      ...(req.body || {}),
      body: `${body}${body ? '\n\n' : ''}Opened from TestExpress by ${req.account.email}.`,
    });
  }),
);

/** The message as typed, with who pushed it, since the token is shared. */
function commitMessage(req) {
  const typed = String((req.body && req.body.message) || '').trim() || 'Update generated tests';
  return `${typed}\n\nPushed from TestExpress by ${req.account.email}.`;
}

module.exports = router;
