'use strict';

// Tests for the contract between the story generators' JSON schemas and the step
// objects the replay engines read (../storyGen). No API call: the model's half is
// whatever a schema allows, so the cases below feed it shapes the schema
// permits, including the ones a careless model produces.
//
// Run with:  node src/Backend/scripts/story-to-steps.test.js

const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { toSteps } = require('../storyGen/web');
const { MAX_STEPS } = require('../storyGen/common');
const { toMobileSteps, screenInventory } = require('../storyGen/mobile');
const { toApiSteps, specPaths, declared } = require('../storyGen/api');

const INVENTORY = {
  title: 'Sign in',
  path: '/login',
  elements: [
    { ref: 'e1', tag: 'input', selector: '#email', selectors: ['#email', 'input[name="email"]'], text: '', describe: 'Email' },
    { ref: 'e2', tag: 'button', selector: 'button.primary', selectors: ['button.primary'], text: 'Sign in', describe: 'Sign in' },
    { ref: 'e3', tag: 'input', selector: '#remember', selectors: ['#remember'], text: '', describe: 'Remember me' },
  ],
};

const BLANK = { elementRef: '', selector: '', label: '', page: '', value: '', checked: false, assertType: '', expected: '', url: '', ms: 0 };
const step = (over) => Object.assign({}, BLANK, over);

let failures = 0;
function test(name, fn) {
  try {
    fn();
    console.log(`  ok    ${name}`);
  } catch (err) {
    failures += 1;
    console.log(`  FAIL  ${name}\n        ${err.message.split('\n').join('\n        ')}`);
  }
}

test('a referenced element carries the recorder\'s selectors, not the model\'s', () => {
  const { steps, unverified } = toSteps(
    [step({ action: 'fill', elementRef: 'e1', selector: '#made-up', label: 'Email', value: 'a@b.com' })],
    INVENTORY,
    '/login',
  );
  assert.equal(unverified, 0);
  assert.equal(steps[0].selector, '#email');
  assert.deepEqual(steps[0].selectors, ['#email', 'input[name="email"]']);
  assert.equal(steps[0].value, 'a@b.com');
  assert.equal(steps[0].unverified, undefined);
});

test('a selector written without a reference is kept, and marked as a guess', () => {
  const { steps, unverified } = toSteps(
    [step({ action: 'click', selector: '#logout', label: 'Log out', page: '/dashboard' })],
    INVENTORY,
    '/login',
  );
  assert.equal(unverified, 1);
  assert.equal(steps[0].unverified, true);
  assert.equal(steps[0].pagePath, '/dashboard');
});

test('an invented reference with no selector is dropped and reported, not replayed', () => {
  const { steps, dropped } = toSteps([step({ action: 'click', elementRef: 'e99', label: 'Ghost' })], INVENTORY, '/login');
  assert.equal(steps.length, 0);
  assert.match(dropped[0], /Ghost/);
});

test('only navigate steps carry url: a guessed url would force a goto on replay', () => {
  const { steps } = toSteps(
    [
      step({ action: 'click', elementRef: 'e2', label: 'Sign in', page: '/login' }),
      step({ action: 'assert', selector: 'h1', label: 'Heading', page: '/dashboard', assertType: 'text', expected: 'Welcome' }),
      step({ action: 'navigate', url: '/settings' }),
    ],
    INVENTORY,
    '/login',
  );
  assert.equal(steps[0].url, undefined);
  assert.equal(steps[1].url, undefined);
  assert.equal(steps[1].pagePath, '/dashboard');
  assert.equal(steps[2].url, '/settings');
});

test('check stores a boolean value, as a recorded check does', () => {
  const { steps } = toSteps([step({ action: 'check', elementRef: 'e3', checked: true })], INVENTORY, '/login');
  assert.equal(steps[0].value, true);
  assert.equal(steps[0].label, 'Remember me'); // fell back to the inventory's name
});

test('a text assert with nothing expected degrades to exists rather than asserting ""', () => {
  const { steps } = toSteps([step({ action: 'assert', elementRef: 'e2', assertType: 'text', expected: '' })], INVENTORY, '/login');
  assert.equal(steps[0].assertType, 'exists');
  assert.equal(steps[0].expected, '');
});

test('steps default to the start page when the model names none', () => {
  const { steps } = toSteps([step({ action: 'click', elementRef: 'e2' })], INVENTORY, '/login');
  assert.equal(steps[0].pagePath, '/login');
});

test('waits are capped and unknown actions are reported', () => {
  const { steps, dropped } = toSteps([step({ action: 'wait', ms: 999999 }), step({ action: 'drag' })], INVENTORY, '/login');
  assert.equal(steps[0].ms, 30000);
  assert.match(dropped[0], /unknown action "drag"/);
});

test(`no more than ${MAX_STEPS} steps, however many come back`, () => {
  const many = Array.from({ length: MAX_STEPS + 10 }, () => step({ action: 'click', elementRef: 'e2' }));
  assert.equal(toSteps(many, INVENTORY, '/login').steps.length, MAX_STEPS);
});

test('without an inventory every element step is a guess', () => {
  const { steps, unverified } = toSteps([step({ action: 'fill', elementRef: 'e1', selector: '#email', value: 'x' })], null, '/');
  assert.equal(unverified, 1);
  assert.equal(steps[0].unverified, true);
});

// ---- mobile ----------------------------------------------------------------

// A screen captured from a real emulator, the same fixture the mobile tree tests use.
const SCREEN = screenInventory(fs.readFileSync(path.join(__dirname, 'fixtures', 'android-settings.xml'), 'utf8'));
const MBLANK = Object.assign({}, BLANK, { direction: '' });
const mstep = (over) => Object.assign({}, MBLANK, over);

test('a real screen yields named elements, each with the recorder\'s locator bundle', () => {
  assert.ok(SCREEN.elements.length > 0);
  const named = SCREEN.elements.find((e) => e.text);
  assert.ok(named.selector && named.selectors.length >= 1);
  assert.match(named.selectors[named.selectors.length - 1], /^\//); // positional XPath kept last
});

test('mobile steps never carry url, so pagePath groups screens', () => {
  const ref = SCREEN.elements[0].ref;
  const { steps } = toMobileSteps([mstep({ action: 'click', elementRef: ref, page: '/settings' })], SCREEN);
  assert.equal(steps[0].url, undefined);
  assert.equal(steps[0].pagePath, '/settings');
  assert.equal(steps[0].selector, SCREEN.elements[0].selector);
});

test('back and swipe map to the engine\'s own actions; a bad direction falls back to down', () => {
  const { steps } = toMobileSteps([mstep({ action: 'back' }), mstep({ action: 'swipe', direction: 'sideways' })], SCREEN);
  assert.equal(steps[0].action, 'back');
  assert.deepEqual([steps[1].action, steps[1].direction], ['swipe', 'down']);
});

test('select and hover have no native equivalent and are reported', () => {
  const { steps, dropped } = toMobileSteps([mstep({ action: 'select', selector: '~x' })], SCREEN);
  assert.equal(steps.length, 0);
  assert.match(dropped[0], /unknown action "select"/);
});

// ---- API -------------------------------------------------------------------

const JSON_SPEC = JSON.stringify({ openapi: '3.0.0', paths: { '/auth/login': { post: {} }, '/orders/{id}': { get: {} } } });
const YAML_SPEC = ['openapi: 3.0.0', 'paths:', '  /auth/login:', '    post: {}', "  '/orders/{id}':", '    get: {}'].join('\n');
const req = (over) =>
  Object.assign({ method: 'GET', url: '', headers: [], body: '', asserts: [], extract: [], label: '' }, over);

test('spec paths are found in both JSON and YAML', () => {
  assert.deepEqual(specPaths(JSON_SPEC).sort(), ['/auth/login', '/orders/{id}']);
  assert.deepEqual(specPaths(YAML_SPEC).sort(), ['/auth/login', '/orders/{id}']);
});

test('a URL matches its template behind a server base path, with {{vars}} as parameters', () => {
  const t = specPaths(JSON_SPEC);
  assert.equal(declared('/api/v1/orders/{{orderId}}', t), true);
  assert.equal(declared('https://api.example.com/auth/login?x=1', t), true);
  assert.equal(declared('/orders', t), false);
  assert.equal(declared('/orders/1/items', t), false);
});

test('an API step is completed by the step module and flagged when off-spec', () => {
  const t = specPaths(JSON_SPEC);
  const { steps, unverified } = toApiSteps(
    [
      req({
        method: 'post',
        url: '/auth/login',
        headers: [{ name: 'Content-Type', value: 'application/json' }],
        body: '{"email":"a@b.com"}',
        asserts: [{ type: 'status', path: '', op: 'eq', expected: '200' }],
        extract: [{ name: 'token', from: 'json', path: 'token' }],
        label: 'Sign in',
      }),
      req({ url: '/profile', asserts: [{ type: 'status', path: '', op: 'eq', expected: '200' }] }),
    ],
    t,
  );
  assert.equal(steps[0].action, 'api');
  assert.equal(steps[0].method, 'POST');
  assert.equal(steps[0].headersText, 'Content-Type: application/json');
  assert.equal(steps[0].extract[0].name, 'token');
  assert.equal(steps[0].label, 'Sign in');
  assert.equal(steps[0].unverified, undefined);
  assert.equal(steps[1].unverified, true);
  assert.equal(unverified, 1);
});

test('a GET keeps no body, and without a spec every request is a guess', () => {
  const { steps } = toApiSteps([req({ url: '/x', body: '{"a":1}' })], null);
  assert.equal(steps[0].body, '');
  assert.equal(steps[0].unverified, true);
});

if (failures) {
  console.log(`\n${failures} failed`);
  process.exit(1);
}
console.log('\nall passed');
