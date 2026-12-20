'use strict';

// Real-browser engine for TestExpress.
//
// The  engine drives the app through an <iframe> and reads
// iframe.contentDocument, which the same-origin policy limits to this origin —
// and most external sites refuse to be framed at all. This router runs the same
// recorded steps against a real Playwright browser instead, so any URL on any
// origin can be recorded and replayed.
//
// The step schema is unchanged. A test recorded here replays in the browser
// engine and vice versa; the existing Playwright export still describes both.

const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const { addRecorderScripts } = require('../testrunner/recorder');
const { runStep, resolveUrl } = require('../testrunner/replay');
const { inventoryPage } = require('../testrunner/pageInventory');
const { installedEngines, enginesWithUpdates, updatePlan } = require('../testrunner/engineVersions');
const { startUpdate, updateStatus } = require('../testrunner/engineUpdater');
const storyWeb = require('../storyGen/web');
const storyApi = require('../storyGen/api');
const { planCases } = require('../storyGen/planner');
const { proposeHeal } = require('../storyGen/healer');
const { requireAi, sendGenerationError } = require('../storyGen/ai');
const { resolveAi } = require('../ai/choice');
const { authenticate, identify } = require('../requireRole');
const { isPrivilegedRole } = require('../accounts');
const { requirePlan } = require('../requirePlan');
const { asyncJob, jobStatus } = require('../testrunner/aiJobs');
// Every browser context this router opens refuses private addresses on a
// hosted server -- see the note at the top of that module.
const { addressProblem, guardContext, followSafely } = require('../privateNetwork');

const router = express.Router();

// Playwright is a heavy optional dependency. Requiring it at module scope would
// take the whole backend down on a checkout where `npm install` has not run yet,
// so resolve it lazily and answer with the fix instead of a stack trace.
let playwright = null;
let playwrightError = null;
function getPlaywright() {
  if (playwright) return playwright;
  if (playwrightError) throw playwrightError;
  try {
    playwright = require('playwright');
    return playwright;
  } catch (err) {
    playwrightError = new Error(
      'Playwright is not installed. From the project root run:\n' +
        '  npm --prefix src/Backend install playwright\n' +
        '  npx playwright install            (all three engines)\n' +
        '  npx playwright install chromium   (or just one)',
    );
    playwrightError.status = 501;
    throw playwrightError;
  }
}

const VIEWPORT = { width: 1280, height: 720 };
// A recording session is idle whenever nobody is polling it. Chromium is far too
// expensive to leak, so an abandoned tab must not keep one alive indefinitely.
const IDLE_TIMEOUT_MS = 10 * 60 * 1000;
const REAP_INTERVAL_MS = 60 * 1000;
// Cap the step buffer: a runaway page firing input events must not grow the
// server's memory without bound.
const MAX_BUFFERED_STEPS = 2000;

// ---- browsers -------------------------------------------------------------
// The three engines Playwright drives. This is the whole point of the real
// browser engine over the  one: the  engine can only ever be the
// browser you are already sitting in, so "does this work in Safari" is a
// question it cannot answer. WebKit is what powers Safari and Firefox is Gecko,
// so a recording can be run against all three renderers from here.
const BROWSERS = [
  { id: 'chromium', name: 'Chromium', engine: 'Blink — Chrome, Edge' },
  { id: 'firefox', name: 'Firefox', engine: 'Gecko' },
  { id: 'webkit', name: 'WebKit', engine: 'WebKit — Safari' },
];
const DEFAULT_BROWSER = 'chromium';
const browserId = (raw) =>
  BROWSERS.some((b) => b.id === raw) ? raw : DEFAULT_BROWSER;

// ---- devices --------------------------------------------------------------
// A device is a second, independent axis from the engine: the same recording
// can run as desktop Chromium or as a Pixel, and the phone descriptors are
// Playwright's own (viewport, device pixel ratio, user agent, touch support),
// so a layout that only breaks at a phone's width and DPR breaks here too.
//
// This is real emulation, not a narrow window. `hasTouch` in particular changes
// which events the app receives, and a UI that listens for click but not touch
// is exactly the kind of thing a resized desktop window would pass and a real
// phone would fail.
const DEVICES = [
  { id: 'desktop', name: 'Desktop', playwright: null, engines: ['chromium', 'firefox', 'webkit'] },
  { id: 'iphone', name: 'iPhone 14', playwright: 'iPhone 14', engines: ['webkit', 'chromium'] },
  { id: 'pixel', name: 'Pixel 7', playwright: 'Pixel 7', engines: ['chromium'] },
  { id: 'ipad', name: 'iPad (gen 7)', playwright: 'iPad (gen 7)', engines: ['webkit', 'chromium'] },
];
const DEFAULT_DEVICE = 'desktop';
const deviceById = (raw) =>
  DEVICES.find((d) => d.id === raw) || DEVICES.find((d) => d.id === DEFAULT_DEVICE);

/**
 * Context options for an (engine, device) pair.
 *
 * Firefox is the constraint: Playwright refuses `isMobile` on Gecko and throws
 * on newContext. Rather than fail the run, fall back to the device's viewport
 * alone and report the downgrade, so "run my phone test in Firefox" gets the
 * right size with an honest note instead of an error.
 */
function contextOptions(engineId, deviceId) {
  const device = deviceById(deviceId);
  // Capture at twice the CSS resolution. The layout viewport is untouched — the
  // page still lays out at exactly VIEWPORT css pixels, so what a step sees and
  // how it replays is bit-for-bit the same — but each frame carries 4x the
  // pixels. That is what lets the recorder pane show the page at the size of a
  // large monitor: it is then downscaling a sharp image rather than blowing up a
  // 1280-wide JPEG. Device descriptors spread in after this and keep their own
  // deviceScaleFactor, which is correct — a phone's DPR is part of the emulation
  // being tested, not a display preference.
  const base = { ignoreHTTPSErrors: true, deviceScaleFactor: 2 };
  if (!device.playwright) return { options: { ...base, viewport: VIEWPORT }, note: null };

  const descriptor = getPlaywright().devices[device.playwright];
  if (!descriptor) {
    return {
      options: { ...base, viewport: VIEWPORT },
      note: `unknown device "${device.playwright}" — ran at desktop size`,
    };
  }
  if (!device.engines.includes(engineId)) {
    return {
      options: { ...base, viewport: descriptor.viewport },
      note: `${device.name} emulation is not supported on ${engineId} — ran at its viewport (${descriptor.viewport.width}×${descriptor.viewport.height}) without touch or mobile user agent`,
    };
  }
  return { options: { ...base, ...descriptor }, note: null };
}

/** @type {Map<string, object>} */
const sessions = new Map();
// One process per (engine, headedness), shared by every session that wants it.
// Keyed by both because launching is expensive enough to pool but a headless
// process cannot serve a request for a headed one — the old single-slot cache
// answered "give me a headed browser" with whichever one already existed.
/** @type {Map<string, import('playwright').Browser>} */
const browsers = new Map();
// How many callers are using a pooled browser without being a registered
// session: one still being opened (it joins `sessions` only at the end) or a
// crawl's scratch page. destroySession must not close the pool under them —
// closing the last session while the next was opening, as an engine switch
// does, otherwise killed the new one with "Target page, context or browser has
// been closed".
let borrowers = 0;

/**
 * Runs `fn` while holding the browser pool open.
 *
 * @template T
 * @param {() => Promise<T>} fn work that uses a pooled browser.
 * @returns {Promise<T>}
 */
async function holdingBrowsers(fn) {
  borrowers++;
  try {
    return await fn();
  } finally {
    borrowers--;
  }
}

async function getBrowser(type, headless) {
  const pw = getPlaywright();
  const id = browserId(type);
  const key = `${id}:${headless ? 'headless' : 'headed'}`;
  const open = browsers.get(key);
  // Relaunch if a previous one was closed — the user shutting the headed
  // window, typically.
  if (open && open.isConnected()) return open;
  try {
    const launched = await pw[id].launch({ headless: !!headless });
    browsers.set(key, launched);
    return launched;
  } catch (err) {
    // Playwright's own message here is "Executable doesn't exist at …" followed
    // by the install command, which is the right answer — but it arrives as a
    // 500 from a fetch the user cannot see. Name the browser and keep the fix.
    const e = new Error(`could not start ${id}: ${err.message}`);
    e.status = 501;
    throw e;
  }
}

// Which engines are actually usable. Checked by looking for the executable
// rather than launching one of each: launching three browsers to answer a
// question the UI asks on every page load would cost more than the feature.
function browserSupport() {
  const pw = getPlaywright();
  return BROWSERS.map((b) => {
    let installed = false;
    let path = null;
    try {
      path = pw[b.id].executablePath();
      installed = !!path && fs.existsSync(path);
    } catch {
      /* not downloaded, or a channel build with no bundled binary */
    }
    return {
      ...b,
      installed,
      reason: installed ? null : `not installed — run: npx playwright install ${b.id}`,
    };
  });
}

const touch = (s) => {
  s.lastSeen = Date.now();
  return s;
};

function get(req, res) {
  const s = sessions.get(req.params.id);
  if (!s) {
    res.status(404).json({ error: 'session not found — it may have been reaped after being idle' });
    return null;
  }
  return touch(s);
}

// Mirror of pushStep() in src/TestRunner.jsx: fold consecutive edits of one
// field into a single fill, and drop a click that exactly repeats the last one.
function appendStep(s, step) {
  const last = s.steps[s.steps.length - 1];
  if (step.coalesce && last && last.action === 'fill' && last.selector === step.selector) {
    s.steps[s.steps.length - 1] = step;
    s.revision++;
    return;
  }
  if (
    last &&
    step.action === 'click' &&
    last.action === 'click' &&
    last.selector === step.selector &&
    last.value === step.value
  ) {
    return; // duplicate identical click
  }
  if (s.steps.length >= MAX_BUFFERED_STEPS) return;
  s.steps.push(step);
  s.revision++;
}

// Record the hop when the page moves between steps. Same rule as the 
// engine: never as the very first step, since the run's start URL covers that.
//
// `url` is the portable form that goes into steps — a path when the page is on
// the session's own origin. `href` is always the full address, because a bare
// "/" in the address bar does not tell the user which host they are looking at.
function noteUrl(s, url, href) {
  if (href) s.curHref = href;
  if (!url || url === s.curUrl) return;
  s.curUrl = url;
  if (s.recording && s.steps.length > 0) {
    const last = s.steps[s.steps.length - 1];
    if (!last || last.url !== url) {
      appendStep(s, { action: 'navigate', url, label: url });
    }
  }
}

// A step recorded on the session's own origin is stored as a path so the test
// stays portable across environments; anywhere else keeps its full address.
function stepUrl(s, payload) {
  try {
    if (new URL(payload.href).origin === new URL(s.baseUrl).origin) return payload.path;
  } catch {
    /* fall through */
  }
  return payload.href || payload.path;
}

/**
 * Opens a recording/replay session in a pooled browser.
 *
 * @param {object} opts see openSession.
 * @returns {Promise<object>} the registered session.
 */
function createSession(opts) {
  return holdingBrowsers(() => openSession(opts));
}

async function openSession({ url, headless, browser, device, ownerEmail }) {
  const target = resolveUrl(url || '/', 'http://localhost:3000/');
  // Said up front, in words, rather than as the bare net::ERR_BLOCKED_BY_CLIENT
  // the guard below would otherwise produce on the first page.
  const refused = await addressProblem(target);
  if (refused) throw Object.assign(new Error(refused), { status: 400 });
  const type = browserId(browser);
  const dev = deviceById(device);
  const br = await getBrowser(type, headless);
  const { options, note } = contextOptions(type, dev.id);
  const context = await br.newContext(options);
  await guardContext(context);
  const id = crypto.randomUUID();
  const s = {
    id,
    context,
    page: null,
    baseUrl: target,
    curUrl: target,
    curHref: target,
    steps: [],
    revision: 0,
    recording: false,
    assertMode: false,
    implicit: 0,
    browser: type,
    device: dev.id,
    deviceName: dev.name,
    // Surfaced to the client so a downgraded run says so rather than silently
    // reporting a pass that never exercised the emulation asked for.
    deviceNote: note,
    headless: !!headless,
    lastSeen: Date.now(),
    lastError: null,
    // Who opened it, so the Settings list shows people their own sessions
    // and not the URLs everyone else is testing. Empty when opened signed out.
    ownerEmail: ownerEmail || '',
    createdAt: Date.now(),
  };

  // The binding is what the injected recorder talks through, and both must be in
  // place before any page script runs.
  await context.exposeBinding('__trEvent', (source, payload) => {
    try {
      if (!payload || typeof payload !== 'object') return;
      const url = stepUrl(s, payload);
      if (payload.action === '__route') {
        noteUrl(s, url, payload.href);
        return;
      }
      if (!s.recording) {
        // Not recording: still worth knowing where the user has navigated to.
        s.curUrl = url;
        if (payload.href) s.curHref = payload.href;
        return;
      }
      noteUrl(s, url, payload.href);
      const step = { ...payload, url };
      delete step.path;
      delete step.href;
      appendStep(s, step);
    } catch (err) {
      s.lastError = err.message;
    }
  });
  await addRecorderScripts(context);

  const page = await context.newPage();
  s.page = page;

  // Full page loads (link clicks, form posts, redirects) never reach the 
  // recorder for the *new* document, so track them here.
  page.on('framenavigated', (frame) => {
    if (frame !== page.mainFrame()) return;
    try {
      const u = frame.url();
      if (!u || u === 'about:blank') return;
      const parsed = new URL(u);
      const same = parsed.origin === new URL(s.baseUrl).origin;
      noteUrl(s, same ? parsed.pathname + parsed.search : u, u);
    } catch {
      /* unparseable url */
    }
  });
  // Assert mode lives in the page and a fresh document resets it, so re-apply on
  // every load.
  page.on('domcontentloaded', () => {
    if (!s.assertMode) return;
    page.evaluate(() => {
      window.__trAssert = true;
    }).catch(() => {});
  });
  page.on('close', () => {
    s.closed = true;
  });

  await page.goto(target, { waitUntil: 'domcontentloaded' }).catch((err) => {
    s.lastError = err.message;
  });

  sessions.set(id, s);
  return s;
}

async function destroySession(id) {
  const s = sessions.get(id);
  if (!s) return;
  sessions.delete(id);
  await s.context.close().catch(() => {});
  // Last one out closes up: an idle machine should be running no browsers at
  // all, and with three engines poolable that is now up to six processes rather
  // than one.
  if (sessions.size === 0 && borrowers === 0) {
    const open = [...browsers.values()];
    browsers.clear();
    await Promise.all(open.map((b) => b.close().catch(() => {})));
  }
}

setInterval(() => {
  const now = Date.now();
  for (const [id, s] of sessions) {
    if (now - s.lastSeen > IDLE_TIMEOUT_MS) destroySession(id);
  }
}, REAP_INTERVAL_MS).unref();

// The OS the backend browsers run on, as a run report names it ("Linux 6.8, x64").
// Fixed for the life of the process, so worked out once.
const SERVER_OS = `${{ linux: 'Linux', win32: 'Windows', darwin: 'macOS' }[process.platform] || os.type()} ${os.release().split('-')[0]}, ${os.arch()}`;

const state = (s) => ({
  id: s.id,
  url: s.curUrl, // portable: a path on the session's own origin
  href: s.curHref, // always the full address, for display
  baseUrl: s.baseUrl,
  recording: s.recording,
  assertMode: s.assertMode,
  revision: s.revision,
  stepCount: s.steps.length,
  browser: s.browser,
  os: SERVER_OS,
  device: s.device,
  deviceName: s.deviceName,
  deviceNote: s.deviceNote,
  headless: s.headless,
  closed: !!s.closed,
  error: s.lastError,
});

// Is the real-browser engine usable at all? The UI asks before offering it.
router.get('/capabilities', (req, res) => {
  try {
    getPlaywright();
    const list = browserSupport();
    // Playwright being installed is not the same as any browser being usable:
    // `npm install playwright` without `npx playwright install` leaves the
    // package present and every engine missing. Answer on what can actually be
    // launched, so the UI does not offer an engine that cannot start.
    const usable = list.filter((b) => b.installed);
    res.json({
      available: usable.length > 0,
      reason: usable.length
        ? undefined
        : 'Playwright is installed but no browser is. Run: npx playwright install',
      browsers: list,
      defaultBrowser: (usable[0] || { id: DEFAULT_BROWSER }).id,
      // Which engine each device can be fully emulated on, so the UI can warn
      // about a downgrade before the run instead of after it.
      devices: DEVICES.map(({ id, name, engines, playwright }) => ({
        id,
        name,
        engines,
        viewport: playwright
          ? getPlaywright().devices[playwright]?.viewport || null
          : VIEWPORT,
      })),
      defaultDevice: DEFAULT_DEVICE,
      sessions: sessions.size,
    });
  } catch (err) {
    res.json({ available: false, reason: err.message, browsers: [] });
  }
});

router.post('/session', identify, async (req, res) => {
  try {
    const s = await createSession({
      url: req.body?.url,
      headless: req.body?.headless,
      browser: req.body?.browser,
      device: req.body?.device,
      ownerEmail: req.account ? String(req.account.email || '').toLowerCase() : '',
    });
    res.json(state(s));
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

/**
 * GET /api/testrunner/sessions: the live browser sessions the caller owns.
 *
 * A Super Admin sees every session, since they are the one who would close a
 * runaway; everyone else sees only their own.
 */
router.get('/sessions', authenticate, (req, res) => {
  const me = String(req.account.email || '').toLowerCase();
  const all = isPrivilegedRole(req.account.role);
  const now = Date.now();
  const list = [...sessions.values()]
    .filter((s) => !s.closed && (all || (s.ownerEmail && s.ownerEmail === me)))
    .map((s) => ({
      ...state(s),
      owner: all ? s.ownerEmail || null : undefined,
      createdAt: s.createdAt,
      idleMs: now - s.lastSeen,
    }))
    .sort((a, b) => b.createdAt - a.createdAt);
  res.json({ sessions: list, idleTimeoutMs: IDLE_TIMEOUT_MS });
});

/**
 * GET /api/testrunner/llm: which AI writes tests from user stories (the
 * caller's own or team Claude key, else the server's choice; see ai/choice.js),
 * and whether there is one. Never a key.
 */
router.get('/llm', identify, async (req, res) => {
  let choice = null;
  try {
    choice = await resolveAi(req.account && req.account.email);
  } catch (err) {
    console.warn(`[ai] /llm could not resolve a provider: ${err.message}`);
  }
  res.json({
    provider: choice ? choice.provider.name : 'None connected',
    // The catalog id ("anthropic", "openai"…), so the client can show the brand logo.
    providerId: choice ? choice.provider.id : null,
    model: choice ? (choice.creds.model || choice.provider.defaultModel || 'not set') : '-',
    effort: choice && choice.provider.id === 'anthropic' ? 'high' : 'default',
    configured: !!choice,
    source: choice ? choice.source : null,
    usedFor: ['Web, API and mobile tests generated from a user story'],
  });
});

/**
 * GET /api/testrunner/engines: the automation engines this backend drives
 * (Playwright, Mobilewright) and the versions installed, for Settings → Skills.
 * Any signed-in user also learns of a newer release (version and kind), so the
 * dashboard can say one is coming; only a Super Admin gets how to apply it,
 * because only they can. Signed-out callers get versions alone.
 */
router.get('/engines', identify, async (req, res) => {
  if (!req.account) return res.json({ engines: installedEngines() });
  const engines = await enginesWithUpdates();
  if (isPrivilegedRole(req.account.role)) return res.json({ engines });
  res.json({
    engines: engines.map((e) => (e.update ? { ...e, update: { latest: e.update.latest, kind: e.update.kind } } : e)),
  });
});

/** Refuses anyone but a Super Admin, the only role that may change the server's engines. */
function superAdminOnly(req, res, next) {
  if (!isPrivilegedRole(req.account.role)) return res.status(403).json({ error: 'Only a Super Admin can update the automation engines.' });
  next();
}

/** GET /api/testrunner/engines/update: progress of the current or last engine update. */
router.get('/engines/update', authenticate, superAdminOnly, (req, res) => {
  res.json(updateStatus());
});

/**
 * POST /api/testrunner/engines/:id/update {version}: installs the engine's
 * newest release on this backend, after a Super Admin approved it. `version`
 * is what they were shown; if a newer release has come out since, they are asked to look
 * again rather than given something they did not approve.
 */
router.post('/engines/:id/update', authenticate, superAdminOnly, async (req, res) => {
  // Render rebuilds the backend from the repository on every deploy, so an
  // engine installed into the running container is gone at the next one.
  if (process.env.RENDER) {
    return res.status(409).json({
      error: 'This backend runs on Render, where installs are lost on the next deploy. Update the version in the repository instead (see the Deployed backend note).',
    });
  }
  const plan = await updatePlan(req.params.id);
  if (!plan) return res.status(404).json({ error: 'That engine is unknown or already up to date.' });
  if (req.body?.version !== plan.version) {
    return res.status(409).json({ error: `The newest release is now ${plan.version}, not ${req.body?.version}. Reopen Skills and approve that one.` });
  }
  try {
    console.log(`[engines] ${req.account.email} approved ${plan.name} ${plan.version}`);
    res.status(202).json(startUpdate(plan, req.account.email));
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

router.get('/session/:id', (req, res) => {
  const s = get(req, res);
  if (s) res.json(state(s));
});

router.delete('/session/:id', async (req, res) => {
  await destroySession(req.params.id);
  res.json({ ok: true });
});

router.post('/session/:id/goto', async (req, res) => {
  const s = get(req, res);
  if (!s) return;
  try {
    const target = resolveUrl(req.body?.url, s.baseUrl);
    const refused = await addressProblem(target);
    if (refused) throw new Error(refused);
    await s.page.goto(target, { waitUntil: 'domcontentloaded' });
    res.json(state(s));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Recording is a server-side flag: the page always reports its events, and a
// fresh document cannot be trusted to remember anything.
router.post('/session/:id/recording', async (req, res) => {
  const s = get(req, res);
  if (!s) return;
  s.recording = !!req.body?.on;
  res.json(state(s));
});

router.post('/session/:id/assert', async (req, res) => {
  const s = get(req, res);
  if (!s) return;
  s.assertMode = !!req.body?.on;
  await s.page
    .evaluate((on) => {
      window.__trAssert = on;
    }, s.assertMode)
    .catch(() => {});
  res.json(state(s));
});

// Long-poll for newly recorded steps. `since` is a revision, so a client that
// misses a poll still catches up rather than losing steps.
router.get('/session/:id/steps', async (req, res) => {
  const s = get(req, res);
  if (!s) return;
  const since = Number(req.query.since) || 0;
  const waitMs = Math.min(Number(req.query.wait) || 0, 25_000);
  const deadline = Date.now() + waitMs;
  while (s.revision === since && Date.now() < deadline && !s.closed) {
    await new Promise((r) => setTimeout(r, 200));
    touch(s);
  }
  res.json({ ...state(s), steps: s.steps });
});

router.post('/session/:id/steps', (req, res) => {
  const s = get(req, res);
  if (!s) return;
  // Editing on the client is authoritative — it owns undo, reorder and delete.
  s.steps = Array.isArray(req.body?.steps) ? req.body.steps : [];
  s.revision++;
  res.json(state(s));
});

// Replay exactly one step, so the client keeps ownership of pacing, per-step
// timing and the report — the same loop it runs for the  engine.
router.post('/session/:id/step', async (req, res) => {
  const s = get(req, res);
  if (!s) return;
  const step = req.body?.step;
  if (!step || typeof step !== 'object') {
    res.status(400).json({ error: 'no step supplied' });
    return;
  }
  if (req.body?.resetImplicit) s.implicit = 0;
  // Whether a dead locator may repair itself. The client's preference, sent
  // with the step rather than fixed when the session opened, so turning it off
  // takes effect on the next run instead of the next browser launch.
  s.selfHeal = req.body?.selfHeal !== false;
  const t0 = Date.now();
  try {
    const meta = await runStep(s.page, step, s);
    res.json({
      ok: true,
      holdMs: meta.holdMs || 0,
      // The repair, when this step only ran because its locator was healed.
      // The client owns the recording, so it decides what to do with it.
      healed: meta.healed || null,
      // The response an API step produced: status, timings, per-assertion
      // verdicts and anything it extracted. Null for every other kind of step.
      // The client needs the extractions to resolve {{refs}} in the steps that
      // follow, which is why this is not merely report decoration.
      api: meta.api || null,
      durationMs: Date.now() - t0 - (meta.holdMs || 0),
      url: s.curUrl,
      href: s.curHref,
    });
  } catch (err) {
    res.json({
      ok: false,
      error: err.message,
      // A failed API assertion carries its response too — the body is the first
      // thing anyone asks to see, and re-sending the request to get it would
      // ask a question of a system that has already moved on.
      api: err.api || null,
      durationMs: Date.now() - t0,
      url: s.curUrl,
      href: s.curHref,
    });
  }
});

// A JPEG of the current viewport. This is how the UI shows a page it is
// forbidden to embed — the browser blocks framing, not screenshotting.
router.get('/session/:id/screenshot', async (req, res) => {
  const s = get(req, res);
  if (!s) return;
  try {
    // 10s rather than 5: Playwright waits for web fonts before capturing, and
    // a heavy third-party page (LinkedIn) on a small server instance regularly
    // took longer than 5s, which emptied the live view mid-run.
    const buf = await s.page.screenshot({ type: 'jpeg', quality: 60, timeout: 10000 });
    res.set('Content-Type', 'image/jpeg');
    res.set('Cache-Control', 'no-store');
    res.send(buf);
  } catch (err) {
    res.status(503).json({ error: err.message });
  }
});

// Forward a click/keystroke/scroll from the preview pane into the real page, so
// the embedded view is interactive and recording works without the user having
// to switch to the Chromium window.
router.post('/session/:id/input', async (req, res) => {
  const s = get(req, res);
  if (!s) return;
  const { type, x, y, key, text, deltaY } = req.body || {};
  try {
    if (type === 'click') {
      await s.page.mouse.click(Number(x) || 0, Number(y) || 0);
    } else if (type === 'move') {
      await s.page.mouse.move(Number(x) || 0, Number(y) || 0);
    } else if (type === 'wheel') {
      await s.page.mouse.wheel(0, Number(deltaY) || 0);
    } else if (type === 'key') {
      await s.page.keyboard.press(String(key || ''));
    } else if (type === 'text') {
      // type(), not insertText(): insertText skips keydown/keyup entirely, so
      // autocompletes, masked fields and anything else keyed off keydown would
      // never react to a character the user actually typed.
      await s.page.keyboard.type(String(text || ''), { delay: 0 });
    } else {
      res.status(400).json({ error: `unknown input type: ${type}` });
      return;
    }
    res.json({ ok: true, url: s.curUrl, revision: s.revision });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// What is at this point in the viewport? Describes the element without touching
// it, and answers with the same locator bundle a recorded step carries, so the
// client can insert a step aimed at it. Used to pick the target of a hover,
// which cannot be recorded from a click — a click on the thing would perform the
// click instead.
router.post('/session/:id/pick', async (req, res) => {
  const s = get(req, res);
  if (!s) return;
  const { x, y } = req.body || {};
  try {
    const hit = await s.page.evaluate(
      ([px, py]) => (typeof window.__trPick === 'function' ? window.__trPick(px, py) : null),
      [Number(x) || 0, Number(y) || 0],
    );
    if (!hit) {
      res.status(404).json({ error: 'nothing at that point in the page' });
      return;
    }
    // A step's url must be the portable form, exactly as a recorded one is.
    res.json({ ...hit, url: s.curUrl });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// ---- user story -> test --------------------------------------------------

// How long the crawl may take before the story is written without it. A page
// that has not settled by then is not one a generated test could rely on
// anyway, and a slow site should cost the user a weaker test, not an error.
const CRAWL_TIMEOUT_MS = 20000;

/**
 * Opens `url` headless and lists what can be acted on there.
 *
 * Its own context, with the recorder installed behind a no-op binding: the
 * recorder needs __trEvent to exist before it installs __trLocator, and this
 * session must not record anything. Closed whatever happens, because a leaked
 * context is a leaked Chromium tab.
 *
 * @param {string} url absolute address of the start page.
 * @returns {Promise<{inventory: object|null, note: string|null}>} `note` says
 *   why there is no inventory, for the UI to pass on.
 */
async function crawlStartPage(url) {
  return withScratchPage(url, async () => null);
}

/**
 * Opens `url` in a throwaway headless context, lets `act` drive the page, then
 * lists what can be acted on wherever the page ended up. Shared by the crawl
 * (nothing to do first) and the healer (replay up to the broken step first), so
 * both read pages through the same recorder locators.
 *
 * @param {string} url absolute start address.
 * @param {(page: object) => Promise<string|null>} act may answer a note to
 *   pass on (why it stopped early).
 * @returns {Promise<{inventory: object|null, note: string|null, pageUrl: string}>}
 */
function withScratchPage(url, act) {
  return holdingBrowsers(() => scratchPage(url, act));
}

/**
 * A headless context that reads pages but records nothing: the recorder is
 * installed behind a no-op binding, because the recorder needs __trEvent to
 * exist before it installs __trLocator, which the page inventory reads. Shared
 * by the crawl and the healer so both see pages through the
 * same locators and the same private-address guard. The caller closes it.
 *
 * @returns {Promise<import('playwright').BrowserContext>}
 */
async function scratchContext() {
  const br = await getBrowser(DEFAULT_BROWSER, true);
  const context = await br.newContext(contextOptions(DEFAULT_BROWSER, DEFAULT_DEVICE).options);
  try {
    await guardContext(context);
    await context.exposeBinding('__trEvent', () => {});
    await addRecorderScripts(context);
    return context;
  } catch (err) {
    await context.close().catch(() => {});
    throw err;
  }
}

async function scratchPage(url, act) {
  let context = null;
  try {
    const refused = await addressProblem(url);
    if (refused) return { inventory: null, note: refused, pageUrl: url };
    context = await scratchContext();
    const page = await context.newPage();
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: CRAWL_TIMEOUT_MS });
    // Client-rendered forms appear after DOMContentLoaded; give them a moment,
    // but never fail on a page that keeps a socket open forever.
    await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {});
    const actNote = (await act(page)) || null;
    const pageUrl = page.url();
    const inventory = await inventoryPage(page);
    if (!inventory || !inventory.elements.length) {
      return { inventory: null, note: actNote || `nothing to act on was found at ${pageUrl}`, pageUrl };
    }
    return { inventory, note: actNote, pageUrl };
  } catch (err) {
    return { inventory: null, note: `could not open ${url}: ${err.message.split('\n')[0]}`, pageUrl: url };
  } finally {
    if (context) await context.close().catch(() => {});
  }
}

// POST /api/testrunner/story  { story, startUrl, startPath }
//
// Signed in and on a plan that records, unlike the rest of this router: every
// call spends the server's Anthropic key, and an open endpoint that does that is
// a bill anyone can run up. Nothing is saved here -- the browser files the test,
// the same way a recording reaches the store.
//
// `startUrl` is absolute, for the crawl; `startPath` is the portable form the
// steps are filed under (a path on the app's own origin), chosen by the browser
// because only it knows which origin is its own.
router.post('/story', authenticate, requirePlan('record'), requireAi, asyncJob(async (req, res) => {
  const { story, startUrl, startPath } = req.body || {};
  if (!story || !String(story).trim()) {
    res.status(400).json({ error: 'Describe the user story first.' });
    return;
  }

  let target = null;
  try {
    target = startUrl ? new URL(startUrl).href : null;
  } catch {
    res.status(400).json({ error: `"${startUrl}" is not a URL that can be opened.` });
    return;
  }

  // The crawl is the difference between real selectors and guessed ones, but it
  // is an improvement, not a requirement: without a browser, or with a page that
  // will not load, the story is still written -- every step marked unverified.
  let crawl = { inventory: null, note: target ? null : 'no start page was given' };
  if (target) {
    try {
      getPlaywright();
      crawl = await crawlStartPage(target);
    } catch (err) {
      crawl = { inventory: null, note: err.message.split('\n')[0] };
    }
  }

  try {
    const result = await storyWeb.generateWebTest({
      story: String(story),
      startUrl: target || startPath || '/',
      startPath: startPath || (crawl.inventory && crawl.inventory.path) || '/',
      inventory: crawl.inventory,
      pageUrl: crawl.pageUrl,
    });
    res.json({
      ...result,
      grounded: !!crawl.inventory,
      groundNote: crawl.note,
      inventorySize: crawl.inventory ? crawl.inventory.elements.length : 0,
    });
  } catch (err) {
    // Not a failure of the AI: the story and the start page do not match, and
    // the message says which page to start from instead.
    if (err.code === 'start-page-mismatch') return res.status(422).json({ error: err.message, code: err.code });
    sendGenerationError(res, err);
  }
}));

// How long fetching an OpenAPI document may take before the story is written
// without it.
const SPEC_FETCH_TIMEOUT_MS = 15000;

/**
 * The OpenAPI document's text, from the upload or the URL.
 *
 * @returns {Promise<{text: string|null, note: string|null, tooLarge?: boolean}>}
 *   `note` says why there is no document, for the UI to pass on. An oversized
 *   one is refused rather than cut: half a spec reads as a whole one with
 *   endpoints missing, which is worse than none.
 */
async function loadSpec({ specText, specUrl }) {
  let text = specText ? String(specText) : null;
  let note = null;
  if (!text && specUrl) {
    try {
      // One time budget across every redirect hop, not one per hop.
      const signal = AbortSignal.timeout(SPEC_FETCH_TIMEOUT_MS);
      const r = await followSafely(new URL(specUrl).href, async (target) => {
        const res = await fetch(target, { redirect: 'manual', signal });
        return { status: res.status, location: res.headers.get('location'), response: res };
      });
      if (!r.ok) note = `the OpenAPI URL answered ${r.status}`;
      else text = await r.text();
    } catch (err) {
      note = `could not fetch the OpenAPI URL: ${err.message.split('\n')[0]}`;
    }
  }
  if (!text && !note) note = 'no OpenAPI document was given';
  if (text && text.length > storyApi.MAX_SPEC_CHARS) {
    return { text: null, note: null, tooLarge: true };
  }
  return { text, note };
}

// POST /api/testrunner/story/api  { story, baseUrl, specUrl | specText }
//
// The API flavour of the route above. On the same plan gate as API steps
// themselves: generating a test of a kind the plan cannot run would be selling
// something the Studio then refuses to play.
router.post('/story/api', authenticate, requirePlan('apitesting'), requireAi, asyncJob(async (req, res) => {
  const { story, baseUrl, specUrl, specText } = req.body || {};
  if (!story || !String(story).trim()) {
    res.status(400).json({ error: 'Describe the user story first.' });
    return;
  }
  const spec = await loadSpec({ specText, specUrl });
  if (spec.tooLarge) {
    res.status(413).json({
      error: `That OpenAPI document is over ${Math.round(storyApi.MAX_SPEC_CHARS / 1000)}k characters. Trim it to the endpoints this story uses and try again`,
    });
    return;
  }
  try {
    const result = await storyApi.generateApiTest({ story: String(story), baseUrl: baseUrl || '', specText: spec.text });
    // `grounded` means some path could be checked: a document with no
    // recognisable paths in it grounded nothing, whatever was uploaded.
    res.json({ ...result, grounded: result.specPaths > 0, groundNote: spec.note || (result.specPaths ? null : 'no paths were found in the OpenAPI document') });
  } catch (err) {
    sendGenerationError(res, err);
  }
}));

// ---- planner and healer --------------------------------------------------

/** The absolute URL in `raw`, or null; throws a 400-shaped error for junk. */
function targetOf(raw) {
  if (!raw) return null;
  try {
    return new URL(raw).href;
  } catch {
    const err = new Error(`"${raw}" is not a URL that can be opened.`);
    err.status = 400;
    throw err;
  }
}

/** Reads a page for grounding; a missing browser costs grounding, not the answer. */
async function groundOn(url, act) {
  try {
    getPlaywright();
    return await withScratchPage(url, act);
  } catch (err) {
    return { inventory: null, note: err.message.split('\n')[0], pageUrl: url };
  }
}

// POST /api/testrunner/plan  { story?, url?, single? }
//
// Same gate as /story, for the same reason: it spends the AI key. Answers
// draft cases; the browser files the ones the person keeps.
router.post('/plan', authenticate, requirePlan('record'), requireAi, asyncJob(async (req, res) => {
  const { story, url, single } = req.body || {};
  let target;
  try {
    target = targetOf(url);
  } catch (err) {
    res.status(400).json({ error: err.message });
    return;
  }
  if (!(story && String(story).trim()) && !target) {
    res.status(400).json({ error: 'Describe what to test, give a page URL, or both.' });
    return;
  }
  const crawl = target ? await groundOn(target, async () => null) : { inventory: null, note: null };
  try {
    const result = await planCases({ story: story ? String(story) : '', url: target, inventory: crawl.inventory, single: !!single });
    res.json({ ...result, grounded: !!crawl.inventory, groundNote: crawl.note });
  } catch (err) {
    sendGenerationError(res, err);
  }
}));

// The most steps the healer replays to reach the broken one: the generator's cap.
const MAX_HEAL_STEPS = 40;

// POST /api/testrunner/heal  { steps, index, error, startUrl }
//
// Replays steps 0..index-1 in a scratch browser (rule-based self-healing on,
// as in a run), reads the page where step `index` failed, and asks the AI for
// a fix. Nothing is changed here: the answer is a proposal the person accepts.
router.post('/heal', authenticate, requirePlan('record'), requireAi, asyncJob(async (req, res) => {
  const { steps, index, error, startUrl } = req.body || {};
  const i = Number(index);
  if (!Array.isArray(steps) || !steps.length || steps.length > MAX_HEAL_STEPS || !Number.isInteger(i) || i < 0 || i >= steps.length) {
    res.status(400).json({ error: 'Send the test steps and the index of the step that failed.' });
    return;
  }
  let target;
  try {
    target = targetOf(startUrl);
  } catch (err) {
    res.status(400).json({ error: err.message });
    return;
  }
  // Without a start page there is no page to read: the AI is still asked, and
  // told so, which makes it answer app_bug unless the error alone is decisive.
  const snap = target
    ? await groundOn(target, async (page) => {
        const session = { baseUrl: target, selfHeal: true };
        for (let k = 0; k < i; k++) {
          try {
            await runStep(page, steps[k], session);
          } catch (err) {
            return `step ${k + 1} failed while replaying up to step ${i + 1} (${err.message.split('\n')[0]}), so the page read is where it stopped`;
          }
        }
        await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {});
        return null;
      })
    : { inventory: null, note: 'the test has no start page, so the page could not be read', pageUrl: '' };
  try {
    const result = await proposeHeal({ steps, index: i, error: String(error || ''), inventory: snap.inventory, pageUrl: snap.pageUrl });
    res.json({ ...result, grounded: !!snap.inventory, groundNote: snap.note, pageUrl: snap.pageUrl });
  } catch (err) {
    sendGenerationError(res, err);
  }
}));

// GET /api/testrunner/jobs/:id: the outcome of a background job (see aiJobs).
router.get('/jobs/:id', authenticate, jobStatus);

module.exports = router;
module.exports.viewport = VIEWPORT;
module.exports.browsers = BROWSERS;
