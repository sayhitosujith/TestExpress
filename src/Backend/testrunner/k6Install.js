// Installs a k6 release a Super Admin approved in Settings → Skills.
//
// k6 is a standalone binary rather than an npm package, so this downloads the
// release archive for this platform from GitHub, refuses it unless its
// SHA-256 matches the checksums file published with the release, unpacks it,
// checks the binary reports the expected version, and only then moves it into
// the folder findK6() looks in first. Any failure leaves the k6 in use as it was.
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, spawnSync } = require('child_process');
const { MANAGED_K6 } = require('./k6');

const RELEASES = 'https://github.com/grafana/k6/releases/download';
const DOWNLOAD_TIMEOUT_MS = 10 * 60 * 1000;
const VERSION = /^\d+\.\d+\.\d+$/;

/**
 * The release archive for this machine, named the way k6 names its assets,
 * e.g. k6-v2.4.0-windows-amd64.zip. Throws on a platform k6 does not ship for.
 */
function assetFor(version) {
  const osName = { win32: 'windows', linux: 'linux', darwin: 'macos' }[process.platform];
  const arch = { x64: 'amd64', arm64: 'arm64' }[process.arch];
  if (!osName || !arch) throw new Error(`k6 publishes no build for ${process.platform}/${process.arch}`);
  const base = `k6-v${version}-${osName}-${arch}`;
  return { base, file: `${base}.${osName === 'linux' ? 'tar.gz' : 'zip'}` };
}

/** What installing `version` does, in words, for the approval popup. */
function describeInstall(version) {
  const { file } = assetFor(version);
  return [
    `download ${file} from github.com/grafana/k6`,
    `check its SHA-256 against k6-v${version}-checksums.txt`,
    `install it to src/Backend/.engines/k6/${path.basename(MANAGED_K6)}`,
  ];
}

async function download(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS) });
  if (!res.ok) throw new Error(`downloading ${url} failed: GitHub answered ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

/**
 * Unpacks with the system tar: bsdtar reads zip as well as tar.gz. On Windows
 * the one in System32 by full path, so a Git-for-Windows tar earlier on PATH
 * (which cannot read zip) is never picked up.
 */
function extract(archive, into) {
  const tar = process.platform === 'win32' ? path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe') : 'tar';
  return new Promise((resolve, reject) => {
    const child = spawn(tar, ['-xf', archive, '-C', into], { windowsHide: true });
    let err = '';
    child.stderr.on('data', (c) => (err += c));
    child.on('error', reject);
    child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`unpacking failed: ${err.trim() || `tar exited with ${code}`}`))));
  });
}

/**
 * Downloads, verifies and installs k6 `version`, logging each step.
 *
 * @param {string} version e.g. "2.4.0"; anything else is refused.
 * @param {(line: string) => void} log progress for the Skills tab.
 */
async function installK6(version, log) {
  if (!VERSION.test(version)) throw new Error(`refused to install k6 "${version}"`);
  const { base, file } = assetFor(version);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'k6-update-'));
  try {
    log(`downloading k6-v${version}-checksums.txt`);
    const sums = (await download(`${RELEASES}/v${version}/k6-v${version}-checksums.txt`)).toString('utf8');
    const line = sums.split(/\r?\n/).find((l) => l.trim().endsWith(` ${file}`) || l.trim().endsWith(`*${file}`));
    const expected = line && line.trim().split(/\s+/)[0].toLowerCase();
    if (!expected || !/^[0-9a-f]{64}$/.test(expected)) throw new Error(`the checksums file lists no SHA-256 for ${file}`);

    log(`downloading ${file}`);
    const archive = await download(`${RELEASES}/v${version}/${file}`);
    const actual = crypto.createHash('sha256').update(archive).digest('hex');
    if (actual !== expected) throw new Error(`${file} failed its checksum (expected ${expected}, got ${actual}); nothing was installed`);
    log(`checksum OK (sha256 ${actual.slice(0, 16)}…)`);

    const archivePath = path.join(tmp, file);
    fs.writeFileSync(archivePath, archive);
    await extract(archivePath, tmp);
    const unpacked = path.join(tmp, base, path.basename(MANAGED_K6));
    if (!fs.existsSync(unpacked)) throw new Error(`${file} did not contain ${base}/${path.basename(MANAGED_K6)}`);
    if (process.platform !== 'win32') fs.chmodSync(unpacked, 0o755);
    const reported = spawnSync(unpacked, ['version'], { encoding: 'utf8', windowsHide: true, timeout: 10000 }).stdout || '';
    if (!reported.includes(`v${version}`)) throw new Error(`the downloaded k6 reports "${reported.trim()}", not v${version}`);
    log(reported.trim());

    // Copy beside the target, then rename over it, so a load test starting at
    // this moment finds either the old binary or the new one, never half of one.
    fs.mkdirSync(path.dirname(MANAGED_K6), { recursive: true });
    const staged = `${MANAGED_K6}.new`;
    fs.copyFileSync(unpacked, staged);
    if (process.platform !== 'win32') fs.chmodSync(staged, 0o755);
    try {
      fs.renameSync(staged, MANAGED_K6);
    } catch (err) {
      fs.rmSync(staged, { force: true });
      throw new Error(`could not replace ${MANAGED_K6} (is a load test running?): ${err.message}`);
    }
    log(`installed to ${MANAGED_K6}`);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

module.exports = { installK6, describeInstall };
