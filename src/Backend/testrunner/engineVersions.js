// The automation engines this backend drives tests with, and the versions
// installed. Shown in Settings → Skills so an admin can see what a run used
// without opening a terminal on the server.
//
// Each engine names a source (a Strategy): where its installed version is
// read from, where its newest release is published, and how an approved
// update is applied. npm packages come from node_modules and the npm registry
// and are installed with npm; k6 is a standalone binary, read by running it,
// checked against its GitHub releases and installed by testrunner/k6Install.js.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { findK6 } = require('./k6');
const { installK6, describeInstall } = require('./k6Install');

const LATEST_TTL_MS = 6 * 60 * 60 * 1000;
const latestCache = new Map();

/**
 * The newest release from `fetchLatest`, cached for six hours under `key`:
 * releases are rare, and the Skills tab should not wait on a registry every
 * time it opens. Null when the registry cannot be reached.
 */
async function cachedLatest(key, fetchLatest) {
  const hit = latestCache.get(key);
  if (hit && Date.now() - hit.at < LATEST_TTL_MS) return hit.version;
  try {
    const version = await fetchLatest();
    latestCache.set(key, { version, at: Date.now() });
    return version;
  } catch (err) {
    console.warn(`[engines] could not read the latest ${key} version: ${err.message}`);
    return null;
  }
}

async function fetchJson(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(5000), headers: { accept: 'application/json' } });
  if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}`);
  return res.json();
}

/**
 * The version of an installed npm package, or null when it is not installed.
 *
 * Read from disk along Node's own lookup paths rather than through
 * require('<pkg>/package.json'): mobilewright's "exports" map does not expose
 * that file, so require refuses it.
 */
function installedVersion(pkg) {
  for (const dir of require.resolve.paths(pkg) || []) {
    const file = path.join(dir, pkg, 'package.json');
    if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8')).version || null;
  }
  return null;
}

/**
 * An npm package the backend loads. What runs is read once: the process keeps
 * the modules it loaded at start, so a later `npm install` changes the files
 * on disk (`onDisk`) but not what runs (`installed`) until a restart.
 *
 * @param {string} pkg the package name.
 * @param {string[]} [after] a command to run once the package is installed.
 * @param {string} [slow] why the install takes a while, for the approval popup.
 */
function npmSource(pkg, after, slow) {
  let version;
  return {
    installed: () => (version === undefined ? (version = installedVersion(pkg)) : version),
    onDisk: () => installedVersion(pkg),
    latest: () => cachedLatest(pkg, async () => (await fetchJson(`https://registry.npmjs.org/${pkg}/latest`)).version),
    restartRequired: true,
    argv: (v) => [['npm', 'install', `${pkg}@${v}`], ...(after ? [after] : [])],
    steps: (v) => [`cd src/Backend && npm install ${pkg}@${v}`, ...(after ? [after.join(' ')] : [])],
    effects: (v) => [
      `Takes a few minutes${slow ? `, because ${slow}` : ''}.`,
      `Tests already running keep the current version. Restart the backend afterwards to start using ${v}.`,
      'src/Backend/package.json and package-lock.json change; commit them so the repository matches.',
    ],
  };
}

/**
 * The k6 binary, asked for its version on every read: each load test starts a
 * fresh k6, so a binary replaced on disk is in use at once, with no restart.
 * Null when k6 is not installed or does not answer.
 */
function k6Version() {
  const bin = findK6();
  if (!bin) return null;
  const out = spawnSync(bin, ['version'], { encoding: 'utf8', windowsHide: true, timeout: 5000 });
  const m = /v(\d+\.\d+\.\d+)/.exec(out.stdout || '');
  return m ? m[1] : null;
}

const k6Source = {
  installed: k6Version,
  onDisk: k6Version,
  latest: () =>
    cachedLatest('k6', async () => {
      const { tag_name: tag } = await fetchJson('https://api.github.com/repos/grafana/k6/releases/latest');
      return String(tag).replace(/^v/, '');
    }),
  restartRequired: false,
  install: installK6,
  steps: describeInstall,
  effects: () => [
    'Takes under a minute.',
    'Nothing is installed unless the download matches the SHA-256 k6 publishes with the release.',
    'Used from the next load test, with no restart. A load test already running finishes on the current version.',
    process.env.K6_PATH
      ? `K6_PATH is set (${process.env.K6_PATH}) and wins over this copy: unset it, or the update cannot take effect.`
      : 'Any k6 installed system-wide (e.g. in Program Files) is left as it is; this copy is used first.',
  ],
};

const ENGINES = [
  {
    id: 'playwright',
    name: 'Playwright',
    // A new Playwright only drives the browser builds made for it, so the
    // browsers have to be downloaded again after the package changes.
    source: npmSource('playwright', ['npx', 'playwright', 'install'], 'Playwright also downloads new Chromium, Firefox and WebKit builds'),
    purpose: 'Records and plays back web tests in Chromium, Firefox and WebKit.',
    notes: 'https://github.com/microsoft/playwright/releases',
    // The deployed image takes its browsers from the Playwright base image, not
    // from `npx playwright install`, so the tag has to move with the package.
    deploy: (v) =>
      `Deployed backend: set the base image in src/Backend/Dockerfile to mcr.microsoft.com/playwright:v${v}-jammy and playwright to ${v} in src/Backend/package.json, then push.`,
  },
  {
    id: 'mobilewright',
    name: 'Mobilewright',
    source: npmSource('mobilewright'),
    purpose: 'Records and plays back mobile tests on Android and iOS devices.',
    notes: 'https://www.npmjs.com/package/mobilewright?activeTab=versions',
    server: { name: 'mobilecli', source: npmSource('mobilecli') },
    deploy: (v) => `Deployed backend: set mobilewright to ${v} in src/Backend/package.json, then push.`,
  },
  {
    id: 'k6',
    name: 'k6',
    source: k6Source,
    purpose: 'Runs load and performance tests: virtual users, ramp-up and response times per URL.',
    notes: 'https://github.com/grafana/k6/releases',
    // The image downloads k6 at build time, and the home page quotes the version.
    deploy: (v) =>
      `Deployed backend: set K6_VERSION to ${v} in src/Backend/Dockerfile and K6_VERSION to "v${v}" in src/HomePage.js, then push.`,
  },
];

const ADVICE = {
  patch: 'Bug fixes only. Safe to apply.',
  minor: 'New features, backwards compatible. Re-run a smoke test after updating.',
  major: 'May break existing tests. Read the release notes and update on a branch first.',
};

/**
 * Each engine with its installed version (null when missing) and what it is for.
 *
 * @returns {{id: string, name: string, version: string|null, purpose: string,
 *   server?: {name: string, version: string|null}}[]}
 */
function installedEngines() {
  return ENGINES.map(({ id, name, purpose, source, server }) => ({
    id,
    name,
    purpose,
    version: source.installed(),
    ...(server ? { server: { name: server.name, version: server.source.installed() } } : {}),
  }));
}

/** Which part of a semver changed from `from` to `to`, or null when `to` is not newer. */
function bumpKind(from, to) {
  const a = String(from).split(/[.-]/).map(Number);
  const b = String(to).split(/[.-]/).map(Number);
  for (const [i, kind] of [[0, 'major'], [1, 'minor'], [2, 'patch']]) {
    if (b[i] > a[i]) return kind;
    if (b[i] < a[i]) return null;
  }
  return null;
}

/**
 * installedEngines() plus, for each engine with a newer release, an `update`:
 * the latest version, how big the change is, advice for that size, what
 * installing it does (`steps`) and what follows from that (`effects`), what to
 * change for the deployed backend, and where its release notes are.
 */
async function enginesWithUpdates() {
  return Promise.all(
    installedEngines().map(async (engine, i) => {
      const { source, notes, deploy } = ENGINES[i];
      const latest = engine.version ? await source.latest() : null;
      const kind = latest && bumpKind(engine.version, latest);
      if (!kind) return engine;
      return {
        ...engine,
        update: {
          latest,
          kind,
          advice: ADVICE[kind],
          steps: source.steps(latest),
          effects: source.effects(latest),
          deploy: deploy(latest),
          notes,
        },
      };
    }),
  );
}

/**
 * How to apply an engine's pending update, for testrunner/engineUpdater.js:
 * either `argv`, commands run in the backend folder, or `install`, a function
 * that does it in-process; plus `onDisk` to confirm the result and whether a
 * restart is needed to use it. Null when the engine is unknown or current.
 * Only ever the newest release the registry reported, so a caller cannot
 * choose the package or the version.
 *
 * @param {string} id engine id, e.g. "playwright".
 */
async function updatePlan(id) {
  const i = ENGINES.findIndex((e) => e.id === id);
  if (i < 0) return null;
  const engine = (await enginesWithUpdates())[i];
  if (!engine.update) return null;
  const { source } = ENGINES[i];
  const version = engine.update.latest;
  return {
    id,
    name: engine.name,
    version,
    argv: source.argv ? source.argv(version) : null,
    install: source.install || null,
    onDisk: source.onDisk,
    restartRequired: source.restartRequired,
  };
}

module.exports = { installedEngines, enginesWithUpdates, updatePlan, installedVersion };
