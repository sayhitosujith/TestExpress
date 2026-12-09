'use strict';

// Where the Android SDK is on this machine, and the jobs that still need its own
// tools after the move to Mobilewright: booting an emulator (./emulator, which
// talks to `adb`), reading an APK's package name (`aapt`), and installing an
// APK, because Mobilewright's install hides the reason a device refuses one.
//
// Device and app listing go through Mobilewright instead (./mobilewright), so
// every device id the UI sees is Mobilewright's; installApk maps it to adb's.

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

/**
 * The AVD an emulator was booted from.
 *
 * @param {string} serial adb serial, e.g. "emulator-5554".
 * @returns {Promise<string|null>} AVD name, or null for a physical device or an
 *   emulator still too early in its boot to answer.
 */
async function avdNameOf(serial) {
  if (!serial.startsWith('emulator-')) return null;
  try {
    const { stdout } = await execFileAsync(findAdb(), ['-s', serial, 'shell', 'getprop', 'ro.boot.qemu.avd_name'], {
      timeout: 10_000,
    });
    return stdout.trim() || null;
  } catch {
    return null;
  }
}

/**
 * The adb serial behind a Mobilewright device id.
 *
 * Mobilewright names an emulator by its AVD ("Pixel_10a") but adb by its port
 * ("emulator-5554"); a physical device has the same id in both.
 *
 * @param {string} [udid] Mobilewright device id; when omitted, the only device.
 * @returns {Promise<string>} adb serial.
 */
async function adbSerialFor(udid) {
  const online = (await listAndroidDevices()).filter((d) => d.state === 'device');
  if (!udid) {
    if (online.length === 1) return online[0].udid;
    throw Object.assign(new Error(`${online.length} Android devices are connected; pick one.`), { status: 400 });
  }
  if (online.some((d) => d.udid === udid)) return udid;
  for (const d of online) {
    if ((await avdNameOf(d.udid)) === udid) return d.udid;
  }
  throw Object.assign(new Error(`adb cannot see the device "${udid}". Is it still running?`), { status: 404 });
}

// What each install refusal means for the person holding the APK. adb's own
// codes are accurate but name the fix only to someone who already knows it.
const INSTALL_FAILURES = {
  INSTALL_FAILED_UPDATE_INCOMPATIBLE:
    'a copy of this app signed with a different key is already on the device. Replace it to install this build; that wipes the app’s data on the device.',
  INSTALL_FAILED_VERSION_DOWNGRADE:
    'the device already has a newer version of this app. Replace it to install this build; that wipes the app’s data on the device.',
  INSTALL_FAILED_NO_MATCHING_ABIS:
    "this APK has native code for a CPU the device does not have (for example an ARM-only build on an x86_64 emulator). Use a build that includes the device's CPU, or a device that matches it.",
  INSTALL_FAILED_OLDER_SDK: "this APK needs a newer Android version than the device runs.",
  INSTALL_FAILED_INSUFFICIENT_STORAGE: 'the device is out of storage. Free some space, then install again.',
  INSTALL_PARSE_FAILED_NO_CERTIFICATES: 'this APK is not signed. Build a signed APK (a debug build is signed automatically).',
  INSTALL_FAILED_INVALID_APK: 'this file is not a complete, valid APK.',
  INSTALL_PARSE_FAILED_NOT_APK: 'this file is not an APK.',
};

// The refusals that uninstalling the installed copy cures. Android allows
// neither a downgrade nor a signing-key change in place on a production image,
// even with `install -d`, unless the app is a debuggable build.
const NEEDS_REPLACE = new Set(['INSTALL_FAILED_UPDATE_INCOMPATIBLE', 'INSTALL_FAILED_VERSION_DOWNGRADE']);

/**
 * Install an APK through adb.
 *
 * Used instead of Mobilewright's installApp for Android because mobilecli
 * reduces every refusal to "exit status 1", and the reason (signature clash,
 * wrong CPU, downgrade) is what decides the fix. `-r` replaces an installed
 * copy, as uploading a new build means; `-t` accepts the test-only APKs
 * Android Studio's Run button produces.
 *
 * @param {string} apkPath
 * @param {string} [udid] Mobilewright device id.
 * @param {{replacePackage?: string|null}} [opts] `replacePackage` uninstalls
 *   that package first, wiping its data on the device. Only ever on the
 *   tester's explicit request, after a refusal coded "replace-needed".
 * @throws {Error} with status 400 and the device's reason when it refuses, and
 *   `code: "replace-needed"` when replacing the installed copy would succeed.
 */
async function installApk(apkPath, udid, { replacePackage = null } = {}) {
  const adb = findAdb();
  if (!adb) throw Object.assign(new Error('could not find adb (Android SDK platform-tools).'), { status: 501 });
  const serial = await adbSerialFor(udid);
  if (replacePackage) {
    // A failure here ("not installed") is not worth reporting: the install
    // below either succeeds or says what is still in the way.
    await execFileAsync(adb, ['-s', serial, 'uninstall', replacePackage], { timeout: 60_000 }).catch(() => {});
  }
  let out;
  try {
    const r = await execFileAsync(adb, ['-s', serial, 'install', '-r', '-t', apkPath], {
      timeout: 5 * 60_000,
      maxBuffer: 4 * 1024 * 1024,
    });
    out = `${r.stdout}\n${r.stderr}`;
  } catch (err) {
    out = `${err.stdout || ''}\n${err.stderr || ''}\n${err.message}`;
  }
  if (/^Success/m.test(out)) return;
  const code = (/\b(INSTALL_[A-Z_]+)/.exec(out) || [])[1];
  const detail = code
    ? `${INSTALL_FAILURES[code] || 'the device gave no further detail.'} (${code})`
    : out.trim().split('\n').filter(Boolean).pop() || 'adb gave no output.';
  throw Object.assign(new Error(detail), { status: 400, code: NEEDS_REPLACE.has(code) ? 'replace-needed' : undefined });
}

module.exports = {
  sdkRoots,
  findSdkRoot,
  findAdb,
  listAndroidDevices,
  avdNameOf,
  findBuildTool,
  readApkInfo,
  installApk,
};
