'use strict';

// Runs one load-tool process to completion: the part both performance engines
// (testrunner/jmeter.js, testrunner/k6.js) share once each has written its own
// plan to disk. Spawned without a shell, every output line streamed to the
// caller's log, and a wall-clock cap that stops it.

const { spawn } = require('child_process');

// How long a stopped process gets to write its partial results (JMeter's .jtl,
// k6's summary and dashboard) before it is killed outright. Long enough for
// that, short enough that a tool ignoring the signal stops generating load.
const KILL_GRACE_MS = 10_000;

/**
 * Asks a running process to stop, then makes sure it does.
 *
 * SIGTERM first so the tool can flush what it has collected; on Windows there
 * is no such signal and kill() is already a hard stop. The escalation is what
 * keeps a run this server reports as "stopped" from carrying on in the
 * background when a sampler is stuck mid-request.
 *
 * @param {import('child_process').ChildProcess} child
 */
function stopProcess(child) {
  if (child.exitCode !== null) return;
  child.kill(process.platform === 'win32' ? undefined : 'SIGTERM');
  setTimeout(() => {
    if (child.exitCode === null) child.kill('SIGKILL');
  }, KILL_GRACE_MS).unref();
}

/**
 * Spawns `exe args` in `cwd` and resolves once it exits.
 *
 * @param {{exe: string, args: string[], cwd: string, env?: NodeJS.ProcessEnv,
 *   timeoutMs: number, onLog: (line: string) => void,
 *   onSpawn?: (child: import('child_process').ChildProcess) => void}} opts
 * @returns {Promise<{code: number|null, signal: string|null, timedOut: boolean}>}
 *   never rejects: a failed spawn is logged and settles with a non-zero code.
 */
function runProcess({ exe, args, cwd, env, timeoutMs, onLog, onSpawn }) {
  return new Promise((resolve) => {
    const child = spawn(exe, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    if (onSpawn) onSpawn(child);

    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      onLog(`[timeout] run exceeded ${Math.round(timeoutMs / 1000)}s — stopping it`);
      stopProcess(child);
    }, timeoutMs);

    const onData = (b) => {
      for (const line of b.toString().split(/\r?\n/)) {
        if (line.trim()) onLog(line.trimEnd());
      }
    };
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    // 'close' still follows an 'error', so the promise settles exactly once
    // there rather than on whichever of the two fires first.
    child.on('error', (err) => onLog(`spawn failed: ${err.message}`));
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      resolve({ code, signal, timedOut });
    });
  });
}

module.exports = { runProcess, stopProcess };
