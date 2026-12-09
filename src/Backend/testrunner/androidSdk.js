'use strict';

// Where the Android SDK is on this machine, and the two jobs that still need its
// own tools after the move to Mobilewright: booting an emulator (./emulator,
// which talks to `adb`) and reading an APK's package name (`aapt`), which
// Mobilewright's installApp does not report.
//
// Device listing, app listing and installs go through Mobilewright instead
// (./mobilewright), so that every device id the UI sees is Mobilewright's.

const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');
const { promisify } = require('util');

const execFileAsync = promisify(execFile);

/**
 * Every place an Android SDK is plausibly installed, most explicit first.
 *
 * Worth guessing rather than trusting the environment: Android Studio installs
 * the SDK to a well-known place but sets no environment variables, so a machine
 * that can clearly run an emulator routinely has neither ANDROID_HOME nor adb on
 * PATH. The tool lookups and the emulator launcher need this same list.
 *
 * @returns {string[]} candidate SDK roots, deduplicated, existing or not.
 */
function sdkRoots() {
  return [
    process.env.ANDROID_HOME,
    process.env.ANDROID_SDK_ROOT,
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Android', 'Sdk'),
    process.env.HOME && path.join(process.env.HOME, 'Library', 'Android', 'sdk'),
    process.env.HOME && path.join(process.env.HOME, 'Android', 'Sdk'),
  ].filter(Boolean);
}

/**
 * The SDK root that actually holds platform-tools.
 *
 * @returns {string|null} absolute path, or null when no SDK can be found.
 */
function findSdkRoot() {
  for (const root of sdkRoots()) {
    if (fs.existsSync(path.join(root, 'platform-tools'))) return root;
  }
  return null;
}

/**
 * Locate `adb`.
 *
 * @returns {string|null} absolute path to adb, or null if it cannot be found.
 */
function findAdb() {
  const exe = process.platform === 'win32' ? 'adb.exe' : 'adb';
  for (const root of sdkRoots()) {
    const p = path.join(root, 'platform-tools', exe);
    if (fs.existsSync(p)) return p;
  }
  return null;
}

/**
 * Devices and emulators `adb` can currently see.
 *
 * @returns {Promise<Array<{udid: string, state: string, model: string|null}>>}
 */
async function listAndroidDevices() {
  const adb = findAdb();
  if (!adb) return [];
  try {
    const { stdout } = await execFileAsync(adb, ['devices', '-l'], { timeout: 10_000 });
    return stdout
      .split('\n')
      .slice(1)
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith('*'))
      .map((line) => {
        const [udid, state, ...rest] = line.split(/\s+/);
        const meta = rest.join(' ');
        const model = /model:(\S+)/.exec(meta);
        return { udid, state, model: model ? model[1].replace(/_/g, ' ') : null };
      })
      .filter((d) => d.udid && d.state);
  } catch {
    return [];
  }
}

/**
 * Locate a build-tools binary (`aapt`, `aapt2`).
 *
 * Versioned directories, newest first: the SDK keeps every build-tools release
 * it has ever downloaded, and an old `aapt` fails to parse an APK built against
 * a newer platform.
 *
 * @returns {string|null} absolute path, or null when build-tools is absent.
 */
function findBuildTool(name) {
  const exe = process.platform === 'win32' ? `${name}.exe` : name;
  for (const root of sdkRoots()) {
    const dir = path.join(root, 'build-tools');
    if (!fs.existsSync(dir)) continue;
    const versions = fs
      .readdirSync(dir)
      .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
    for (const v of versions) {
      const p = path.join(dir, v, exe);
      if (fs.existsSync(p)) return p;
    }
  }
  return null;
}

/**
 * Read an APK's identity without installing it.
 *
 * The package name is what every later call needs — activateApp, the step's
 * `url`, the exported spec's APP constant — and the only place it exists is
 * inside the APK's manifest. Asking the device after installing would work only
 * for an app that was not already installed, so it is read from the file.
 *
 * @param {string} apkPath
 * @returns {Promise<{package: string, activity: string|null, label: string|null, versionName: string|null}>}
 */
async function readApkInfo(apkPath) {
  // aapt2 first: aapt (v1) fails outright on APKs using newer manifest
  // features, and the error it gives ("failed to open") does not say why.
  const tools = [findBuildTool('aapt2'), findBuildTool('aapt')].filter(Boolean);
  if (!tools.length) {
    const e = new Error(
      'could not find aapt/aapt2. Install Android SDK Build-Tools ' +
        '(Android Studio > SDK Manager > SDK Tools > Android SDK Build-Tools).',
    );
    e.status = 501;
    throw e;
  }
  let lastErr = null;
  for (const tool of tools) {
    try {
      const { stdout } = await execFileAsync(tool, ['dump', 'badging', apkPath], {
        timeout: 60_000,
        maxBuffer: 8 * 1024 * 1024,
      });
      const pkg = /package: name='([^']+)'/.exec(stdout);
      if (!pkg) throw new Error('no package name in the manifest');
      return {
        package: pkg[1],
        activity: (/launchable-activity: name='([^']+)'/.exec(stdout) || [])[1] || null,
        label: (/application-label:'([^']*)'/.exec(stdout) || [])[1] || null,
        versionName: (/versionName='([^']*)'/.exec(stdout) || [])[1] || null,
      };
    } catch (err) {
      lastErr = err;
    }
  }
  const e = new Error(
    `could not read that APK: ${String(lastErr && lastErr.message).split('\n')[0]}. ` +
      'An .aab or .apks bundle is not an APK — export a universal APK first.',
  );
  e.status = 400;
  throw e;
}

module.exports = { sdkRoots, findSdkRoot, findAdb, listAndroidDevices, findBuildTool, readApkInfo };
