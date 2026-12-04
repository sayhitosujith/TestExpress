// Playwright locators for recorded steps: getByRole('button', { name: 'Login' })
// rather than #btn-login.
//
// A step keeps its CSS selectors as well, because the in-app (iframe) player
// resolves elements with querySelector and cannot run a Playwright locator.
// The Playwright locator is what the real-browser player tries first and what
// an exported spec is written with: it reads as the user sees the page, and it
// survives the markup churn that breaks CSS.
//
// Shared by three callers that cannot share a runtime, like ./testdata: the
// iframe recorder (imported), the real-browser recorder (pickInPage injected as
// an init script) and the backend player and exporters (required from Node).
// CommonJS without object spread for the same reason as ./spec.

/**
 * The Playwright locator for an element, in Playwright's recommended order:
 * getByRole with a name, getByLabel, getByPlaceholder, getByText,
 * getByAltText, getByTitle, then getByTestId. A candidate is used only when it
 * matches exactly this element, so the expression never acts on a neighbour.
 *
 * Runs inside the page under test, so it must stay self-contained (ES5, no
 * module scope): the real-browser recorder injects its source as-is.
 *
 * The role and accessible-name rules are the common subset of the HTML-ARIA
 * mapping Playwright applies. Where a page is unusual enough for the two to
 * disagree, the step's CSS selectors still find the element, and the locator
 * can be corrected in the step editor.
 *
 * @param {Element} el
 * @returns {string|null} e.g. "getByRole('button', { name: 'Login' })".
 */
function pickInPage(el) {
  if (!el || el.nodeType !== 1) return null;
  var doc = el.ownerDocument;
  var MAX = 80;
  var norm = function (s) {
    return String(s || '').replace(/\s+/g, ' ').trim();
  };
  var lit = function (s) {
    return "'" + String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
  };
  var all = function (sel) {
    return Array.prototype.slice.call(doc.querySelectorAll(sel));
  };
  var visible = function (n) {
    var r = n.getBoundingClientRect();
    if (!r.width && !r.height) return false;
    var cs = n.ownerDocument.defaultView.getComputedStyle(n);
    return cs.visibility !== 'hidden' && cs.display !== 'none';
  };
  var textOf = function (n) {
    return norm(n.innerText !== undefined ? n.innerText : n.textContent);
  };

  // Playwright matches a name or text as a case-insensitive substring unless
  // asked to be exact; uniqueness is judged the same way, then exact is tried.
  var matcher = function (wanted, exact) {
    var w = norm(wanted).toLowerCase();
    return function (got) {
      var g = norm(got).toLowerCase();
      return exact ? g === w : g.indexOf(w) !== -1;
    };
  };

  var roleOf = function (n) {
    var explicit = (n.getAttribute('role') || '').split(' ')[0];
    if (explicit) return explicit;
    var tag = n.tagName.toLowerCase();
    var type = (n.getAttribute('type') || 'text').toLowerCase();
    if (tag === 'button') return 'button';
    if (tag === 'a' && n.hasAttribute('href')) return 'link';
    if (tag === 'textarea') return 'textbox';
    if (tag === 'select') return n.multiple || n.size > 1 ? 'listbox' : 'combobox';
    if (/^h[1-6]$/.test(tag)) return 'heading';
    if (tag === 'img' && n.getAttribute('alt')) return 'img';
    if (tag === 'input') {
      if (/^(button|submit|reset|image)$/.test(type)) return 'button';
      if (type === 'checkbox') return 'checkbox';
      if (type === 'radio') return 'radio';
      if (type === 'range') return 'slider';
      if (type === 'number') return 'spinbutton';
      if (type === 'search') return n.getAttribute('list') ? 'combobox' : 'searchbox';
      // A password field has no role in ARIA, so getByRole never finds it.
      if (/^(text|email|tel|url)$/.test(type)) return n.getAttribute('list') ? 'combobox' : 'textbox';
    }
    return '';
  };

  var labelText = function (n) {
    var by = n.getAttribute('aria-labelledby');
    if (by) {
      var parts = by.split(/\s+/).map(function (id) {
        var ref = doc.getElementById(id);
        return ref ? textOf(ref) : '';
      });
      var joined = norm(parts.join(' '));
      if (joined) return joined;
    }
    var aria = norm(n.getAttribute('aria-label'));
    if (aria) return aria;
    if (n.labels && n.labels.length) return textOf(n.labels[0]);
    return '';
  };

  var FROM_CONTENT = /^(button|link|heading|tab|menuitem|option|checkbox|radio|cell|row|switch|treeitem|listitem)$/;
  var nameOf = function (n, role) {
    var label = labelText(n);
    if (label) return label;
    var tag = n.tagName.toLowerCase();
    if (tag === 'input' && /^(button|submit|reset)$/i.test(n.getAttribute('type') || '')) {
      return norm(n.value) || (n.type === 'submit' ? 'Submit' : n.type === 'reset' ? 'Reset' : '');
    }
    if (tag === 'img') return norm(n.getAttribute('alt'));
    if (FROM_CONTENT.test(role)) {
      var t = textOf(n);
      if (t) return t;
    }
    return norm(n.getAttribute('title')) || norm(n.getAttribute('placeholder'));
  };

  // Which elements carry a role, for counting rivals. Explicit roles first,
  // then the tags the implicit mapping above gives one.
  var ROLE_SCOPE =
    '[role], button, a[href], textarea, select, h1, h2, h3, h4, h5, h6, img[alt], input';
  var only = function (list) {
    return list.length === 1 && list[0] === el;
  };

  var role = roleOf(el);
  if (role) {
    var name = nameOf(el, role);
    if (name && name.length <= MAX) {
      var rivals = all(ROLE_SCOPE).filter(function (n) {
        return visible(n) && roleOf(n) === role;
      });
      var loose = matcher(name, false);
      var exact = matcher(name, true);
      if (only(rivals.filter(function (n) { return loose(nameOf(n, role)); })))
        return 'getByRole(' + lit(role) + ', { name: ' + lit(name) + ' })';
      if (only(rivals.filter(function (n) { return exact(nameOf(n, role)); })))
        return 'getByRole(' + lit(role) + ', { name: ' + lit(name) + ', exact: true })';
    }
  }

  // getByX(text) when exactly this element matches, loosely or else exactly.
  var byValue = function (method, value, pool, valueOf) {
    if (!value || value.length > MAX) return null;
    var loose = matcher(value, false);
    var exact = matcher(value, true);
    if (only(pool.filter(function (n) { return loose(valueOf(n)); }))) return method + '(' + lit(value) + ')';
    if (only(pool.filter(function (n) { return exact(valueOf(n)); }))) return method + '(' + lit(value) + ', { exact: true })';
    return null;
  };

  var controls = all('input, textarea, select, [contenteditable="true"], [role="textbox"], [role="combobox"]');
  var found =
    byValue('getByLabel', labelText(el), controls, labelText) ||
    byValue('getByPlaceholder', norm(el.getAttribute('placeholder')), all('[placeholder]'), function (n) {
      return n.getAttribute('placeholder');
    });
  if (found) return found;

  // getByText resolves to the innermost element holding the text, so only
  // elements with no child that holds it as well are counted.
  var own = textOf(el);
  if (own && own.length <= 60 && !/^(input|textarea|select)$/i.test(el.tagName)) {
    var holds = matcher(own, false);
    var needle = own.toLowerCase();
    var leaves = all('body *').filter(function (n) {
      // textContent first: innerText forces layout, and most of the page fails this cheap test.
      if (norm(n.textContent).toLowerCase().indexOf(needle) === -1) return false;
      if (!visible(n) || !holds(textOf(n))) return false;
      for (var c = n.firstElementChild; c; c = c.nextElementSibling) if (holds(textOf(c))) return false;
      return true;
    });
    found = byValue('getByText', own, leaves, textOf);
    if (found) return found;
  }

  return (
    byValue('getByAltText', norm(el.getAttribute('alt')), all('[alt]'), function (n) {
      return n.getAttribute('alt');
    }) ||
    byValue('getByTitle', norm(el.getAttribute('title')), all('[title]'), function (n) {
      return n.getAttribute('title');
    }) ||
    (function () {
      var id = el.getAttribute('data-testid');
      if (!id) return null;
      var same = all('[data-testid]').filter(function (n) {
        return n.getAttribute('data-testid') === id;
      });
      return only(same) ? 'getByTestId(' + lit(id) + ')' : null;
    })()
  );
}

const METHODS = ['getByRole', 'getByLabel', 'getByPlaceholder', 'getByText', 'getByAltText', 'getByTitle', 'getByTestId'];

/**
 * Reads a locator expression back into its parts, without evaluating it: an
 * edited locator is user input and must never be run as code.
 *
 * Accepts what pickInPage writes and what a person types: an optional
 * "page." prefix, either quote style, and a { name, exact } options object.
 *
 * @param {string} text e.g. "page.getByRole('button', { name: 'Login' })".
 * @returns {{method: string, value: string, options: {name?: string, exact?: boolean}}|null}
 *   null when it is not a single supported getBy call.
 */
function parsePw(text) {
  const src = String(text || '').trim().replace(/^page\./, '');
  const head = /^(getBy[A-Za-z]+)\(/.exec(src);
  if (!head || METHODS.indexOf(head[1]) === -1 || !src.endsWith(')')) return null;
  let i = head[0].length;
  const body = src.slice(0, -1);
  const space = () => {
    while (i < body.length && /\s/.test(body[i])) i++;
  };
  const string = () => {
    space();
    const quote = body[i];
    if (quote !== "'" && quote !== '"' && quote !== '`') return null;
    let out = '';
    for (i++; i < body.length; i++) {
      if (body[i] === '\\' && i + 1 < body.length) out += body[++i];
      else if (body[i] === quote) {
        i++;
        return out;
      } else out += body[i];
    }
    return null;
  };

  const value = string();
  if (value === null || !value) return null;
  const options = {};
  space();
  if (body[i] === ',') {
    i++;
    space();
    if (body[i] !== '{') return null;
    i++;
    for (;;) {
      space();
      if (body[i] === '}') {
        i++;
        break;
      }
      const key = /^[A-Za-z]+/.exec(body.slice(i));
      if (!key) return null;
      i += key[0].length;
      space();
      if (body[i] !== ':') return null;
      i++;
      space();
      if (key[0] === 'name') {
        const name = string();
        if (name === null) return null;
        options.name = name;
      } else if (key[0] === 'exact') {
        const flag = /^(true|false)/.exec(body.slice(i));
        if (!flag) return null;
        options.exact = flag[1] === 'true';
        i += flag[1].length;
      } else return null;
      space();
      if (body[i] === ',') i++;
    }
  }
  space();
  if (i !== body.length) return null;
  if (options.name !== undefined && head[1] !== 'getByRole') return null;
  return { method: head[1], value, options };
}

const lit = (s) => `'${String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

/**
 * The canonical source text of a parsed locator, without "page.", so stored
 * steps and exported specs spell the same locator the same way.
 *
 * @param {{method: string, value: string, options: object}} p from parsePw.
 * @returns {string}
 */
function formatPw(p) {
  const opts = [];
  if (p.options.name !== undefined) opts.push(`name: ${lit(p.options.name)}`);
  if (p.options.exact) opts.push('exact: true');
  return `${p.method}(${lit(p.value)}${opts.length ? `, { ${opts.join(', ')} }` : ''})`;
}

/**
 * A step's Playwright locator as source text, or null when it has none or it
 * does not parse (an edit left half-typed is ignored, not emitted).
 *
 * @param {object} step
 * @returns {string|null}
 */
function pwOf(step) {
  const p = step && step.pw ? parsePw(step.pw) : null;
  return p ? formatPw(p) : null;
}

/**
 * A live Playwright Locator for an expression, built through the API rather
 * than eval, on a Page or a Frame.
 *
 * @param {object} page a Playwright Page or Frame.
 * @param {string} text the expression.
 * @returns {object|null} the Locator, or null when it does not parse.
 */
function pwLocator(page, text) {
  const p = parsePw(text);
  if (!p) return null;
  const exact = p.options.exact ? { exact: true } : {};
  if (p.method === 'getByRole') {
    return page.getByRole(p.value, p.options.name !== undefined ? Object.assign({ name: p.options.name }, exact) : {});
  }
  if (p.method === 'getByTestId') return page.getByTestId(p.value);
  return page[p.method](p.value, exact);
}

module.exports = { pickInPage, parsePw, formatPw, pwOf, pwLocator };
