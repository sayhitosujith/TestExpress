'use strict';

// The native mobile engine: Mobilewright (https://mobilewright.dev), driving
// Android emulators and devices and, on macOS, iOS simulators and devices.
//
// It replaced Appium. The surface is the one the Appium wrapper had (open,
// launchApp, currentApp, screenshot, source, pick, tapAt, typeText, pressKey,
// back, swipe, findFirst), so routes/mobile.js, ./mobileReplay and the recorder
// UI did not have to learn a second engine. What changed underneath:
//
//   * No server. Mobilewright talks to the device through mobilecli, which it
//     ships, so there is no Appium process to start, no port, no JAVA_HOME.
//   * One set of device ids. Mobilewright names an emulator by its AVD
//     ("Pixel_10a"), adb by its serial ("emulator-5554"). Devices, apps and
//     installs all go through Mobilewright so the ids the UI holds always work;
//     adb is kept only for booting an emulator (./emulator).
//   * Its view tree is serialised to the XML shape ./mobileTree parses, so hit
//     testing, selector ranking and the story generator's inventory are shared
//     with every recording made before the switch.
//
// Mobilewright is ESM-only and needs Node 22.12+. It is imported lazily, so a
// backend on an older Node, or one where it is not installed, still serves the
// rest of the API and /capabilities says exactly what is missing.

const { parseTree, nodeAt, describe } = require('./mobileTree');
const { toLocator } = require('../../testrunner/mobileSelectors');
const { findAdb, installApk } = require('./androidSdk');

const MIN_NODE = [22, 12];

const statusError = (status, message) => Object.assign(new Error(message), { status });

let mw = null;
let mwError = null;

/**
 * The mobilewright module, loaded once.
 *
 * Telemetry is switched off before the import: Mobilewright reports usage to
 * PostHog and Scarf by default, and this backend runs on testers' machines
 * that never agreed to that. An explicit MOBILEWRIGHT_DISABLE_TELEMETRY or
 * DO_NOT_TRACK already in the environment is left as it is.
 *
 * @returns {Promise<object>} the module, with `android`, `ios` and `expect`.
 * @throws {Error} with status 501 when this Node is too old or it is not installed.
 */
async function loadMobilewright() {
  if (mw) return mw;
  if (mwError) throw mwError;
  const [major, minor] = process.versions.node.split('.').map(Number);
  if (major < MIN_NODE[0] || (major === MIN_NODE[0] && minor < MIN_NODE[1])) {
    mwError = statusError(
      501,
      `Mobilewright needs Node.js ${MIN_NODE.join('.')} or newer, and this backend runs ${process.version}. ` +
        'Run the backend on Node 22.12+ (for example: nvm install 22) on the machine the device is attached to.',
    );
    throw mwError;
  }
  if (process.env.MOBILEWRIGHT_DISABLE_TELEMETRY === undefined && process.env.DO_NOT_TRACK === undefined) {
    process.env.MOBILEWRIGHT_DISABLE_TELEMETRY = '1';
  }
  try {
    mw = await import('mobilewright');
    return mw;
  } catch (err) {
    mwError = statusError(
      501,
      'Mobilewright is not installed. From the project root run:\n  npm --prefix src/Backend install mobilewright\n' +
        `(${String(err.message).split('\n')[0]})`,
    );
    throw mwError;
  }
}

/** The platforms this host can drive: iOS needs Xcode, so macOS only. */
const hostPlatforms = () => (process.platform === 'darwin' ? ['Android', 'iOS'] : ['Android']);

const launcherFor = (lib, platform) => (platform === 'iOS' ? lib.ios : lib.android);

// The mobilecli server (ws://localhost:12000) is owned by this backend, not by
// any one connection. Left to Mobilewright, the launch() that finds no server
// starts one and kills it when *that* device closes — so a short app-list or
// install connection that happened to start it took the server down under a
// recorder's live view ("connect ECONNREFUSED 127.0.0.1:12000"). Started once
// here, and again only if it has died; never stopped while the backend runs
// (it is a child process, so it ends with the backend).
let serverCheck = null;

async function ensureServer() {
  // Checked on every connect — a WebSocket open when the server is up — so a
  // server that died is restarted. Concurrent connects share one check, so two
  // of them cannot both start a server on the same port.
  if (!serverCheck) {
    serverCheck = import('@mobilewright/driver-mobilecli')
      .then(({ ensureMobilecliReachable, DEFAULT_URL }) => ensureMobilecliReachable(DEFAULT_URL, { autoStart: true }))
      .then(() => undefined)
      .catch((err) => {
        throw statusError(501, `could not start the mobilecli server: ${String(err.message).split('\n')[0]}`);
      })
      .finally(() => {
        serverCheck = null;
      });
  }
  return serverCheck;
}

/**
 * Connects to a device over the shared mobilecli server. `autoStart: false` is
 * the point: a connection that started the server would own it and kill it on
 * close.
 */
async function launchDevice(lib, platform, udid) {
  await ensureServer();
  return launcherFor(lib, platform).launch({ ...(udid ? { deviceId: udid } : {}), autoStart: false });
}

function assertPlatform(platform) {
  if (platform === 'iOS' && process.platform !== 'darwin') {
    throw statusError(501, 'iOS automation needs macOS with Xcode, so it cannot run on this machine. Android works here.');
  }
}

/**
 * Online devices, emulators and simulators on every platform this host can drive.
 *
 * @returns {Promise<Array<{udid: string, state: string, model: string, platform: string, type: string}>>}
 *   `udid` is Mobilewright's device id; `state` is always "device", the value
 *   the UI already filters on.
 */
async function listDevices() {
  const lib = await loadMobilewright();
  const lists = await Promise.all(
    hostPlatforms().map((platform) =>
      launcherFor(lib, platform)
        .devices()
        .then((list) => list.map((d) => ({ ...d, platform })))
        .catch(() => []),
    ),
  );
  return lists
    .flat()
    .filter((d) => d.state === 'online')
    .map((d) => ({ udid: d.id, state: 'device', model: d.name || d.id, platform: d.platform, type: d.type }));
}

/** Connects to one device for one job and always lets go of it. */
async function withDevice(udid, platform, job) {
  assertPlatform(platform);
  const lib = await loadMobilewright();
  const device = await launchDevice(lib, platform, udid);
  try {
    return await job(device);
  } finally {
    await device.close().catch(() => {});
  }
}

// Connecting costs a few seconds, and the recorder asks for the app list each
// time its setup panel opens, so the list is kept briefly per device. An
// install from here clears it; one made outside the app (adb, the Play Store)
// is picked up by asking with `fresh`.
const APPS_TTL_MS = 30_000;
const appsCache = new Map();

/**
 * Apps installed on a device, as the app picker lists them.
 *
 * @param {string} udid Mobilewright device id.
 * @param {string} [platform] "Android" or "iOS".
 * @param {{fresh?: boolean}} [opts] fresh skips the cache, for a tester who has
 *   just installed something outside the app.
 * @returns {Promise<Array<{name: string, label: string, kind: 'app'}>>} `name`
 *   is the package / bundle id every step and launch uses.
 */
async function listApps(udid, platform = 'Android', opts = {}) {
  const key = `${platform}:${udid || ''}`;
  const hit = appsCache.get(key);
  if (hit && !opts.fresh && Date.now() - hit.at < APPS_TTL_MS) return hit.apps;
  let raw;
  try {
    raw = await withDevice(udid, platform, (device) => device.listApps());
  } catch (err) {
    throw statusError(err.status || 503, `could not read the installed apps: ${String(err.message).split('\n')[0]}`);
  }
  const apps = raw
    .map((a) => ({ name: a.bundleId, label: a.name || a.bundleId, kind: 'app' }))
    .sort((a, b) => a.name.localeCompare(b.name));
  appsCache.set(key, { at: Date.now(), apps });
  return apps;
}

/**
 * Install a build (an Android .apk, or an iOS .app / .ipa) onto a device.
 *
 * @param {string} filePath the build on this machine.
 * @param {string} udid Mobilewright device id.
 * @param {string} [platform]
 * @param {{replacePackage?: string|null}} [opts] Android only; see androidSdk.installApk.
 * @throws {Error} carrying the device's reason, and `code` when the UI can offer a fix.
 */
async function installApp(filePath, udid, platform = 'Android', opts = {}) {
  try {
    if (platform === 'Android') await installApk(filePath, udid, opts);
    else await withDevice(udid, platform, (device) => device.installApp(filePath));
  } catch (err) {
    const e = statusError(err.status || 400, `the device refused the install: ${String(err.message).split('\n')[0]}`);
    if (err.code === 'replace-needed') e.code = err.code;
    throw e;
  } finally {
    for (const key of appsCache.keys()) if (key.endsWith(`:${udid || ''}`)) appsCache.delete(key);
  }
  return true;
}

// Required at call time: ./emulator requires ./androidSdk, and this module is
// loaded by routes that also load ./emulator.
const emulatorPreflight = () => require('./emulator').preflight();

/**
 * Whether the mobile engine can run at all, and against what.
 *
 * Same shape the Appium engine answered with, `{available, reason, blocker,
 * devices, apps, platforms}`, so the setup panel needs no second code path.
 * `blocker` names what is wrong ("engine", "adb", "device") so the UI can offer
 * the matching fix without matching on the wording of `reason`.
 */
async function capabilities() {
  const out = { available: false, engine: 'mobilewright', devices: [], apps: [], adb: findAdb() };
  try {
    await loadMobilewright();
  } catch (err) {
    out.reason = err.message;
    out.blocker = 'engine';
    return out;
  }
  out.platforms = hostPlatforms();
  out.devices = await listDevices();
  if (!out.devices.length) {
    if (!out.adb && process.platform !== 'darwin') {
      out.deviceSetup = await emulatorPreflight();
      out.reason =
        'could not find adb. It ships in the Android SDK platform-tools, which install without ' +
        'Android Studio (see below), or set ANDROID_HOME to an SDK you already have.';
      out.blocker = 'adb';
      return out;
    }
    out.deviceSetup = await emulatorPreflight();
    out.reason = out.deviceSetup.canStart
      ? 'No device is attached. Start an emulator below, or plug in a phone with USB debugging enabled.'
      : 'No device is attached. Plug in a phone with USB debugging enabled, or set up a virtual device; no Android Studio required.';
    out.blocker = 'device';
    return out;
  }
  const first = out.devices[0];
  try {
    out.apps = await listApps(first.udid, first.platform);
  } catch (err) {
    out.reason = err.message;
    out.blocker = 'device';
    return out;
  }
  if (!out.apps.length) {
    // No working device has zero apps, so an empty list means it did not answer.
    out.reason = `${first.model} reported no installed apps, which a working device cannot do. Restart it and try again.`;
    out.blocker = 'device';
    return out;
  }
  out.available = true;
  return out;
}

// ---- the view tree as XML -------------------------------------------------

const xmlEsc = (v) =>
  String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Element types become tag names, so anything a tag cannot hold is replaced.
const tagOf = (type) => String(type || 'View').replace(/[^\w.:-]/g, '_').replace(/^[^A-Za-z]/, 'E$&');

function attrsOf(n) {
  const b = n.bounds || { x: 0, y: 0, width: 0, height: 0 };
  const raw = n.raw || {};
  // Android's label falls back to the text; only a label that differs is a
  // real content description, and only that may become a label= selector of
  // its own rather than a duplicate of text=.
  const desc = n.label && n.label !== n.text ? n.label : '';
  const attrs = {
    text: n.text,
    'content-desc': desc,
    label: n.label,
    value: n.value,
    placeholder: n.placeholder,
    'resource-id': n.identifier || n.resourceId,
    bounds: `[${b.x},${b.y}][${b.x + b.width},${b.y + b.height}]`,
    clickable: raw.clickable === true || raw.clickable === 'true' ? 'true' : undefined,
    checked: n.isChecked ? 'true' : undefined,
    enabled: n.isEnabled === false ? 'false' : 'true',
    focused: n.isFocused ? 'true' : undefined,
    displayed: n.isVisible === false ? 'false' : 'true',
  };
  return Object.entries(attrs)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => ` ${k}="${xmlEsc(v)}"`)
    .join('');
}

/**
 * Mobilewright's view tree as the XML page source ./mobileTree parses.
 *
 * @param {object[]} roots ViewNode roots from screen.viewTree().
 * @returns {string}
 */
function viewTreeToXml(roots) {
  const out = ['<?xml version="1.0" encoding="UTF-8"?><hierarchy>'];
  const walk = (n) => {
    const tag = tagOf(n.type);
    const kids = n.children || [];
    if (!kids.length) {
      out.push(`<${tag}${attrsOf(n)}/>`);
      return;
    }
    out.push(`<${tag}${attrsOf(n)}>`);
    kids.forEach(walk);
    out.push(`</${tag}>`);
  };
  (roots || []).forEach(walk);
  out.push('</hierarchy>');
  return out.join('');
}

// ---- session --------------------------------------------------------------

// The app's own keys mapped to the device's hardware buttons. Backspace has no
// button; it is sent as the DEL key, which mobilecli accepts on Android.
const BUTTONS = { Enter: 'ENTER', Escape: 'BACK' };

/** One recording/playback session against one device. */
class MobileDriver {
  constructor(device, opts) {
    this.device = device;
    this.platform = opts.platform;
    this.udid = opts.udid;
    this.size = opts.size;
  }

  /**
   * Connect to a device, and bring `app` to the foreground if one is given.
   *
   * @param {{platform?: string, udid?: string, app?: string}} opts
   * @returns {Promise<MobileDriver>}
   */
  static async open({ platform = 'Android', udid, app } = {}) {
    assertPlatform(platform);
    const lib = await loadMobilewright();
    let device;
    try {
      device = await launchDevice(lib, platform, udid);
    } catch (err) {
      throw statusError(501, `could not connect to the device: ${String(err.message).split('\n')[0]}`);
    }
    const size = await device.screenSize().catch(() => ({ width: 1080, height: 1920 }));
    const self = new MobileDriver(device, { platform, udid: device.id, size: { width: size.width, height: size.height } });
    if (app) await self.launchApp(app);
    return self;
  }

  async close() {
    await this.device.close().catch(() => {});
  }

  /** A deliberate pause, for replay's holds and settle times. */
  pause(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /** Bring an app to the foreground, and confirm it actually arrived. */
  async launchApp(pkg) {
    // noWaitAfter: Mobilewright's own wait throws when another package holds the
    // foreground, which is normal when an app's screen is hosted elsewhere
    // (Settings' search is com.google.android.settings.intelligence). The
    // session should open on whatever is showing, and report it, not fail.
    await this.device.launchApp(pkg, { noWaitAfter: true });
    // The launch resolves before the first frame is drawn; a step recorded or
    // replayed against a half-built screen fails for reasons unrelated to the app.
    await this.waitForPackage(pkg, 8000);
    return this.currentApp();
  }

  /** Stop the app and start it again from its launcher screen. */
  async restartApp(pkg) {
    await this.device.terminateApp(pkg).catch(() => {});
    return this.launchApp(pkg);
  }

  async waitForPackage(pkg, timeoutMs) {
    const end = Date.now() + timeoutMs;
    for (;;) {
      if ((await this.currentApp()) === pkg) return true;
      if (Date.now() >= end) return false;
      await this.pause(200);
    }
  }

  /** Foreground app id: the mobile equivalent of the current URL. */
  async currentApp() {
    return this.device
      .getForegroundApp()
      .then((a) => (a && a.bundleId) || null)
      .catch(() => null);
  }

  /** Mobilewright reports apps, not activities; the app id is the screen's address. */
  async currentActivity() {
    return null;
  }

  /** PNG bytes of the screen. */
  async screenshot() {
    return this.device.screen.screenshot();
  }

  /** The view tree as an XML page source (see viewTreeToXml). */
  async source() {
    return viewTreeToXml(await this.device.screen.viewTree());
  }

  /** The accessibility tree, parsed. Every hit-test and pick goes through this. */
  async tree() {
    return parseTree(await this.source());
  }

  /** Describe whatever is at a point, as the locator bundle a step carries. */
  async pick(x, y) {
    const nodes = await this.tree();
    const hit = nodeAt(nodes, x, y);
    return hit ? describe(hit, nodes) : null;
  }

  async tapAt(x, y) {
    await this.device.screen.tap(Math.round(x), Math.round(y));
  }

  async typeText(text) {
    await this.device.driver.typeText(String(text));
  }

  async pressKey(key) {
    if (BUTTONS[key]) {
      await this.device.screen.pressButton(BUTTONS[key]);
      return;
    }
    if (key === 'Backspace') {
      // mobilecli's key name, checked on an emulator: Android's own "DEL" is
      // rejected, and "DELETE" is the forward-delete key.
      await this.device.driver.pressKeys(['BACKSPACE']);
      return;
    }
    if (key === 'Tab') return; // native forms move focus by tapping, not by Tab
    await this.typeText(key);
  }

  async back() {
    await this.device.screen.goBack();
  }

  /**
   * Scroll by a fraction of the screen.
   *
   * `direction` is the direction the *content* moves, matching the web
   * engine's scroll step, so "down" reveals what is below. Mobilewright's swipe
   * takes the finger's direction, which is the opposite.
   */
  async swipe(direction = 'down', percent = 0.6) {
    const finger = { down: 'up', up: 'down', left: 'right', right: 'left' }[direction] || 'up';
    const share = Math.min(Math.max(Number(percent) || 0.6, 0.1), 0.9);
    const horizontal = finger === 'left' || finger === 'right';
    const distance = Math.round((horizontal ? this.size.width : this.size.height) * share);
    // Mobilewright starts the finger at the screen centre unless told otherwise,
    // so any travel over half the screen ends off-screen and the device rejects
    // it. Starting half the travel back from the centre keeps the gesture
    // centred and on screen for every share up to the 0.9 cap.
    const forward = finger === 'down' || finger === 'right' ? 1 : -1;
    const start = { startX: this.size.width / 2, startY: this.size.height / 2 };
    if (horizontal) start.startX -= (forward * distance) / 2;
    else start.startY -= (forward * distance) / 2;
    await this.device.screen.swipe(finger, { distance, ...start });
  }

  /**
   * First selector in the bundle that matches, polled until the budget runs out.
   *
   * A step carries several locators and replay takes whichever still resolves:
   * a native UI is rebuilt between OS versions much as markup is between
   * releases. Selectors Mobilewright cannot express (old XPath) are skipped.
   *
   * @returns {Promise<{el: object, how: string}|null>} `el` is a Mobilewright Locator.
   */
  async findFirst(selectors, timeoutMs) {
    const list = (selectors || [])
      .map((sel) => ({ sel, loc: toLocator(this.device.screen, sel) }))
      .filter((c) => c.loc);
    if (!list.length) return null;
    const end = Date.now() + timeoutMs;
    for (;;) {
      for (const { sel, loc } of list) {
        if ((await loc.count().catch(() => 0)) > 0) return { el: loc.first(), how: sel };
      }
      if (Date.now() >= end) return null;
      await this.pause(150);
    }
  }

  /** All visible text on screen, for diagnosing a failed step. */
  async visibleText() {
    const nodes = await this.tree();
    return nodes
      .map((n) => n.attrs.text || n.attrs['content-desc'] || n.attrs.label || '')
      .filter(Boolean)
      .join(' ');
  }
}

module.exports = {
  MobileDriver,
  capabilities,
  listDevices,
  listApps,
  installApp,
  loadMobilewright,
  viewTreeToXml,
};
