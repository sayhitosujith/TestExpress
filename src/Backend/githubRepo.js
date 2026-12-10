// The repository behind Project → Git: the one a Super Admin connected in
// Settings → Connectors → GitHub (a token and "owner/name").
//
// A narrow client for the four things the page does (describe the repo, list
// branches, list commits, push the generated test files) rather than a general
// GitHub wrapper, so nothing here can do more than the page needs.
//
// Pushing goes through the Git Data API (one tree, one commit, one ref update)
// rather than one Contents API call per file: a push of forty specs is then one
// commit, not forty, and it either lands whole or not at all.
//
// Never the default branch. The token is the organisation's and every signed-in
// account can push, so the work lands on a branch and reaches main only through
// a pull request somebody reviews.
const connectors = require('./connectorsDb');

const API = 'https://api.github.com';
const TIMEOUT_MS = 15_000;
const MAX_FILES = 1000;
const MAX_BYTES = 10 * 1024 * 1024;

const httpError = (status, message) => Object.assign(new Error(message), { status });

/**
 * The stored token and repository, or a 409 explaining what to set up.
 *
 * @returns {Promise<{token: string, repo: string}>}
 */
async function credentials() {
  const c = await connectors.plainCredentials('github');
  if (!c || !c.token) throw httpError(409, 'GitHub is not connected. A Super Admin can connect it in Settings → Connectors.');
  if (!c.repo) throw httpError(409, 'The GitHub connector has no repository. Add "owner/name" to it in Settings → Connectors.');
  return { token: c.token, repo: c.repo };
}

/**
 * One GitHub API call. A 404 is returned as null instead of thrown, because
 * "that branch does not exist yet" is an answer the push needs, not a failure.
 */
async function gh(token, method, path, body) {
  let res;
  try {
    res = await fetch(`${API}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'TestExpress',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    if (err.name === 'TimeoutError') throw httpError(504, 'GitHub did not answer within 15 seconds.');
    throw httpError(502, `Could not reach GitHub (${err.cause?.code || err.message}).`);
  }
  if (res.status === 404) return null;
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (res.status === 401) throw httpError(502, 'GitHub refused the stored token. A Super Admin can replace it in Settings → Connectors.');
  if (res.status === 403) throw httpError(502, `GitHub refused the request: ${(data && data.message) || 'the token lacks access'}.`);
  if (!res.ok) throw httpError(502, `GitHub answered with an error (HTTP ${res.status}): ${(data && data.message) || ''}`.trim());
  return data;
}

const enc = (s) => s.split('/').map(encodeURIComponent).join('/');

async function repoInfo(token, repo) {
  const info = await gh(token, 'GET', `/repos/${repo}`);
  if (!info) throw httpError(404, `GitHub has no repository ${repo}, or the token cannot see it.`);
  return info;
}

/**
 * The connected repository, or why there is none.
 *
 * @returns {Promise<{connected: boolean, reason?: string, repo?: string,
 *   defaultBranch?: string, url?: string, private?: boolean}>}
 */
async function status() {
  let c;
  try {
    c = await credentials();
  } catch (err) {
    if (err.status === 409) return { connected: false, reason: err.message };
    throw err;
  }
  const info = await repoInfo(c.token, c.repo);
  return { connected: true, repo: info.full_name, defaultBranch: info.default_branch, url: info.html_url, private: !!info.private };
}

/**
 * The repository's branches (first 100), default branch first.
 *
 * @returns {Promise<{name: string, sha: string, protected: boolean, isDefault: boolean}[]>}
 */
async function branches() {
  const { token, repo } = await credentials();
  const [info, list] = await Promise.all([repoInfo(token, repo), gh(token, 'GET', `/repos/${repo}/branches?per_page=100`)]);
  return (list || [])
    .map((b) => ({ name: b.name, sha: b.commit.sha, protected: !!b.protected, isDefault: b.name === info.default_branch }))
    .sort((a, b) => b.isDefault - a.isDefault || a.name.localeCompare(b.name));
}

/**
 * The latest 20 commits on a branch.
 *
 * @param {string} branch
 * @returns {Promise<{sha: string, message: string, author: string, date: string, url: string}[]>}
 */
async function commits(branch) {
  const { token, repo } = await credentials();
  const list = await gh(token, 'GET', `/repos/${repo}/commits?sha=${encodeURIComponent(branch)}&per_page=20`);
  if (!list) throw httpError(404, `There is no branch "${branch}".`);
  return list.map((c) => ({
    sha: c.sha,
    message: String(c.commit.message || '').split('\n')[0],
    author: (c.commit.author && c.commit.author.name) || (c.author && c.author.login) || '',
    date: c.commit.author && c.commit.author.date,
    url: c.html_url,
  }));
}

/**
 * Why `name` is not a branch this can push to, or null. A simplified
 * git-check-ref-format: enough to refuse what would fail or surprise.
 */
function branchProblem(name) {
  if (!name) return 'Name the branch to push to.';
  if (!/^[A-Za-z0-9._/-]+$/.test(name)) return 'Branch names may use letters, digits, ".", "_", "-" and "/".';
  if (name.includes('..') || name.includes('//') || /^[/.-]|[/.]$/.test(name) || name.endsWith('.lock')) {
    return 'That is not a valid branch name.';
  }
  return null;
}

/**
 * Why a file list is not something this pushes, or null. Only under tests/,
 * because that is all the Explorer generates; a path with ".." could otherwise
 * overwrite anything in the repository.
 */
function filesProblem(files) {
  if (!Array.isArray(files) || !files.length) return 'There are no files to push.';
  if (files.length > MAX_FILES) return `At most ${MAX_FILES} files can be pushed at once.`;
  let bytes = 0;
  for (const f of files) {
    const path = String((f && f.path) || '');
    if (!path.startsWith('tests/') || path.split('/').some((p) => !p || p === '.' || p === '..')) {
      return `Refusing to push "${path}": only files under tests/ can be pushed.`;
    }
    if (typeof f.source !== 'string') return `"${path}" has no content.`;
    bytes += Buffer.byteLength(f.source);
  }
  if (bytes > MAX_BYTES) return 'The files are larger than 10 MB together.';
  return null;
}

/**
 * Commits the files to `branch` as one commit, creating the branch from the
 * default branch when it does not exist. Files not in the list are left as
 * they are, so pushing never deletes anything.
 *
 * @param {{branch: string, message: string, files: {path: string, source: string}[]}} input
 * @returns {Promise<{changed: boolean, created: boolean, branch: string,
 *   sha?: string, commitUrl?: string, compareUrl: string}>}
 */
async function push(input) {
  const branch = String((input && input.branch) || '').trim();
  const message = String((input && input.message) || '').trim() || 'Update generated tests';
  const bad = branchProblem(branch) || filesProblem(input && input.files);
  if (bad) throw httpError(400, bad);

  const { token, repo } = await credentials();
  const info = await repoInfo(token, repo);
  if (branch === info.default_branch) {
    throw httpError(400, `Push to a new branch, not ${branch}: the change reaches ${branch} through a pull request.`);
  }
  const compareUrl = `${info.html_url}/compare/${enc(info.default_branch)}...${enc(branch)}?expand=1`;

  const existing = await gh(token, 'GET', `/repos/${repo}/git/ref/heads/${enc(branch)}`);
  const base = existing || (await gh(token, 'GET', `/repos/${repo}/git/ref/heads/${enc(info.default_branch)}`));
  if (!base) throw httpError(409, `${repo} has no commits on ${info.default_branch} to branch from.`);
  const parentSha = base.object.sha;
  const parent = await gh(token, 'GET', `/repos/${repo}/git/commits/${parentSha}`);

  const tree = await gh(token, 'POST', `/repos/${repo}/git/trees`, {
    base_tree: parent.tree.sha,
    tree: input.files.map((f) => ({ path: f.path, mode: '100644', type: 'blob', content: f.source })),
  });
  // Identical to what is there: no empty commit, and no new branch that
  // differs from its base by nothing.
  if (tree.sha === parent.tree.sha) {
    return { changed: false, created: false, branch, compareUrl };
  }

  const commit = await gh(token, 'POST', `/repos/${repo}/git/commits`, { message, tree: tree.sha, parents: [parentSha] });
  if (existing) {
    // force:false, so a push someone else made in the meantime is refused
    // rather than silently discarded.
    await gh(token, 'PATCH', `/repos/${repo}/git/refs/heads/${enc(branch)}`, { sha: commit.sha, force: false });
  } else {
    await gh(token, 'POST', `/repos/${repo}/git/refs`, { ref: `refs/heads/${branch}`, sha: commit.sha });
  }
  return { changed: true, created: !existing, branch, sha: commit.sha, commitUrl: commit.html_url, compareUrl };
}

/**
 * Opens a pull request from `branch` into the default branch, or returns the
 * one already open for it. Pushing again to a branch with an open request
 * updates that request, so a second "Open PR" is an answer, not an error.
 *
 * @param {{branch: string, title: string, body?: string}} input
 * @returns {Promise<{number: number, url: string, created: boolean}>}
 */
async function openPullRequest(input) {
  const branch = String((input && input.branch) || '').trim();
  const title = String((input && input.title) || '').trim();
  const bad = branchProblem(branch) || (!title && 'A pull request needs a title.');
  if (bad) throw httpError(400, bad);

  const { token, repo } = await credentials();
  const info = await repoInfo(token, repo);
  if (branch === info.default_branch) throw httpError(400, `${branch} is the default branch; there is nothing to merge it into.`);

  const owner = repo.split('/')[0];
  const open = await gh(token, 'GET', `/repos/${repo}/pulls?state=open&head=${encodeURIComponent(`${owner}:${branch}`)}`);
  if (open && open.length) return { number: open[0].number, url: open[0].html_url, created: false };

  const pr = await gh(token, 'POST', `/repos/${repo}/pulls`, {
    title: title.slice(0, 250),
    head: branch,
    base: info.default_branch,
    body: String((input && input.body) || ''),
  });
  if (!pr) throw httpError(404, `GitHub has no branch ${branch} in ${repo}. Push it first.`);
  return { number: pr.number, url: pr.html_url, created: true };
}

module.exports = { status, branches, commits, push, openPullRequest, branchProblem, filesProblem };
