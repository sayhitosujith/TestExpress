// AWS Signature Version 4.
//
// Two AWS calls are made: Bedrock's model list (testing a key) and Bedrock's
// Converse (writing a test). The AWS SDK would add a large dependency tree for
// those, so the signing is done here: it is a fixed, documented algorithm, and
// this module is checked against AWS's own published test vector.
const crypto = require('crypto');

const sha256 = (data) => crypto.createHash('sha256').update(data, 'utf8').digest('hex');
const hmac = (key, data) => crypto.createHmac('sha256', key).update(data, 'utf8').digest();

// RFC 3986 encoding, as SigV4 requires: encodeURIComponent leaves !'()* alone.
const encode = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

/**
 * Signs a request and returns the headers to send.
 *
 * @param {object} req
 * @param {string} req.url the full https URL, path segments already URI-encoded
 *   (a Bedrock model id carries a ":", sent as %3A).
 * @param {string} [req.method] defaults to GET.
 * @param {string} [req.body] the exact body that will be sent; empty for none.
 * @param {string} req.region e.g. "us-east-1".
 * @param {string} req.service the signing name, e.g. "bedrock".
 * @param {{accessKeyId: string, secretAccessKey: string, sessionToken?: string}} req.credentials
 * @param {Date} [req.now] the signing time; fixed only by tests.
 * @returns {Record<string, string>} host, x-amz-date, optional x-amz-security-token, authorization.
 */
function signRequest({ url, method = 'GET', body = '', region, service, credentials, now = new Date() }) {
  const u = new URL(url);
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const day = amzDate.slice(0, 8);

  const headers = { host: u.host, 'x-amz-date': amzDate };
  if (credentials.sessionToken) headers['x-amz-security-token'] = credentials.sessionToken;
  const names = Object.keys(headers).sort();

  const query = [...u.searchParams]
    .map(([k, v]) => [encode(k), encode(v)])
    .sort(([a, x], [b, y]) => (a === b ? (x < y ? -1 : 1) : a < b ? -1 : 1))
    .map(([k, v]) => `${k}=${v}`)
    .join('&');
  // Every service but S3 signs the path encoded twice: once as sent, once more here.
  const path = u.pathname.split('/').map(encode).join('/') || '/';

  const canonical = [method, path, query, names.map((n) => `${n}:${headers[n]}\n`).join(''), names.join(';'), sha256(body)].join('\n');
  const scope = `${day}/${region}/${service}/aws4_request`;
  const toSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256(canonical)].join('\n');

  const key = [day, region, service, 'aws4_request'].reduce((k, part) => hmac(k, part), `AWS4${credentials.secretAccessKey}`);
  const signature = crypto.createHmac('sha256', key).update(toSign, 'utf8').digest('hex');

  return {
    ...headers,
    authorization: `AWS4-HMAC-SHA256 Credential=${credentials.accessKeyId}/${scope}, SignedHeaders=${names.join(';')}, Signature=${signature}`,
  };
}

module.exports = { signRequest };
