'use strict';

// What a page offers to act on: its visible controls, each with the selectors
// the recorder would have captured for it.
//
// This is what lets a test written from a user story name real elements rather
// than invented ones. The selectors come from window.__trLocator — the
// recorder's own locatorFor(), installed by ./recorder — so a generated step is
// indistinguishable from one recorded by clicking the same control, and replays
// and self-heals the same way. A second locator strategy here would be the
// drift ./recorder's header warns about.

/** More than this and the prompt is mostly noise; real forms rarely come close. */
const MAX_ELEMENTS = 150;

// Runs in the page. Self-contained for the same reason installRecorder is:
// Playwright serialises it to source, so it cannot see this module.
function collect(max) {
  if (typeof window.__trLocator !== 'function') return null;
  var CONTROLS =
    "input:not([type='hidden']), textarea, select, button, a[href], [role='button'], " +
    "[role='link'], [role='checkbox'], [role='radio'], [role='tab'], [role='menuitem'], " +
    // No `label`: its text already arrives on the field it names (labelOf),
    // and listing it again offers the model a click target that does nothing.
    "[contenteditable='true'], h1, h2, h3, [role='alert']";
  var norm = function (s) {
    return (s || '').trim().replace(/\s+/g, ' ');
  };
  // An element nobody can see is one a test cannot act on; offering it only
  // invites a step that fails with "not visible".
  var visible = function (el) {
    var r = el.getBoundingClientRect();
    if (!r.width || !r.height) return false;
    var cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) !== 0;
  };
  // The text a person reads next to a field, which is what a story names it by
  // ("enter the email"), and which no attribute on the input itself carries.
  var labelOf = function (el) {
    if (el.labels && el.labels.length) return norm(el.labels[0].textContent);
    var by = el.getAttribute('aria-labelledby');
    if (by) {
      var ref = document.getElementById(by.split(' ')[0]);
      if (ref) return norm(ref.textContent);
    }
    return '';
  };
  var out = [];
  var nodes = document.querySelectorAll(CONTROLS);
  for (var i = 0; i < nodes.length && out.length < max; i++) {
    var el = nodes[i];
    if (!visible(el)) continue;
    var loc = window.__trLocator(el);
    if (!loc || !loc.selector) continue;
    var tag = el.tagName.toLowerCase();
    var item = {
      ref: 'e' + (out.length + 1),
      tag: tag,
      type: el.getAttribute('type') || '',
      role: el.getAttribute('role') || '',
      label: labelOf(el),
      text: loc.text || '',
      placeholder: el.getAttribute('placeholder') || '',
      name: el.getAttribute('name') || '',
      selector: loc.selector,
      selectors: loc.selectors,
      pw: loc.pw || null,
      describe: loc.label || '',
    };
    if (tag === 'select') {
      item.options = Array.prototype.slice
        .call(el.options, 0, 20)
        .map(function (o) {
          return { value: o.value, text: norm(o.text) };
        });
    }
    out.push(item);
  }
  return { title: document.title, path: location.pathname + location.search, elements: out };
}

/**
 * Lists the actionable elements of the page currently loaded.
 *
 * The page must have ./recorder installed (addInitScript) before it loaded, or
 * there is no __trLocator to ask and this returns null rather than guessing.
 *
 * @param {import('playwright').Page} page
 * @returns {Promise<{title: string, path: string, elements: object[]}|null>}
 */
async function inventoryPage(page) {
  return page.evaluate(collect, MAX_ELEMENTS);
}

module.exports = { inventoryPage, MAX_ELEMENTS };
