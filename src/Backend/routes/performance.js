'use strict';

// Performance testing for TestExpress: the run lifecycle (start, poll, stop,
// report) around Grafana k6 (testrunner/k6.js). A batch job rather than a
// session like testrunner.js and mobile.js: a load test is one long process
// whose result only exists once it ends, so the client starts it and polls.
// Mounted at /api/performance.
//
// Gated to any signed-in account whose plan carries the "performance"
// capability (Pro and up — see paymentOptions.json), enforced with
// requirePlan the same way src/api/corporate.js's routes are: the browser's
// own check in src/plans.js is what draws the pricing page, this is what
// actually refuses the request, because a client that could name its own
// plan could name the top one.
//
// Signing in is not enough on its own, unlike the other two engines.
// Playwright and Mobilewright can only ever do what a recorded step already does —
// click, fill, navigate. This is the first engine that originates real,
// sustained network load against a target the caller names, which makes an
// open version of it a DDoS-as-a-service endpoint; restricting it to paying
// tiers is a real control, not just a pricing decision, and the
// thread/loop/duration caps and concurrency limit further down are what keep
// one account from doing real damage even within that. A target allow-list
// and per-account rate limiting are the next real controls if this needs
// tightening further — see the comment on `normalisePlan` in
// testrunner/loadPlan.js for the baseline guard already in place. The plan is
// validated there, before k6 is involved.

const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const express = require('express');
const multer = require('multer');
const { authenticate } = require('../requireRole');
const { requirePlan } = require('../requirePlan');
const loadPlan = require('../testrunner/loadPlan');
const { stopProcess } = require('../testrunner/loadProcess');
const engine = require('../testrunner/k6');

// Mounted once and reused on every route below rather than re-created per
// route: same middleware instance, same capability id, one place to change
// if this ever needs to move to a different tier.
const requirePerformancePlan = requirePlan('performance');

const router = express.Router();

// `authenticate` and `requirePerformancePlan` are applied per-route below
// rather than with a blanket `router.use`, because the report route at the
// bottom deliberately has neither — see the comment there for why.

// Uploaded CSVs for {{colName}} data sets. Named by a fresh id rather than
// the upload's own filename: a crafted name in the upload must not be able to
// steer where it lands on disk.
const DATA_SET_DIR = path.join(os.tmpdir(), 'testexpress-perf-datasets');
const uploadCsv = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => fs.mkdir(DATA_SET_DIR, { recursive: true }, (err) => cb(err, DATA_SET_DIR)),
    filename: (req, file, cb) => cb(null, `${crypto.randomUUID()}.csv`),
  }),
  // A few thousand short rows fits easily well under 1MB; this is generous
  // headroom, not a sizing target — MAX_DATA_SET_ROWS is the real cap.
  limits: { fileSize: 2 * 1024 * 1024 },
});
// Kept independently of `runs` below: one CSV is commonly reused across
// several runs in the same session (tweak the load profile, run it again),
// so its lifetime is its own retention window rather than tied to any one
// run's.
const DATA_SET_RETENTION_MS = 4 * 60 * 60 * 1000;
/** @type {Map<string, {path: string, columns: string[], rowCount: number, uploadedAt: number}>} */
const dataSets = new Map();

// Wall-clock cap on a single run, independent of thread/loop counts: a plan
// that validated fine can still misbehave against a slow or hanging target,
// and the cap is what turns that into a run that ends rather than one that
// generates load indefinitely.
const RUN_TIMEOUT_MS = 5 * 60 * 1000;
// Only this many load tests actually generating traffic at once — the VPS
// this runs on also serves the rest of the API.
const MAX_CONCURRENT_RUNS = 2;
// How long a finished run's files stay on disk before the sweep reclaims
// them. Long enough to read the report after lunch, not so long that a busy
// day of runs fills the disk.
const RUN_RETENTION_MS = 2 * 60 * 60 * 1000;
const REAP_INTERVAL_MS = 10 * 60 * 1000;
const MAX_LOG_LINES = 100;

const WORK_ROOT = path.join(os.tmpdir(), 'testexpress-perf');

/** @type {Map<string, object>} */
const runs = new Map();

function activeCount() {
  let n = 0;
  for (const r of runs.values()) if (r.status === 'running') n += 1;
  return n;
}

function pushLog(run, line) {
  run.log.push(line);
  if (run.log.length > MAX_LOG_LINES * 2) run.log = run.log.slice(-MAX_LOG_LINES);
}

// Reassembles the URL a target's normalised {protocol, domain, port, path}
// came from, omitting the port when it is just the protocol's default —
// normaliseTarget always fills one in, but showing ":443" on every https
// target back to the person who typed a plain URL would read as if this
// module had changed what they asked for.
function targetUrlOf(r) {
  const defaultPort = r.protocol === 'https' ? '443' : '80';
  const port = r.port && r.port !== defaultPort ? `:${r.port}` : '';
  return `${r.protocol}://${r.domain}${port}${r.path}`;
}

function publicRun(run) {
  return {
    id: run.id,
    engine: run.engine,
    name: run.plan.name,
    status: run.status,
    // One row per target, in the order they were given — the client shows
    // "3 targets" or the full list from this rather than a single
    // targetUrl/method the way a one-target run used to report.
    targets: run.plan.requests.map((r) => ({ url: targetUrlOf(r), method: r.method })),
    threads: run.plan.threads,
    rampUpSeconds: run.plan.rampUpSeconds,
    loops: run.plan.loops,
    // Row count only, never the file path or its content — the client has no
    // legitimate use for either, and the columns are already known to it
    // from the /data-sets response that created this id.
    dataSetRows: run.plan.dataSet ? run.plan.dataSet.rowCount : null,
    startedAt: run.startedAt,
    finishedAt: run.finishedAt,
    error: run.error,
    log: run.log.slice(-40).join('\n'),
    summary: run.summary,
    hasReport: !!run.reportDir,
  };
}

/**
 * Runs a plan end to end and updates `run` in place as it goes.
 *
 * Not awaited by the route that starts it: the route answers as soon as the
 * run exists, and the client polls GET /runs/:id — see the module comment for
 * why this can't be a synchronous request/response like a single recorded step.
 */
async function execute(run, pre) {
  try {
    await fs.promises.mkdir(run.dir, { recursive: true });
    const { code, signal, timedOut, summary, reportDir } = await engine.run({
      pre,
      dir: run.dir,
      plan: run.plan,
      timeoutMs: RUN_TIMEOUT_MS,
      onLog: (line) => pushLog(run, line),
      onSpawn: (child) => {
        run.child = child;
      },
    });
    run.child = null;
    run.summary = summary;
    run.reportDir = reportDir;
    run.finishedAt = Date.now();

    if (run.cancelRequested) {
      run.status = 'cancelled';
      run.error = run.summary
        ? 'Cancelled — showing results from the samples collected before then.'
        : 'Cancelled before any sample completed.';
    } else if (timedOut) {
      run.status = run.summary ? 'done' : 'failed';
      run.error = run.summary
        ? `Stopped after ${Math.round(RUN_TIMEOUT_MS / 1000)}s — showing results from the samples collected before then.`
        : `Stopped after ${Math.round(RUN_TIMEOUT_MS / 1000)}s before any sample completed.`;
    } else if (code === 0 && run.summary) {
      run.status = 'done';
    } else {
      run.status = 'failed';
      run.error = signal
        ? `${engine.label} was killed (${signal}).`
        : `${engine.label} exited with code ${code}.` + (run.summary ? '' : ' No samples were recorded.');
    }
  } catch (err) {
    run.status = 'failed';
    run.error = err.message;
    run.finishedAt = Date.now();
  }
}

// ---- routes ----------------------------------------------------------

router.get('/capabilities', authenticate, requirePerformancePlan, (req, res) => {
  const pre = engine.preflight();
  const reason = pre.canRun ? undefined : pre.missing.join(' ');
  res.json({
    available: pre.canRun,
    reason,
    // For a frontend deployed before JMeter was removed: its picker reads this,
    // and opens on the first engine listed as available.
    engines: { k6: { label: engine.label, available: pre.canRun, reason } },
    limits: {
      maxThreads: loadPlan.MAX_THREADS,
      maxLoops: loadPlan.MAX_LOOPS,
      maxRampUpSeconds: loadPlan.MAX_RAMP_UP_SECONDS,
      maxTargets: loadPlan.MAX_TARGETS,
      maxDataSetRows: loadPlan.MAX_DATA_SET_ROWS,
      runTimeoutSeconds: RUN_TIMEOUT_MS / 1000,
      maxConcurrentRuns: MAX_CONCURRENT_RUNS,
    },
    activeRuns: activeCount(),
  });
});

// Uploads a CSV and parses/validates it up front — before it is ever handed
// to an engine, where a bad file would only surface minutes later as an
// opaque run failure, not a message naming the row and column at fault.
router.post('/data-sets', authenticate, requirePerformancePlan, uploadCsv.single('file'), (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: 'No file was uploaded.' });
    return;
  }
  const cleanup = () => fs.unlink(req.file.path, () => {});
  let rows;
  try {
    rows = loadPlan.parseCsv(fs.readFileSync(req.file.path, 'utf8'));
  } catch (err) {
    cleanup();
    res.status(400).json({ error: `Could not read that file: ${err.message}` });
    return;
  }
  let info;
  try {
    info = loadPlan.validateCsvRows(rows, (msg) => {
      const e = new Error(msg);
      e.status = 400;
      throw e;
    });
  } catch (err) {
    cleanup();
    res.status(err.status || 400).json({ error: err.message });
    return;
  }

  const id = crypto.randomUUID();
  dataSets.set(id, { path: req.file.path, columns: info.columns, rowCount: info.rowCount, uploadedAt: Date.now() });
  res.json({ id, columns: info.columns, rowCount: info.rowCount });
});

router.get('/runs', authenticate, requirePerformancePlan, (req, res) => {
  const list = [...runs.values()]
    .sort((a, b) => b.startedAt - a.startedAt)
    .slice(0, 50)
    .map(publicRun);
  res.json({ runs: list });
});

// `engine` in the body is ignored: every run is k6. A frontend from before
// JMeter was removed may still ask for "jmeter", and running its plan on k6
// answers it in the same shape, which beats refusing it.
router.post('/runs', authenticate, requirePerformancePlan, async (req, res) => {
  const pre = engine.preflight();
  if (!pre.canRun) {
    res.status(501).json({ error: pre.missing.join(' ') });
    return;
  }
  if (activeCount() >= MAX_CONCURRENT_RUNS) {
    res.status(429).json({ error: `Only ${MAX_CONCURRENT_RUNS} load tests may run at once — wait for one to finish.` });
    return;
  }

  let dataSet = null;
  if (req.body?.dataSetId) {
    dataSet = dataSets.get(req.body.dataSetId);
    if (!dataSet || !fs.existsSync(dataSet.path)) {
      res.status(400).json({ error: 'That data set was not found — it may have expired. Upload the CSV again.' });
      return;
    }
  }

  let plan;
  try {
    plan = loadPlan.normalisePlan(req.body, dataSet);
  } catch (err) {
    res.status(err.status || 400).json({ error: err.message });
    return;
  }
  // Every address the run could hit, including hosts filled in from the CSV,
  // checked before a single virtual user starts -- see targetProblem.
  const refused = await loadPlan.targetProblem(plan).catch((err) => `The targets could not be checked: ${err.message}`);
  if (refused) {
    res.status(400).json({ error: refused });
    return;
  }

  const id = crypto.randomUUID();
  const run = {
    id,
    engine: 'k6',
    plan,
    status: 'running',
    startedAt: Date.now(),
    finishedAt: null,
    error: null,
    summary: null,
    reportDir: null,
    log: [],
    dir: path.join(WORK_ROOT, id),
    child: null,
    cancelRequested: false,
  };
  runs.set(id, run);
  execute(run, pre); // not awaited — the client polls GET /runs/:id

  res.json(publicRun(run));
});

router.get('/runs/:id', authenticate, requirePerformancePlan, (req, res) => {
  const run = runs.get(req.params.id);
  if (!run) {
    res.status(404).json({ error: 'No such run.' });
    return;
  }
  res.json(publicRun(run));
});

router.delete('/runs/:id', authenticate, requirePerformancePlan, (req, res) => {
  const run = runs.get(req.params.id);
  if (!run) {
    res.status(404).json({ error: 'No such run.' });
    return;
  }
  if (run.status === 'running' && run.child) {
    run.cancelRequested = true;
    stopProcess(run.child);
  }
  res.json({ ok: true });
});

// Deliberately not behind `authenticate`, unlike every other route here — and
// not just because a browser navigation can't carry the bearer header the
// rest of the API needs (true, but solvable with a query-string token). The
// real reason is that a report is opened as a page: k6's dashboard is one
// self-contained index.html today, but anything a report page fetches on its
// own (a font, an image) goes out as an ordinary request that cannot carry a
// token, and threading one through generated HTML is fragile and more code
// than the report is worth protecting further.
//
// What protects it instead is the same thing that already protects
// /api/checkout (see routes/checkout.js): a 122-bit random id
// (crypto.randomUUID(), assigned in POST /runs above) standing in for a
// session. It is never guessable, and `GET /runs` — which is what could hand
// one to somebody who did not already have it — is itself behind
// `authenticate`. Knowing this URL already means you were an authenticated
// caller when the run was created or listed.
//
// A named RegExp route rather than a `*` wildcard segment: Express 5's
// wildcard syntax (path-to-regexp v6+) requires a named parameter for a
// multi-segment splat, and a RegExp route is one fewer place for that syntax
// to disagree with the Express version actually installed.
router.get(/^\/runs\/([^/]+)\/report(\/.*)?$/, (req, res) => {
  const run = runs.get(req.params[0]);
  if (!run || !run.reportDir) {
    res.status(404).json({ error: 'No report for this run.' });
    return;
  }
  // The bare .../report path gets a trailing slash, the way a static file
  // server treats a directory, so any relative reference inside the report
  // resolves against .../report/ rather than one level too high.
  if (req.params[1] === undefined) {
    res.redirect(302, `${req.originalUrl}/`);
    return;
  }
  const rel = (req.params[1] || '/index.html').replace(/^\/+/, '') || 'index.html';
  const root = path.resolve(run.reportDir);
  const full = path.resolve(root, rel);
  // The report dir's own files only: `rel` comes from the URL, and the report
  // has no reason to ever reference anything outside it.
  if (full !== root && !full.startsWith(root + path.sep)) {
    res.status(400).json({ error: 'Bad path.' });
    return;
  }
  res.sendFile(full, (err) => {
    if (err && !res.headersSent) res.status(404).json({ error: 'Not found.' });
  });
});

// ---- cleanup -----------------------------------------------------------

function reap() {
  const now = Date.now();
  for (const [id, run] of runs) {
    if (run.status === 'running') continue;
    if (!run.finishedAt || now - run.finishedAt < RUN_RETENTION_MS) continue;
    runs.delete(id);
    fs.rm(run.dir, { recursive: true, force: true }, () => {});
  }
  for (const [id, ds] of dataSets) {
    if (now - ds.uploadedAt < DATA_SET_RETENTION_MS) continue;
    dataSets.delete(id);
    fs.unlink(ds.path, () => {});
  }
}
setInterval(reap, REAP_INTERVAL_MS).unref();

module.exports = router;
