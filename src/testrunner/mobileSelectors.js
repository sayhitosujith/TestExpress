'use strict';

// The selector strings a recorded mobile step carries, and how each becomes a
// Mobilewright Locator.
//
// A step stores strings rather than Locator objects because it is JSON: it
// lives in localStorage, in the database and in exported specs. The format is
// Mobilewright's own vocabulary, written the way Playwright writes chained
// selectors, so a step reads as what it does:
//
//   label=Sign in                  screen.getByLabel('Sign in')
//   text=Continue                  screen.getByText('Continue')
//   testId=com.app:id/login        screen.getByTestId('com.app:id/login')
//   type=android.widget.EditText   screen.getByType('android.widget.EditText')
//   testId=x && text=Save          getByTestId('x').and(getByText('Save'))
//   text=Item >> nth=2             getByText('Item').nth(2)   (0-based)
//
// Recordings made before the move from Appium carry Appium strings instead
// (`~desc`, `android=new UiSelector()…`, `id=…`, XPath). parseSelector reads
// those too, so no stored test needs migrating. XPath has no Mobilewright
// equivalent and parses to null: replay skips it and falls through to the
// step's other selectors and its recorded text.
//
// Shared, like ./pwLocator: the replay engine in ../Backend/testrunner builds
// Locators from these strings and the exporter in ./pom.js writes them as code,
// and two parsers would sooner or later disagree about what a step targets.
// CommonJS with no object spread, for the reason ./spec.js gives.

const KINDS = new Set(['label', 'text', 'testId', 'type']);

/**
 * A selector string as a strategy, or null when it cannot be expressed as a
 * Mobilewright locator.
 *
 * @param {string} sel a stored selector, in either format.
 * @returns {{parts: {kind: string, value: string}[], nth: number|null}|null}
 */
function parseSelector(sel) {
  const raw = String(sel || '').trim();
  if (!raw) return null;
  return parseNative(raw) || parseAppium(raw);
}

function parseNative(raw) {
  let body = raw;
  let nth = null;
  const nthMatch = /\s*>>\s*nth=(\d+)\s*$/.exec(body);
  if (nthMatch) {
    nth = Number(nthMatch[1]);
    body = body.slice(0, nthMatch.index);
  }
  const parts = [];
  for (const piece of body.split(/\s+&&\s+/)) {
    const m = /^(label|text|testId|type)=([\s\S]+)$/.exec(piece);
    if (!m || !KINDS.has(m[1])) return null;
    parts.push({ kind: m[1], value: m[2] });
  }
  return parts.length ? { parts, nth } : null;
}

// UiSelector string arguments as Appium wrote them: double-quoted, backslash-escaped.
const unescape = (s) => s.replace(/\\(["\\])/g, '$1');

function parseAppium(raw) {
  if (raw.startsWith('~')) return { parts: [{ kind: 'label', value: raw.slice(1) }], nth: null };
  if (raw.startsWith('id=')) return { parts: [{ kind: 'testId', value: raw.slice(3) }], nth: null };
  if (raw.startsWith('android=new UiSelector()')) {
    const parts = [];
    let nth = null;
    const call = /\.(\w+)\((?:"((?:[^"\\]|\\.)*)"|(\d+))\)/g;
    let m;
    while ((m = call.exec(raw))) {
      const [, method, str, num] = m;
      if (method === 'text' && str != null) parts.push({ kind: 'text', value: unescape(str) });
      else if (method === 'resourceId' && str != null) parts.push({ kind: 'testId', value: unescape(str) });
      else if (method === 'description' && str != null) parts.push({ kind: 'label', value: unescape(str) });
      else if (method === 'className' && str != null) parts.push({ kind: 'type', value: unescape(str) });
      else if (method === 'instance' && num != null) nth = Number(num);
      else return null; // a UiSelector clause Mobilewright cannot express
    }
    return parts.length ? { parts, nth } : null;
  }
  return null; // XPath, iOS predicate strings, class chains
}

/** A strategy back as a stored string, in the Mobilewright format. */
function formatSelector({ parts, nth }) {
  const body = parts.map((p) => `${p.kind}=${p.value}`).join(' && ');
  return nth == null ? body : `${body} >> nth=${nth}`;
}

/** A stored selector in the Mobilewright format: legacy Appium strings translated, null when inexpressible. */
const normalizeSelector = (sel) => {
  const parsed = parseSelector(sel);
  return parsed ? formatSelector(parsed) : null;
};

const EXACT = { exact: true };

function single(screen, { kind, value }) {
  if (kind === 'label') return screen.getByLabel(value, EXACT);
  if (kind === 'text') return screen.getByText(value, EXACT);
  if (kind === 'testId') return screen.getByTestId(value);
  return screen.getByType(value);
}

/**
 * A stored selector as Mobilewright source, for an exported spec: the code
 * form of {@link toLocator}, built from the same parse so the two cannot drift.
 *
 * @param {string} sel a stored selector.
 * @param {string} root the expression the locator hangs off, e.g. `this.screen`.
 * @returns {string|null} null when the selector has no Mobilewright equivalent.
 */
function locatorSource(sel, root) {
  const parsed = parseSelector(sel);
  if (!parsed) return null;
  const call = ({ kind, value }) => {
    const v = JSON.stringify(value);
    if (kind === 'label') return `${root}.getByLabel(${v}, { exact: true })`;
    if (kind === 'text') return `${root}.getByText(${v}, { exact: true })`;
    if (kind === 'testId') return `${root}.getByTestId(${v})`;
    return `${root}.getByType(${v})`;
  };
  let out = call(parsed.parts[0]);
  for (const part of parsed.parts.slice(1)) out += `.and(${call(part)})`;
  return parsed.nth == null ? out : `${out}.nth(${parsed.nth})`;
}

/**
 * The Mobilewright Locator for a stored selector, or null when it has none.
 *
 * Exact matching throughout: a recorded selector names one element, and a
 * substring match would let "Save" land on "Save draft".
 *
 * @param {object} screen a Mobilewright Screen.
 * @param {string} sel a stored selector.
 * @returns {object|null} a Locator.
 */
function toLocator(screen, sel) {
  const parsed = parseSelector(sel);
  if (!parsed) return null;
  let loc = single(screen, parsed.parts[0]);
  for (const part of parsed.parts.slice(1)) loc = loc.and(single(screen, part));
  return parsed.nth == null ? loc : loc.nth(parsed.nth);
}

module.exports = { parseSelector, formatSelector, normalizeSelector, toLocator, locatorSource };
