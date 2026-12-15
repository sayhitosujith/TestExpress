// What the Jira flow sends out for one test: the files of its pull request, its
// single-run report, and the comment it leaves on the issue.
//
// Each issue's test goes in a folder of its own, tests/jira/<KEY>, with its own
// page objects beside it. Not tests/pages: the pages there are built from every
// test in the workspace at once (see ./workspaceFiles), and pushing one test's
// LoginPage over them would delete the methods every other spec calls.
//
// CommonJS and free of React and the DOM, like its neighbours.
const { toMobilewrightPom, toPlaywrightPom } = require('./pom');
const { MOBILE_CONFIG_NAME, mobilewrightConfigSource } = require('./mobileSpec');
const { plainStep } = require('./reportSteps');
const { ownerLabel, ownerOf } = require('./spec');

/** Where an issue's files live in the repository. */
const jiraDir = (key) => `tests/jira/${key}`;

/** The branch an issue's pull request comes from. */
const jiraBranch = (key) => `test/${key}`;

/** "4.2s" or "1m 05s". */
const duration = (ms) => {
  const s = Math.round((ms || 0) / 100) / 10;
  if (s < 60) return `${s}s`;
  return `${Math.floor(s / 60)}m ${String(Math.round(s % 60)).padStart(2, '0')}s`;
};

/** "PASSED" or "FAILED", from a run report. */
const verdict = (run) => (run && run.status === 'failed' ? 'FAILED' : 'PASSED');

/**
 * The step results of a run, whichever shape it was stored in: a single pass
 * keeps `steps`, a data-driven one keeps `iterations` (see Recorder.play).
 */
const stepsOf = (run) => (run.steps ? run.steps : (run.iterations || []).flatMap((it) => it.steps || []));

/**
 * The data ./reportDoc's toReportHtml takes, for one test and one run.
 *
 * @param {{test: object, run: object, suite?: string, browserName?: string, shot?: object|null, owner?: string}} input
 *   `owner` is used when the test records none (a test case passes its assignee).
 *   `shot` is the failed step's capture (see ./reportShot), when the caller has read it.
 * @returns {object}
 */
function singleRunReport({ test, run, suite, browserName, shot = null, owner }) {
  const passed = run.status !== 'failed';
  return {
    generatedAt: Date.now(),
    totals: { tests: 1, runs: 1, rate: passed ? 100 : 0, flaky: 0, healed: run.healed || 0 },
    failures: [],
    rows: [
      {
        name: test.name,
        suite: suite || '',
        tags: test.tags || [],
        latest: { status: run.status, durationMs: run.durationMs, startedAt: run.startedAt },
        browser: browserName || '',
        owner: ownerOf(test) ? ownerLabel(ownerOf(test)) : owner || '',
        os: run.os || '',
        passed: passed ? 1 : 0,
        total: 1,
        flaky: 0,
        steps: run.steps ? run.steps.map(plainStep) : null,
        iterations: run.iterations
          ? run.iterations.map((it) => ({ label: it.label || null, status: it.status, steps: (it.steps || []).map(plainStep) }))
          : null,
        shotIteration: run.iterations ? run.shotIteration || 0 : null,
        shot,
        history: [{ status: run.status, startedAt: run.startedAt, durationMs: run.durationMs }],
      },
    ],
  };
}

/**
 * The pull request's files: the test as a Page Object Model, plus its report
 * when it has been run.
 *
 * @param {{key: string, test: object, startUrl: string, dataSet: object|null,
 *   mobile: boolean, mobileApp?: string, platform?: string, reportHtml?: string|null}} input
 * @returns {{path: string, source: string}[]}
 */
function jiraFiles({ key, test, startUrl, dataSet, mobile, mobileApp, platform, reportHtml }) {
  const dir = jiraDir(key);
  const files = [];
  if (mobile) {
    const pom = toMobilewrightPom(test, mobileApp, dataSet);
    files.push({ path: `${dir}/${pom.spec.fileName}`, source: pom.bundle });
    files.push({ path: `${dir}/${MOBILE_CONFIG_NAME}`, source: mobilewrightConfigSource(platform) });
  } else {
    const pom = toPlaywrightPom(test, startUrl, dataSet, { pagesDir: './pages' });
    files.push({ path: `${dir}/${pom.spec.fileName}`, source: pom.spec.source });
    pom.pages.forEach((p) => files.push({ path: `${dir}/pages/${p.fileName}`, source: p.source }));
  }
  if (reportHtml) files.push({ path: `${dir}/report.html`, source: reportHtml });
  return files;
}

/** One line on how a run went, for the pull request and the Jira comment. */
function runLine(run) {
  if (!run) return 'Not run yet.';
  const n = stepsOf(run).length;
  return `${verdict(run)}: ${n} step${n === 1 ? '' : 's'} in ${duration(run.durationMs)}${run.browser ? ` on ${run.browser}` : ''}.`;
}

/**
 * The pull request's title and description.
 *
 * @param {{issue: {key: string, url: string, summary?: string}, test: object, run: object|null, files: object[]}} input
 * @returns {{title: string, body: string}}
 */
function pullRequestText({ issue, test, run, files }) {
  return {
    title: `${issue.key}: ${test.name}`,
    body: [
      `Automated test for [${issue.key}](${issue.url})${issue.summary ? `: ${issue.summary}` : ''}.`,
      `**Latest run:** ${runLine(run)}`,
      `**Files**\n${files.map((f) => `- \`${f.path}\``).join('\n')}`,
    ].join('\n\n'),
  };
}

/**
 * The comment left on the issue once the pull request is open.
 *
 * @param {{test: object, run: object|null, prUrl: string}} input
 * @returns {string}
 */
function jiraComment({ test, run, prUrl }) {
  return [`Automated test "${test.name}" — ${runLine(run)}`, `Pull request: ${prUrl}`].join('\n');
}

module.exports = { jiraDir, jiraBranch, jiraFiles, singleRunReport, pullRequestText, jiraComment, runLine, verdict };
