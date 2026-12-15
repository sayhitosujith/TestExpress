// The automation engines this backend drives tests with, and the versions
// installed. Shown in Settings → Skills so an admin can see what a run used
// without opening a terminal on the server.
const fs = require('fs');
const path = require('path');

const ENGINES = [
  {
    id: 'playwright',
    name: 'Playwright',
    pkg: 'playwright',
    purpose: 'Records and plays back web tests in Chromium, Firefox and WebKit.',
    notes: 'https://github.com/microsoft/playwright/releases',
    // A new Playwright only drives the browser builds made for it, so the
    // browsers have to be downloaded again after the package changes.
    after: ['npx', 'playwright', 'install'],
    // The deployed image takes its browsers from the Playwright base image, not
    // from `npx playwright install`, so the tag has to move with the package.
    deploy: (v) =>
      `Deployed backend: set the base image in src/Backend/Dockerfile to mcr.microsoft.com/playwright:v${v}-jammy and playwright to ${v} in src/Backend/package.json, then push.`,
  },
  {
    id: 'mobilewright',
    name: 'Mobilewright',
    pkg: 'mobilewright',
    purpose: 'Records and plays back mobile tests on Android and iOS devices.',
    notes: 'https://www.npmjs.com/package/mobilewright?activeTab=versions',
    server: { name: 'mobilecli', pkg: 'mobilecli' },
    deploy: (v) => `Deployed backend: set mobilewright to ${v} in src/Backend/package.json, then push.`,
  },
];

const ADVICE = {
  patch: 'Bug fixes only. Safe to apply.',
  minor: 'New features, backwards compatible. Re-run a smoke test after updating.',
  major: 'May break existing tests. Read the release notes and update on a branch first.',
};

const LATEST_TTL_MS = 6 * 60 * 60 * 1000;
const latestCache = new Map();

/**
 * The version of an installed package, or null when it is not installed.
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

// Read once: the process keeps the modules it loaded at start, so a later
// `npm install` would change the files on disk but not what runs.
let cached = null;

/**
 * Each engine with its installed version (null when missing) and what it is for.
 *
 * @returns {{id: string, name: string, version: string|null, purpose: string,
 *   server?: {name: string, version: string|null}}[]}
 */
function installedEngines() {
  if (!cached) {
    cached = ENGINES.map(({ pkg, server, notes, after, deploy, ...engine }) => ({
      ...engine,
      version: installedVersion(pkg),
      ...(server ? { server: { name: server.name, version: installedVersion(server.pkg) } } : {}),
    }));
  }
  return cached;
}

/**
 * The newest published version of a package on npm, or null when the
 * registry cannot be reached. Cached for six hours: releases are rare, and
 * the Skills tab should not wait on the registry every time it opens.
 */
async function latestVersion(pkg) {
  const hit = latestCache.get(pkg);
  if (hit && Date.now() - hit.at < LATEST_TTL_MS) return hit.version;
  try {
    const res = await fetch(`https://registry.npmjs.org/${pkg}/latest`, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) throw new Error(`npm answered ${res.status}`);
    const { version } = await res.json();
    latestCache.set(pkg, { version, at: Date.now() });
    return version;
  } catch (err) {
    console.warn(`[engines] could not read the latest ${pkg} version: ${err.message}`);
    return null;
  }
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
 * installedEngines() plus, for each engine with a newer release on npm, an
 * `update`: the latest version, how big the change is, advice for that size,
 * the commands that apply it on this machine, what to change for the deployed
 * backend, and where its release notes are.
 */
async function enginesWithUpdates() {
  const engines = installedEngines();
  return Promise.all(
    engines.map(async (engine, i) => {
      const { pkg, notes, after, deploy } = ENGINES[i];
      const latest = engine.version ? await latestVersion(pkg) : null;
      const kind = latest && bumpKind(engine.version, latest);
      if (!kind) return engine;
      const install = `cd src/Backend && npm install ${pkg}@${latest}`;
      const afterCmd = after && after.join(' ');
      return {
        ...engine,
        update: {
          latest,
          kind,
          advice: ADVICE[kind],
          commands: afterCmd ? [install, afterCmd] : [install],
          deploy: deploy(latest),
          notes,
        },
      };
    }),
  );
}

/**
 * What applying an engine's pending update runs, as argv lists run in the
 * backend folder; null when the engine is unknown or already current. Only
 * ever the newest release the registry reported, so a caller cannot choose
 * the package or the version.
 *
 * @param {string} id engine id, e.g. "playwright".
 * @returns {Promise<{id: string, name: string, pkg: string, version: string, steps: string[][]}|null>}
 */
async function updatePlan(id) {
  const i = ENGINES.findIndex((e) => e.id === id);
  if (i < 0) return null;
  const engine = (await enginesWithUpdates())[i];
  if (!engine.update) return null;
  const { pkg, after } = ENGINES[i];
  const version = engine.update.latest;
  const steps = [['npm', 'install', `${pkg}@${version}`]];
  if (after) steps.push(after);
  return { id, name: engine.name, pkg, version, steps };
}

module.exports = { installedEngines, enginesWithUpdates, updatePlan, installedVersion };
