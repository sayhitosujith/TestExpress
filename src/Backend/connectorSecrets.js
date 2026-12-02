// Encryption for connector credentials (API tokens for Jira, Slack and so on).
//
// Unlike a password or an API token this app issues, a connector secret has to
// be READ BACK: the server sends it to the other app on every call. So it can
// not be hashed; it is encrypted instead, with AES-256-GCM, under a key that
// lives only in the server's environment (CONNECTOR_SECRET_KEY). A copy of the
// database without that variable is a copy without the secrets.
//
// GCM rather than CBC because it authenticates: a ciphertext edited in the
// database fails to decrypt instead of decrypting to something else.
const crypto = require('crypto');

const VERSION = 'v1';

/**
 * The 32-byte key, derived from CONNECTOR_SECRET_KEY, or null when it is unset.
 *
 * Hashed rather than used raw so any reasonably long string works as the
 * variable's value; the strength is the string's, so it should be random
 * (for example `openssl rand -base64 32`).
 */
function key() {
  const raw = process.env.CONNECTOR_SECRET_KEY;
  if (!raw || String(raw).length < 16) return null;
  return crypto.createHash('sha256').update(String(raw)).digest();
}

/** Whether secrets can be stored at all on this server. */
const isReady = () => key() !== null;

/**
 * Encrypts a secret for storage.
 *
 * @param {string} plain the secret as typed.
 * @returns {string} `v1:` followed by base64 of iv, auth tag and ciphertext.
 * @throws {Error} when CONNECTOR_SECRET_KEY is not set.
 */
function encrypt(plain) {
  const k = key();
  if (!k) throw new Error('CONNECTOR_SECRET_KEY is not set on the server, so credentials cannot be stored.');
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', k, iv);
  const data = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
  return `${VERSION}:${Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64')}`;
}

/**
 * Decrypts a stored secret.
 *
 * @param {string} stored a value from encrypt().
 * @returns {string} the secret.
 * @throws {Error} when the key is missing, has changed, or the value was tampered with.
 */
function decrypt(stored) {
  const k = key();
  if (!k) throw new Error('CONNECTOR_SECRET_KEY is not set on the server.');
  const [version, body] = String(stored || '').split(':');
  if (version !== VERSION || !body) throw new Error('A stored credential is in an unknown format. Enter it again.');
  const buf = Buffer.from(body, 'base64');
  try {
    const decipher = crypto.createDecipheriv('aes-256-gcm', k, buf.subarray(0, 12));
    decipher.setAuthTag(buf.subarray(12, 28));
    return Buffer.concat([decipher.update(buf.subarray(28)), decipher.final()]).toString('utf8');
  } catch {
    // Almost always a changed CONNECTOR_SECRET_KEY rather than tampering.
    throw new Error('A stored credential could not be decrypted (has CONNECTOR_SECRET_KEY changed?). Enter it again.');
  }
}

module.exports = { isReady, encrypt, decrypt };
