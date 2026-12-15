const express = require('express');
const router = express.Router();
const qase = require('../qaseClient');
const generator = require('../storyToCases');
const { authenticate, identify } = require('../requireRole');
const { requireClaude, sendGenerationError } = require('../storyGen/ai');
const { resolveFor, withAccountCredentials } = require('../serviceCredentials');

// The two credentials are independent on purpose: generating cases needs only
// Claude, and pushing them needs only Qase. Half a configuration still gets you
// the half that works — generate and export CSV with no Qase token, or push
// hand-edited cases with no Anthropic key.
//
// Each comes from the caller's own key, their company's, or the server default
// (see serviceCredentials), so every route that uses one is signed-in only:
// an anonymous caller would otherwise spend the server's key.
//
// Answers 501 with setup instructions when a credential is absent, matching how
// the sheets and testrunner routers report a missing dependency — an
// unconfigured install should say what to do, not look like a server fault.

function checkQase(req, res, next) {
  if (qase.isConfigured()) return next();
  res.status(501).json({
    error: 'Qase not configured',
    setup: [
      'In Qase, open your avatar -> API tokens and create a token.',
      'Connect it as your own token in Settings → API tokens → MCP servers → Qase',
      '(a team owner\'s token is used by the whole team, and a Super Admin can set a default for everyone),',
      'or set QASE_API_TOKEN in src/Backend/.env and restart the backend.',
    ],
  });
}

const requireQase = [authenticate, withAccountCredentials('qase'), checkQase];

// A Qase failure is almost always the caller's — a stale token, a project code
// that does not exist, a suite id from another project. 502 would blame the
// server for it, so pass Qase's own wording through with a 400 and reserve 502
// for the transport actually failing.
const qaseFail = (res, err, what) => {
  console.error(`${what} failed:`, err.message);
  const transport = /fetch failed|ENOTFOUND|ECONNREFUSED|ETIMEDOUT/i.test(err.message);
  res.status(transport ? 502 : 400).json({ error: err.message });
};

// GET /api/qase  — which half of the pipeline is usable, for this caller.
// Open to anonymous callers (they see the server default), so the status line
// never answers 401 and signs a stale page out.
router.get('/', identify, async (req, res) => {
  const email = req.account && req.account.email;
  const configured = async (id) => {
    try {
      return (await resolveFor(email, id)).source !== 'none';
    } catch {
      return false;
    }
  };
  const [claude, qaseReady] = await Promise.all([configured('anthropic'), configured('qase')]);
  res.json({
    claude: { configured: claude, model: generator.MODEL },
    qase: { configured: qaseReady },
  });
});

// POST /api/qase/generate  — user story in, reviewable cases out. Nothing is
// written anywhere: the browser holds the result until you push or export it.
router.post('/generate', authenticate, requireClaude, async (req, res) => {
  const { title, story, acceptanceCriteria, context, count } = req.body || {};
  if (!title || !story) {
    return res.status(400).json({ error: 'title and story are both required' });
  }
  try {
    const result = await generator.generateCases({ title, story, acceptanceCriteria, context, count });
    res.json(result);
  } catch (err) {
    // Not a 401 for a rejected key: the browser reads any 401 as a lost session.
    sendGenerationError(res, err);
  }
});

// GET /api/qase/projects  — for the project dropdown
router.get('/projects', requireQase, async (req, res) => {
  try {
    res.json(await qase.listProjects());
  } catch (err) {
    qaseFail(res, err, 'listProjects');
  }
});

// GET /api/qase/suites/:code  — for the suite dropdown
router.get('/suites/:code', requireQase, async (req, res) => {
  try {
    res.json(await qase.listSuites(req.params.code));
  } catch (err) {
    qaseFail(res, err, `listSuites(${req.params.code})`);
  }
});

// GET /api/qase/import/:code[?suiteId=N]  — a project's suites and cases, for
// Test Cases → Import from Qase. Read-only on the Qase side; the browser merges
// the result into its own cases and folders.
router.get('/import/:code', requireQase, async (req, res) => {
  const code = req.params.code;
  const suiteId = req.query.suiteId ? Number(req.query.suiteId) : undefined;
  try {
    const [projects, suites, result] = await Promise.all([qase.listProjects(), qase.listSuites(code), qase.listCases(code, suiteId)]);
    const project = projects.find((p) => p.code === code) || { code, title: code };
    res.json({ project, suites, ...result });
  } catch (err) {
    qaseFail(res, err, `import from ${code}`);
  }
});

// POST /api/qase/push  — create the reviewed cases in Qase.
//
// newSuiteTitle creates the suite first and files the cases into it, so a story
// becomes a named suite in one call. Passing an existing suiteId instead files
// them there; passing neither leaves them at the project root, which is what
// Qase does with a suite-less case.
router.post('/push', requireQase, async (req, res) => {
  const { code, cases, suiteId, newSuiteTitle, suiteDescription } = req.body || {};
  if (!code) return res.status(400).json({ error: 'code (Qase project code) is required' });
  if (!Array.isArray(cases) || cases.length === 0) {
    return res.status(400).json({ error: 'cases must be a non-empty array' });
  }

  try {
    let targetSuite = suiteId || null;
    let createdSuite = null;
    if (!targetSuite && newSuiteTitle) {
      targetSuite = await qase.createSuite(code, newSuiteTitle, suiteDescription);
      createdSuite = { id: targetSuite, title: newSuiteTitle };
    }
    const ids = await qase.bulkCreateCases(code, cases, targetSuite);
    res.json({ ids, count: ids.length, suiteId: targetSuite, createdSuite });
  } catch (err) {
    qaseFail(res, err, `push to ${code}`);
  }
});

module.exports = router;
