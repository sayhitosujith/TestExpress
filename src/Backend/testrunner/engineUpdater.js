// Applies an engine update a Super Admin approved in Settings → Skills: runs
// npm (and, for Playwright, the browser download) in the backend folder, or
// the engine's own installer (k6), and reports progress. One update at a
// time, because two npm installs in the same folder corrupt each other's
// node_modules.
//
// An npm package only takes effect after the backend restarts, because the
// running process keeps the modules it loaded; the plan says whether a
// restart is due, and the status passes that on.
const path = require('path');
const { spawn } = require('child_process');

const BACKEND_DIR = path.join(__dirname, '..');
const STEP_TIMEOUT_MS = 15 * 60 * 1000;
const LOG_LINES = 40;
// Only these reach a shell (Windows needs one to run npm.cmd), so anything that
// is not a plain package@version or a fixed word is refused outright.
const SAFE_ARG = /^(@?[a-z0-9][a-z0-9._/-]*(@\d+\.\d+\.\d+)?)$/;

let job = { state: 'idle' };

/** The current or last update: state, engine, version, recent output, and whether a restart is due. */
function updateStatus() {
  return { ...job, log: job.log ? job.log.slice(-LOG_LINES) : [] };
}

/** Runs one argv in the backend folder, appending its output to the job log. */
function runStep(argv) {
  return new Promise((resolve, reject) => {
    if (!argv.every((a) => SAFE_ARG.test(a))) return reject(new Error(`refused to run: ${argv.join(' ')}`));
    job.log.push(`$ ${argv.join(' ')}`);
    // Windows can only run npm.cmd through a shell, which takes one command
    // line; safe to join because every argument passed SAFE_ARG above.
    const options = { cwd: BACKEND_DIR, env: process.env };
    const child = process.platform === 'win32'
      ? spawn(argv.join(' '), { ...options, shell: true })
      : spawn(argv[0], argv.slice(1), options);
    const timer = setTimeout(() => child.kill(), STEP_TIMEOUT_MS);
    const take = (chunk) => {
      for (const line of String(chunk).split(/\r?\n/)) if (line.trim()) job.log.push(line.trimEnd());
      if (job.log.length > 400) job.log.splice(0, job.log.length - 400);
    };
    child.stdout.on('data', take);
    child.stderr.on('data', take);
    child.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(signal ? `${argv.join(' ')} was stopped (${signal}), likely after ${STEP_TIMEOUT_MS / 60000} minutes` : `${argv.join(' ')} exited with code ${code}`));
    });
  });
}

/**
 * Starts applying `plan` (from engineVersions.updatePlan) in the background.
 *
 * @returns {object} the new status.
 * @throws {Error & {status: number}} 409 when an update is already running.
 */
function startUpdate(plan, by) {
  if (job.state === 'running') {
    throw Object.assign(new Error(`${job.name} ${job.version} is still being installed. Wait for it to finish.`), { status: 409 });
  }
  job = { state: 'running', id: plan.id, name: plan.name, version: plan.version, by, startedAt: Date.now(), log: [] };
  const current = job;
  (async () => {
    try {
      if (plan.argv) for (const step of plan.argv) await runStep(step);
      else await plan.install(plan.version, (line) => current.log.push(line));
      const onDisk = plan.onDisk();
      if (onDisk !== plan.version) throw new Error(`the install finished, but ${plan.name} is now ${onDisk || 'missing'}, not ${plan.version}`);
      Object.assign(current, { state: 'done', restartRequired: plan.restartRequired, finishedAt: Date.now() });
    } catch (err) {
      current.log.push(`✖ ${err.message}`);
      Object.assign(current, { state: 'failed', error: err.message, finishedAt: Date.now() });
    }
  })();
  return updateStatus();
}

module.exports = { startUpdate, updateStatus };
