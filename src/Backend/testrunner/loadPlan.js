'use strict';

// The load-test plan the performance engine (testrunner/k6.js) runs: the caps,
// the CSV data sets, and the validation that turns the UI's no-code load
// profile into a normalised plan.
//
// Kept apart from k6.js because none of it is about k6: a target that is a
// private address, or a thread count over the cap, is a policy refusal that
// holds whichever tool generates the load. k6.js only decides how to run it.
//
// Placeholders: with a data set attached, `{{col}}` in the caller's text
// becomes `${col}` in the normalised plan, which k6.js substitutes from the
// current CSV row at run time. Without a data set the text stays `{{col}}` and
// is sent as typed.

const fs = require('fs');
// The same private-address rules every other server-side request follows.
const { isPrivateName, allowPrivateNetwork, addressProblem, HOW_TO_ALLOW } = require('../privateNetwork');

const MAX_THREADS = 50;
const MAX_LOOPS = 200;
const MAX_RAMP_UP_SECONDS = 300;
// Each target gets its own k6 scenario running at the full thread (VU) count
// concurrently with every other one — ten targets at fifty threads is
// already five hundred concurrent requests, which is plenty for what this
// feature is for (see normalisePlan on the caps).
const MAX_TARGETS = 10;

const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD'];

// ---- CSV data sets --------------------------------------------------------
// A run can attach a CSV so `{{colName}}` in a URL, header, username,
// password or body pulls a different value on every iteration — the same
// `{{ref}}` syntax the recorder's own data sets use (see testrunner/testdata.js),
// normalised to `${colName}` at plan-build time (see the module comment).

const MAX_DATA_SET_ROWS = 2000;
const COLUMN_NAME_RE = /^[A-Za-z_]\w*$/;

/**
 * A minimal RFC 4180 CSV parser: quoted fields, doubled-quote escaping,
 * commas and newlines inside quotes, and either line ending. `String.split`
 * would break on the first quoted field containing a comma, which is common
 * enough in real exports (a name, an address) that it is not an edge case.
 *
 * @returns {string[][]} one array per row, including the header row.
 */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  const pushField = () => {
    row.push(field);
    field = '';
  };
  const pushRow = () => {
    pushField();
    rows.push(row);
    row = [];
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += c;
      }
    } else if (c === '"' && field === '') {
      inQuotes = true;
    } else if (c === ',') {
      pushField();
    } else if (c === '\r') {
      /* paired \n handles the line break */
    } else if (c === '\n') {
      pushRow();
    } else {
      field += c;
    }
  }
  if (field.length || row.length) pushRow();
  // A trailing blank line (the common case of a file ending in \n) parses as
  // one empty field, not "no row" — dropped so it is not counted as data.
  return rows.filter((r) => !(r.length === 1 && r[0] === ''));
}

/**
 * Validates a CSV's header row and row lengths.
 *
 * @throws {Error} with `.status = 400` naming the first problem found.
 */
function validateCsvRows(rows, bad) {
  if (rows.length < 2) bad('The CSV needs a header row plus at least one data row.');
  const [header, ...dataRows] = rows;
  const seen = new Set();
  for (const name of header) {
    if (!COLUMN_NAME_RE.test(name)) {
      bad(`"${name}" is not a usable column name — use letters, digits and underscores, starting with a letter.`);
    }
    if (seen.has(name)) bad(`Column "${name}" appears more than once.`);
    seen.add(name);
  }
  if (dataRows.length > MAX_DATA_SET_ROWS) {
    bad(`At most ${MAX_DATA_SET_ROWS} data rows are supported (this file has ${dataRows.length}).`);
  }
  const badRow = dataRows.findIndex((r) => r.length !== header.length);
  if (badRow !== -1) {
    bad(`Row ${badRow + 2} has ${dataRows[badRow].length} column(s); the header has ${header.length}.`);
  }
  return { columns: header, rowCount: dataRows.length };
}

const TEMPLATE_RE = /\{\{(\w+)\}\}/g;
const PROTECTED_TOKEN_RE = /__TPL_(\w+)_TPL__/g;

// A target URL is parsed with `new URL()` to validate and split it into
// domain/path/etc — but the WHATWG URL parser percent-encodes `{` and `}` in
// a path (turning "{{row}}" into "%7B%7Brow%7D%7D") while leaving them alone
// in a query string, an inconsistency that would make `{{name}}` work in
// "?x={{name}}" and silently break in "/users/{{name}}". Swapping each
// placeholder for a plain-identifier token before parsing, then swapping it
// back afterwards, keeps it intact through either code path.
const protectTemplates = (str) => String(str).replace(TEMPLATE_RE, (_, name) => `__TPL_${name}_TPL__`);

/**
 * Turns a protected placeholder into `${name}` when a data set is
 * attached to supply it a value, or back into the exact `{{name}}` text the
 * caller typed when there is none — so referencing a column without a CSV
 * attached is inert text instead of a silently broken half-transform.
 */
const restoreTemplates = (str, asVariables) =>
  String(str).replace(PROTECTED_TOKEN_RE, (_, name) => (asVariables ? `\${${name}}` : `{{${name}}}`));

/** Applies the `{{name}}` -> `${name}` swap directly, for fields that never
 *  go through URL parsing (headers, body, username, password). */
const applyTemplate = (str, hasDataSet) =>
  hasDataSet ? String(str).replace(TEMPLATE_RE, (_, name) => `\${${name}}`) : str;

/**
 * Validates and normalises one target URL + method, sharing the caller's
 * headers/body — every target in a run answers to the same auth header or
 * request body, since a run is "these URLs, under this load", not a
 * different request built per target.
 *
 * @throws {Error} with `.status = 400` on anything that fails validation.
 */
function normaliseTarget(input, index, sharedHeaders, sharedBody, hasDataSet, bad) {
  const label = `Target #${index + 1}`;
  const targetUrl = String(input?.targetUrl || '').trim();
  if (!targetUrl) bad(`${label}: a URL is required.`);
  let url;
  try {
    url = new URL(protectTemplates(targetUrl));
  } catch {
    bad(`${label}: "${targetUrl}" is not a valid URL.`);
  }
  if (!/^https?:$/.test(url.protocol)) bad(`${label}: only http and https are supported.`);
  // Checked on the restored hostname: a templated host ("{{tenant}}.example.com")
  // would otherwise compare its protected placeholder token against the rules
  // and never match. This is only the quick, by-name check that can answer
  // while the form is validated; targetProblem does the full one, per CSV row
  // and with DNS, before a run starts.
  if (!allowPrivateNetwork() && isPrivateName(restoreTemplates(url.hostname, false))) {
    bad(`${label}: cannot be a loopback or private address. ${HOW_TO_ALLOW}`);
  }

  const method = String(input?.method || 'GET').toUpperCase();
  if (!METHODS.includes(method)) bad(`${label}: "${method}" is not a supported HTTP method.`);

  return {
    name: `${method} ${restoreTemplates(url.hostname, false)}${restoreTemplates(url.pathname, false)}`.slice(0, 120),
    protocol: url.protocol.replace(':', ''),
    domain: restoreTemplates(url.hostname, hasDataSet),
    port: url.port || (url.protocol === 'https:' ? '443' : '80'),
    path: restoreTemplates((url.pathname || '/') + (url.search || ''), hasDataSet),
    method,
    headers: sharedHeaders,
    body: ['POST', 'PUT', 'PATCH'].includes(method) ? sharedBody : '',
  };
}

/**
 * Validates and normalises a load-test request from the UI: one or more
 * target URLs, each run as its own k6 scenario so they generate load
 * concurrently rather than one after another, sharing one thread/ramp-up/loop
 * profile and one set of headers/body.
 *
 * The caps here are deliberate, not arbitrary round numbers: load testing is
 * the first feature in the product that can point real, sustained network load at
 * a third party, so "no code" must not also mean "no limit". A test that
 * genuinely needs more than this is exactly the kind of test that should be
 * run from a dedicated load-testing setup, not a landing-page feature.
 *
 * `dataSet`, if given (`{path, columns}`, as stored by routes/performance.js after
 * a CSV upload), is what makes `{{colName}}` in a target URL, header,
 * username, password or body mean something — see applyTemplate()/
 * restoreTemplates() above. Without one, that text is inert: it is not an
 * error to type it, it simply is not replaced with anything.
 *
 * @throws {Error} with `.status = 400` on anything that fails validation.
 */
function normalisePlan(input = {}, dataSet = null) {
  const bad = (msg) => {
    const e = new Error(msg);
    e.status = 400;
    throw e;
  };

  const threads = Math.round(Number(input.threads));
  if (!Number.isFinite(threads) || threads < 1 || threads > MAX_THREADS) {
    bad(`threads must be a whole number from 1 to ${MAX_THREADS}.`);
  }
  const rampUpSeconds = Math.round(Number(input.rampUpSeconds));
  if (!Number.isFinite(rampUpSeconds) || rampUpSeconds < 0 || rampUpSeconds > MAX_RAMP_UP_SECONDS) {
    bad(`rampUpSeconds must be a whole number from 0 to ${MAX_RAMP_UP_SECONDS}.`);
  }
  const loops = Math.round(Number(input.loops));
  if (!Number.isFinite(loops) || loops < 1 || loops > MAX_LOOPS) {
    bad(`loops must be a whole number from 1 to ${MAX_LOOPS}.`);
  }

  const hasDataSet = !!dataSet;
  const tpl = (s) => applyTemplate(s, hasDataSet);

  const sharedHeaders =
    input.headers && typeof input.headers === 'object' && !Array.isArray(input.headers)
      ? Object.entries(input.headers)
          .filter(([k]) => k && String(k).trim())
          .map(([k, v]) => [tpl(String(k).trim()), tpl(String(v ?? ''))])
      : [];
  const sharedBody = tpl(String(input.body || ''));

  // Optional: HTTP Basic credentials, shared across every target the same way
  // headers and the body are. A username with no password is kept as an empty
  // password rather than rejected — some services genuinely use one — but no
  // username means no auth at all, since a password alone is not a credential
  // Basic auth can send.
  const username = tpl(String(input.username || '').trim());
  const password = tpl(String(input.password || ''));
  const auth = username ? { username, password } : null;

  const rawTargets = Array.isArray(input.targets) ? input.targets : [];
  if (!rawTargets.length) bad('At least one target URL is required.');
  if (rawTargets.length > MAX_TARGETS) bad(`At most ${MAX_TARGETS} target URLs are supported in one run.`);

  const requests = rawTargets.map((t, i) => normaliseTarget(t, i, sharedHeaders, sharedBody, hasDataSet, bad));

  return {
    name: String(input.name || 'Load test').slice(0, 120),
    threads,
    rampUpSeconds,
    loops,
    requests,
    auth,
    dataSet,
  };
}

/**
 * A data set's rows as objects keyed by column, parsed with the same parser
 * the upload was validated with. Shared by the k6 run files and the target
 * check, so both see exactly the same values.
 *
 * @param {{path: string}} dataSet
 * @returns {object[]}
 */
function dataSetRows(dataSet) {
  const [header, ...rows] = parseCsv(fs.readFileSync(dataSet.path, 'utf8'));
  return rows.map((r) => Object.fromEntries(header.map((h, i) => [h, r[i]])));
}

/**
 * The URL k6 will request for a target and data row. Must stay identical to
 * the URL built in k6.js's script (hit()): that is the address actually
 * requested, so it is the one that has to be checked.
 *
 * @param {object} target a normalised target.
 * @param {object|null} row a data-set row, or null.
 * @returns {string}
 */
function targetUrlFor(target, row) {
  const fill = (s) => (row ? String(s).replace(/\$\{(\w+)\}/g, (m, k) => (k in row ? row[k] : m)) : s);
  return `${target.protocol}://${fill(target.domain)}:${target.port}${fill(target.path)}`;
}

/**
 * Why a run must not start because it would load a private address, or null.
 *
 * Every address the run can hit is checked, not only the URL as typed: with a
 * data set the host can come from the CSV ("${tenant}.example.com"), and a
 * row's value is free to name 127.0.0.1 or to smuggle a host in with "@".
 * Each distinct origin is checked once, by name and by DNS.
 *
 * A load test pointed inward is worse than one request: it is built to send
 * hundreds at once, at the server's own neighbours.
 *
 * @param {object} plan from normalisePlan.
 * @returns {Promise<string|null>}
 */
async function targetProblem(plan) {
  if (allowPrivateNetwork()) return null;
  const rows = plan.dataSet ? dataSetRows(plan.dataSet) : [null];
  const origins = new Map();
  plan.requests.forEach((target, t) => {
    rows.forEach((row, r) => {
      let origin;
      try {
        origin = new URL(targetUrlFor(target, row)).origin;
      } catch {
        return; // k6 would fail this request itself; it reaches nobody.
      }
      if (!origins.has(origin)) origins.set(origin, { t, r: row ? r + 1 : null });
    });
  });
  for (const [origin, where] of origins) {
    // eslint-disable-next-line no-await-in-loop
    const refused = await addressProblem(origin);
    if (refused) return `Target #${where.t + 1}${where.r ? `, data row ${where.r},` : ''} would load ${origin}. ${refused}`;
  }
  return null;
}

module.exports = {
  normalisePlan,
  dataSetRows,
  targetUrlFor,
  targetProblem,
  parseCsv,
  validateCsvRows,
  MAX_THREADS,
  MAX_LOOPS,
  MAX_RAMP_UP_SECONDS,
  MAX_TARGETS,
  MAX_DATA_SET_ROWS,
};
