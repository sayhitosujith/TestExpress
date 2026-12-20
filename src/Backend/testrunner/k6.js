'use strict';

// The performance engine: runs the normalised plan (testrunner/loadPlan.js)
// with Grafana k6. routes/performance.js calls preflight() to see whether k6
// is installed and run() to execute a plan.
//
// How the plan maps onto k6:
//   * each target is its own scenario, all starting together, each with
//     `threads` VUs running `loops` iterations (the per-vu-iterations
//     executor);
//   * ramp-up staggers each VU's first iteration evenly across rampUpSeconds,
//     rather than ramping a stage, because the plan fixes iterations per VU
//     and a ramping executor fixes duration instead;
//   * every scenario is tagged with its target index, and a no-op threshold on
//     each tagged metric makes k6 report it separately -- that is what fills
//     the per-request breakdown.
//
// On a self-hosted server, redirect hops are requests of their own in k6's
// counts, so a redirecting URL shows more samples than iterations. On a hosted
// one redirects are not followed at all (followRedirects false): k6 cannot
// check where a redirect points, and a public URL answering "302 to
// http://169.254.169.254/" would otherwise aim the whole load inward. The 3xx
// itself is then the measured response.
//
// The script itself is a fixed string. The caller's plan reaches it only as
// data (plan.json, rows.json, read with open()), never spliced into code, so
// nothing a user types can become JavaScript k6 executes.

const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { runProcess } = require('./loadProcess');
const { dataSetRows } = require('./loadPlan');
const { allowPrivateNetwork } = require('../privateNetwork');

// ---- discovery --------------------------------------------------------

/**
 * Where Settings → Skills installs k6 (testrunner/k6Install.js): a folder the
 * backend owns, so updating needs no admin rights and leaves any system-wide
 * k6 alone.
 */
const MANAGED_K6 = path.join(__dirname, '..', '.engines', 'k6', process.platform === 'win32' ? 'k6.exe' : 'k6');

/**
 * Locate a k6 binary: K6_PATH, then the copy Skills installed, then the usual
 * install locations, then PATH.
 *
 * k6 is one static Go binary with no runtime to find, so a path that exists
 * is a path that runs.
 *
 * @returns {string|null} an executable path, or the bare name when only PATH has it.
 */
function findK6() {
  const candidates = [
    process.env.K6_PATH,
    MANAGED_K6,
    '/usr/local/bin/k6',
    '/usr/bin/k6',
    'C:\\Program Files\\k6\\k6.exe',
  ].filter(Boolean);
  const found = candidates.find((p) => fs.existsSync(p));
  if (found) return found;
  try {
    const probe = spawnSync('k6', ['version'], { encoding: 'utf8', windowsHide: true });
    if (probe.status === 0) return 'k6';
  } catch {
    /* not on PATH */
  }
  return null;
}

/**
 * Can this machine run a k6 load test?
 *
 * @returns {{canRun: boolean, k6: string|null, missing: string[]}} `missing`
 *   holds the install steps the UI shows instead of the form.
 */
function preflight() {
  const k6 = findK6();
  return {
    canRun: !!k6,
    k6,
    missing: k6
      ? []
      : ['k6 is not installed. Install it from https://grafana.com/docs/k6/latest/set-up/install-k6/, or set K6_PATH to the binary.'],
  };
}

// ---- the script -----------------------------------------------------------

const SCRIPT = `import http from 'k6/http';
import exec from 'k6/execution';
import encoding from 'k6/encoding';
import { sleep } from 'k6';
import { SharedArray } from 'k6/data';

const PLAN = JSON.parse(open('./plan.json'));
const ROWS = new SharedArray('rows', () => (PLAN.hasData ? JSON.parse(open('./rows.json')) : []));

const scenarios = {};
const thresholds = {};
PLAN.targets.forEach((t, i) => {
  scenarios['t' + i] = {
    executor: 'per-vu-iterations',
    vus: PLAN.vus,
    iterations: PLAN.iterations,
    maxDuration: PLAN.maxDuration,
    exec: 'hit',
    env: { TARGET: String(i) },
    tags: { target: String(i) },
  };
  for (const m of ['http_req_duration', 'http_reqs', 'http_req_failed']) thresholds[m + '{target:' + i + '}'] = [];
});

export const options = {
  scenarios,
  thresholds,
  // k6's own default is 10.
  maxRedirects: PLAN.followRedirects ? 10 : 0,
  discardResponseBodies: true,
  summaryTrendStats: ['avg', 'min', 'med', 'max', 'p(90)', 'p(95)', 'p(99)'],
};

export function hit() {
  const index = Number(__ENV.TARGET);
  const t = PLAN.targets[index];
  if (exec.vu.iterationInScenario === 0 && PLAN.rampUpSeconds > 0) {
    // VU ids are handed out per scenario in a contiguous block, so this is the
    // VU's position within its own target's group.
    sleep((((exec.vu.idInTest - 1) % PLAN.vus) * PLAN.rampUpSeconds) / PLAN.vus);
  }
  // One advancing cursor per target, offset by target, so the targets walk the
  // file together rather than each replaying the same first rows.
  const row = ROWS.length
    ? ROWS[(exec.scenario.iterationInTest * PLAN.targets.length + index) % ROWS.length]
    : null;
  const fill = (s) => (row ? String(s).replace(/\\$\\{(\\w+)\\}/g, (m, k) => (k in row ? row[k] : m)) : s);

  const headers = {};
  for (const [k, v] of t.headers) headers[fill(k)] = fill(v);
  if (PLAN.auth && !Object.keys(headers).some((k) => k.toLowerCase() === 'authorization')) {
    headers.Authorization = 'Basic ' + encoding.b64encode(fill(PLAN.auth.username) + ':' + fill(PLAN.auth.password));
  }
  const url = t.protocol + '://' + fill(t.domain) + ':' + t.port + fill(t.path);
  http.request(t.method, url, t.body ? fill(t.body) : null, { headers, tags: { name: t.name } });
}

export function handleSummary(data) {
  return { 'summary.json': JSON.stringify(data) };
}
`;

/**
 * Writes the script and its data files into `dir`.
 *
 * CSV rows go in as objects keyed by column, parsed here with the same parser
 * the upload was validated with, so k6 needs no CSV handling of its own.
 */
function writeRunFiles(dir, plan, timeoutMs) {
  fs.writeFileSync(path.join(dir, 'script.js'), SCRIPT, 'utf8');
  const runPlan = {
    targets: plan.requests,
    vus: plan.threads,
    iterations: plan.loops,
    rampUpSeconds: plan.rampUpSeconds,
    auth: plan.auth,
    hasData: !!plan.dataSet,
    followRedirects: allowPrivateNetwork(),
    // A backstop past the route's own timeout, which is what normally stops an
    // overrunning run.
    maxDuration: `${Math.ceil(timeoutMs / 1000) + 60}s`,
  };
  fs.writeFileSync(path.join(dir, 'plan.json'), JSON.stringify(runPlan), 'utf8');
  if (plan.dataSet) {
    fs.writeFileSync(path.join(dir, 'rows.json'), JSON.stringify(dataSetRows(plan.dataSet)), 'utf8');
  }
}

// ---- results ----------------------------------------------------------------

/**
 * Turns k6's end-of-test data into the {overall, samplers} summary the UI
 * draws: one row for the whole run, one per target.
 *
 * @param {string} dir the run directory holding summary.json.
 * @param {object} plan the normalised plan, for each target's label.
 */
function readSummary(dir, plan) {
  let data;
  try {
    data = JSON.parse(fs.readFileSync(path.join(dir, 'summary.json'), 'utf8'));
  } catch {
    return null;
  }
  const metrics = data.metrics || {};
  const seconds = (data.state && data.state.testRunDurationMs ? data.state.testRunDurationMs : 0) / 1000;
  const row = (label, tag) => {
    const dur = metrics[`http_req_duration${tag}`] && metrics[`http_req_duration${tag}`].values;
    const reqs = metrics[`http_reqs${tag}`] && metrics[`http_reqs${tag}`].values;
    if (!dur || !reqs || !reqs.count) return null;
    const failed = metrics[`http_req_failed${tag}`] && metrics[`http_req_failed${tag}`].values;
    // http_req_failed is a Rate: its "passes" are the requests that failed.
    const errors = failed ? failed.passes : 0;
    return {
      label,
      samples: reqs.count,
      errors,
      errorPct: (errors / reqs.count) * 100,
      avgMs: Math.round(dur.avg),
      p90Ms: Math.round(dur['p(90)']),
      p95Ms: Math.round(dur['p(95)']),
      p99Ms: Math.round(dur['p(99)']),
      minMs: Math.round(dur.min),
      maxMs: Math.round(dur.max),
      throughputPerSec: seconds ? Math.round((reqs.count / seconds) * 100) / 100 : 0,
    };
  };
  const overall = row('Total', '');
  if (!overall) return null;
  const samplers = plan.requests.map((r, i) => row(r.name, `{target:${i}}`)).filter(Boolean);
  return { overall, samplers };
}

// ---- running ------------------------------------------------------------------

/**
 * Runs the plan with k6 and reports how it ended, the summary, and the folder
 * holding k6's HTML report.
 *
 * @param {{pre: object, dir: string, plan: object, timeoutMs: number,
 *   onLog: (line: string) => void, onSpawn?: Function}} opts `pre` is
 *   preflight()'s answer; `dir` an empty folder this run owns.
 * @returns {Promise<{code: number|null, signal: string|null, timedOut: boolean,
 *   summary: object|null, reportDir: string|null}>}
 *
 * The report is k6's own web dashboard, exported to one self-contained HTML
 * file when the test ends. Its live server is turned off (port -1): two runs
 * at once would otherwise fight over its fixed port, and nothing reads it.
 */
async function run({ pre, dir, plan, timeoutMs, onLog, onSpawn }) {
  const reportDir = path.join(dir, 'report');
  fs.mkdirSync(reportDir, { recursive: true });
  writeRunFiles(dir, plan, timeoutMs);

  const env = {
    ...process.env,
    K6_NO_USAGE_REPORT: 'true',
    K6_WEB_DASHBOARD: 'true',
    K6_WEB_DASHBOARD_PORT: '-1',
    // The default 10s sampling period skips the report for a run shorter than
    // that, which many smoke-level runs here are.
    K6_WEB_DASHBOARD_PERIOD: '1s',
    K6_WEB_DASHBOARD_EXPORT: path.join(reportDir, 'index.html'),
  };
  const ended = await runProcess({
    exe: pre.k6,
    args: ['run', '--no-color', 'script.js'],
    cwd: dir,
    env,
    timeoutMs,
    onLog,
    onSpawn,
  });
  const reported = fs.existsSync(path.join(reportDir, 'index.html'));
  return { ...ended, summary: readSummary(dir, plan), reportDir: reported ? reportDir : null };
}

module.exports = { label: 'k6', preflight, run, readSummary, findK6, MANAGED_K6 };
