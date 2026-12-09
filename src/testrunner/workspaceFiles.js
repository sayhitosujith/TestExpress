// The recorded tests as the files a Playwright project would hold.
//
// Project → Explorer shows this list and Project → Git pushes it, so both read
// one layout from one place: a spec that the Explorer shows under one path and
// Git commits under another would be two different answers to "where is it".
//
// The layout is the conventional one: page objects in one shared tests/pages
// folder, built from ONE registry across every test, so two recordings that
// both visit /signup contribute to a single SignupPage rather than each
// emitting its own; specs filed under tests/<project>/<suite>/. That is the
// same shape scripts/review-tests.js writes to disk.
//
// A native recording has no page objects in that sense, so it goes in
// tests/mobile as its single-file Mobilewright bundle, beside the
// mobilewright.config.ts that `npx mobilewright test` cannot start without.
//
// CommonJS and free of React and the DOM, like ./pom and ./spec, so the Node
// side can require it too. No object spread, for the reason ./pom.js gives.

const { pwPageImport, playwrightPageClass, toMobilewrightPom, toPlaywrightPom, newRegistry } = require('./pom');
const { MOBILE_CONFIG_NAME, isMobileTest, mobilewrightConfigSource } = require('./mobileSpec');
const { slug } = require('./spec');

const ROOT = 'tests';

/**
 * Every test's suite folder, "<project>/<suite>", keyed by suite id.
 *
 * @param {object[]} projects the Project › Suite tree.
 * @returns {Map<string, string>}
 */
function suiteDirs(projects) {
  const dirs = new Map();
  (projects || []).forEach((p) =>
    (p.suites || []).forEach((s) => dirs.set(s.id, `${slug(p.name, 'project')}/${slug(s.name, 'suite')}`)),
  );
  return dirs;
}

/**
 * The import path from a spec's folder to tests/pages. A fixed "./pages" would
 * resolve to nothing from a spec two folders down.
 *
 * @param {string} specDir the spec's folder, relative to tests/.
 * @returns {string}
 */
function pagesDirFrom(specDir) {
  const depth = specDir ? specDir.split('/').length : 0;
  return depth ? `${'../'.repeat(depth)}pages` : './pages';
}

/**
 * The recorded tests as project files.
 *
 * Two tests may share a name in the same suite (the app allows it), so a
 * second one gets "-2" rather than silently replacing the first.
 *
 * @param {object} input
 * @param {object[]} input.tests the recorded tests.
 * @param {object[]} input.projects the Project › Suite tree.
 * @param {string} input.startUrl where a web test starts when it names nowhere.
 * @param {(test: object) => object} input.dataSetFor the data set a test's {{refs}} resolve against.
 * @returns {{path: string, source: string, kind: 'page'|'spec'|'mobile', testId: string|null}[]}
 *   sorted by path.
 */
function buildWorkspaceFiles(input) {
  const tests = (input && input.tests) || [];
  const dirs = suiteDirs(input && input.projects);
  const registry = newRegistry();
  const used = new Map();
  const files = [];

  const uniquePath = (dir, file) => {
    const key = `${dir}/${file}`;
    const seen = used.get(key) || 0;
    used.set(key, seen + 1);
    if (!seen) return key;
    return key.replace(/(\.(?:mobile\.)?spec\.[jt]s)$/, `-${seen + 1}$1`);
  };

  tests.forEach((t) => {
    if (isMobileTest(t)) {
      const pom = toMobilewrightPom(t, t.startUrl, input.dataSetFor(t));
      files.push({ path: uniquePath(`${ROOT}/mobile`, pom.spec.fileName), source: pom.bundle, kind: 'mobile', testId: t.id });
      return;
    }
    const specDir = dirs.get(t.suiteId) || 'unfiled';
    const pom = toPlaywrightPom(t, input.startUrl, input.dataSetFor(t), {
      registry,
      pagesDir: pagesDirFrom(specDir),
    });
    files.push({ path: uniquePath(`${ROOT}/${specDir}`, pom.spec.fileName), source: pom.spec.source, kind: 'spec', testId: t.id });
  });

  const firstMobile = tests.find(isMobileTest);
  if (firstMobile) {
    files.push({
      path: `${ROOT}/mobile/${MOBILE_CONFIG_NAME}`,
      source: mobilewrightConfigSource(firstMobile.platform),
      kind: 'mobile',
      testId: null,
    });
  }

  // After every spec, because each one may have added methods to a page another
  // spec already created.
  registry.pages.forEach((p) =>
    files.push({
      path: `${ROOT}/pages/${p.fileName}`,
      source: pwPageImport(p) + '\n' + playwrightPageClass(p, null),
      kind: 'page',
      testId: null,
    }),
  );

  return files.sort((a, b) => a.path.localeCompare(b.path));
}

/**
 * The flat file list as a folder tree, folders first, for the Explorer.
 *
 * @param {{path: string}[]} files
 * @returns {{name: string, path: string, children?: object[], file?: object}[]}
 */
function toTree(files) {
  const root = { children: [] };
  (files || []).forEach((f) => {
    const parts = f.path.split('/');
    let node = root;
    parts.forEach((name, i) => {
      const path = parts.slice(0, i + 1).join('/');
      if (i === parts.length - 1) {
        node.children.push({ name, path, file: f });
        return;
      }
      let next = node.children.find((c) => c.children && c.name === name);
      if (!next) {
        next = { name, path, children: [] };
        node.children.push(next);
      }
      node = next;
    });
  });
  const order = (nodes) => {
    nodes.sort((a, b) => (!!b.children - !!a.children) || a.name.localeCompare(b.name));
    nodes.forEach((n) => n.children && order(n.children));
    return nodes;
  };
  return order(root.children);
}

module.exports = { buildWorkspaceFiles, toTree, pagesDirFrom };
