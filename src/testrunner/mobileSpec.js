// Mobilewright export for TestExpress mobile recordings: the step mapping.
//
// The counterpart of ./spec.js, which emits Playwright for the two browser
// engines. A native recording cannot export as Playwright — there is no page to
// goto and no CSS to select with — so it exports as the runner that actually
// drives it: a `@mobilewright/test` spec, run with `npx mobilewright test`.
// ./pom.js assembles these lines into screen objects and a spec.
//
// Locators are written by ./mobileSelectors' locatorSource, the code form of
// the Locator the replay engine builds from the same string, so an exported
// spec aims at exactly the element a replay in TestExpress did.
//
// Deliberately CommonJS and free of any React or DOM reference, for the same
// reason ./spec.js is: the Node CLI requires it and the app imports it.

const { expr, q, slug } = require('./spec');
const { locatorSource } = require('./mobileSelectors');

/** The file name an exported mobile spec is written under. */
const mobileSpecName = (name) => `${slug(name, 'test')}.mobile.spec.ts`;

// Actions and locator forms that only exist on a device. `text=` is missing on
// purpose: Playwright has a text engine too, so it proves nothing.
const MOBILE_ACTIONS = new Set(['back', 'launchApp', 'tapAt', 'swipe']);
const MOBILE_SELECTOR = /^(~|android=|ios=|\/\/(android|XCUIElement)|label=|testId=|type=)/;

/**
 * Is this recording a native-mobile one?
 *
 * `engine` is stamped on anything recorded after the mobile engine existed and
 * is the authoritative answer. The step sniffing behind it is for recordings
 * that arrive from an `Import` of a hand-edited file, where the field may be
 * missing but the steps are unmistakably native — exporting one of those as
 * Playwright would produce a spec that cannot run.
 */
function isMobileTest(test) {
  if (!test) return false;
  if (test.engine === 'mobile') return true;
  if (test.engine) return false;
  return (test.steps || []).some(
    (st) =>
      MOBILE_ACTIONS.has(st.action) ||
      MOBILE_SELECTOR.test(String(st.selector || '')) ||
      (st.selectors || []).some((s) => MOBILE_SELECTOR.test(String(s))),
  );
}

// Default when a recording carries no app of its own — a hand-edited export
// should still name something rather than launching "undefined".
const DEFAULT_APP = 'com.example.app';

/**
 * The Mobilewright locator expression for a step's element.
 *
 * The first selector in the bundle that Mobilewright can express wins; a legacy
 * XPath cannot be. With none left, the element is matched by its recorded
 * label, which is the same last resort the replay engine takes.
 *
 * @param {object} st the recorded step.
 * @param {string} root the expression of the Mobilewright Screen in scope.
 * @returns {string}
 */
function locatorFor(st, root) {
  const candidates = [].concat(st.selectors || [], st.selector ? [st.selector] : []);
  for (let i = 0; i < candidates.length; i++) {
    const src = locatorSource(candidates[i], root);
    if (src) return src;
  }
  return `${root}.getByText(${q(st.text || st.label || '')}, { exact: true })`;
}

// The engine's swipe direction is where the *content* goes, matching the web
// engine's scroll step; Mobilewright's is where the finger goes.
const FINGER = { down: 'up', up: 'down', left: 'right', right: 'left' };

/**
 * One recorded step as one or more lines of a Mobilewright test body.
 *
 * The body runs inside `test(..., async ({ screen, device }) => …)` or a screen
 * object method; either way `screen` and `device` are in scope, which is what
 * lets the two share this one mapping rather than keeping two that drift apart.
 *
 * @param {object} st        the recorded step
 * @param {string} [locExpr] the expression that yields the element, for callers
 *   with a better source than a raw selector — the screen object emitter passes
 *   `this.userField`.
 * @param {function} [valueFn] how a recorded value becomes an expression.
 *   Defaults to resolving {{refs}} against DATA; a screen object passes the
 *   name of the method parameter, so the value arrives from its caller.
 */
function stepToMobilewright(st, locExpr, valueFn) {
  const loc = locExpr || locatorFor(st, 'screen');
  const val = valueFn || expr;
  const alts = (st.selectors || []).slice(1);
  const note = alts.length && !locExpr ? `  // fallbacks: ${alts.join('  |  ')}\n` : '';

  switch (st.action) {
    // On mobile the address of a screen is the foreground app, so both spellings
    // of "go somewhere" mean the same thing.
    case 'launchApp':
    case 'navigate':
      return `  await device.launchApp(${expr(st.app || st.url)});\n`;

    case 'click':
    case 'tap':
      return `${note}  await ${loc}.tap();\n`;

    // Mobilewright's fill replaces the field's contents rather than appending.
    case 'fill':
      return `${note}  await ${loc}.fill(${val(st.value)});\n`;

    // setChecked reads the toggle first, so a switch already in the recorded
    // state is left alone rather than tapped back off.
    case 'check':
      return `${note}  await ${loc}.setChecked(${st.value ? 'true' : 'false'});\n`;

    case 'back':
      return `  await screen.goBack();\n`;

    case 'scroll':
    case 'swipe':
      return `  await screen.swipe(${q(FINGER[st.direction] || 'up')});\n`;

    case 'wait':
      return `  await new Promise((resolve) => setTimeout(resolve, ${Number(st.ms) || 0}));\n`;

    // Mobilewright locators wait on their own, up to the config's timeout.
    case 'implicitWait':
      return `  // implicit wait of ${Number(st.ms) || 0}ms: set \`timeout\` in mobilewright.config.ts instead.\n`;

    // Nothing to reload in a native app; restarting it proves the same thing a
    // browser reload does — that what was saved survived leaving the screen.
    case 'reload':
      return `  await device.terminateApp(APP);\n  await device.launchApp(APP);\n`;

    case 'tapAt':
      return (
        `  // Recorded as a coordinate: nothing identifiable was under the finger.\n` +
        `  // This will not survive a layout change — re-record it against an element.\n` +
        `  await screen.tap(${Number(st.x) || 0}, ${Number(st.y) || 0});\n`
      );

    case 'assert':
      if (st.assertType === 'exists') return `${note}  await expect(${loc}).toBeVisible();\n`;
      // `value` and `text` are the same thing on a native control — a field's
      // contents are its text. Substring rather than equality, matching what the
      // recorder's own playback checks.
      return `${note}  await expect(${loc}).toContainText(${val(st.expected)});\n`;

    case 'select':
    case 'hover':
    case 'upload':
      return `  // "${st.action}" has no native equivalent — recorded in a browser engine.\n`;

    default:
      return `  // unsupported step: ${st.action}\n`;
  }
}

/** Where the exported config lives, next to the specs it configures. */
const MOBILE_CONFIG_NAME = 'mobilewright.config.ts';

/**
 * The mobilewright.config.ts an exported spec needs.
 *
 * Not optional: `@mobilewright/test` refuses to start a device without a
 * config made by defineConfig(), which injects the device-pool coordinator.
 * `npx mobilewright init` writes an iOS one (`deviceName: /iPhone/`) that never
 * matches an Android device, so the export carries its own instead. Each spec
 * sets its platform and app with test.use; this holds only what runs share.
 *
 * @param {string} [platform] 'iOS' or 'Android', the default for a spec that
 *   sets none.
 * @returns {string}
 */
function mobilewrightConfigSource(platform) {
  return (
    "import { defineConfig } from 'mobilewright';\n\n" +
    '// Written by TestExpress for the mobile specs in this folder. Run them from here:\n' +
    '//   npx mobilewright test\n' +
    'export default defineConfig({\n' +
    `  platform: ${q(platform === 'iOS' ? 'ios' : 'android')},\n` +
    '  timeout: 60_000,\n' +
    // Mobilewright's default is 5s; TestExpress replay waits 8s for an element,
    // and an export that gives up sooner than the recorder did fails steps
    // that passed when they were recorded.
    '  expect: { timeout: 10_000 },\n' +
    '});\n'
  );
}

module.exports = {
  stepToMobilewright,
  locatorFor,
  mobileSpecName,
  mobilewrightConfigSource,
  isMobileTest,
  DEFAULT_APP,
  MOBILE_CONFIG_NAME,
};
