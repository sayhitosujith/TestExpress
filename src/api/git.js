// Project → Git: the repository a Super Admin connected in Settings →
// Connectors → GitHub. The token stays on the server; these calls only ever see
// what it answers.
import axios from "axios";
import { apiMessage } from "./apiError";

const API_BASE = process.env.REACT_APP_API_URL || "";
const BASE = `${API_BASE}/api/git`;

/** Runs a request and turns any failure into an Error carrying the server's sentence. */
async function call(request, fallback) {
  try {
    const { data } = await request();
    return data;
  } catch (err) {
    throw new Error(apiMessage(err, fallback));
  }
}

/**
 * The connected repository, or `{ connected: false, reason }`.
 *
 * @returns {Promise<{connected: boolean, reason?: string, repo?: string, defaultBranch?: string, url?: string}>}
 */
export const getGitStatus = () => call(() => axios.get(`${BASE}/status`), "Could not reach the repository");

/**
 * The repository's branches, default first.
 *
 * @returns {Promise<{name: string, sha: string, protected: boolean, isDefault: boolean}[]>}
 */
export const getBranches = async () =>
  (await call(() => axios.get(`${BASE}/branches`), "Could not load branches")).branches;

/**
 * The latest commits on a branch.
 *
 * @param {string} branch
 * @returns {Promise<{sha: string, message: string, author: string, date: string, url: string}[]>}
 */
export const getCommits = async (branch) =>
  (await call(() => axios.get(`${BASE}/commits`, { params: { branch } }), "Could not load commits")).commits;

/**
 * Commits files to a branch (never the default one), creating it if needed.
 *
 * @param {{branch: string, message: string, files: {path: string, source: string}[]}} input
 * @returns {Promise<{changed: boolean, created: boolean, branch: string, sha?: string, commitUrl?: string, compareUrl: string}>}
 */
export const pushFiles = (input) => call(() => axios.post(`${BASE}/push`, input), "Could not push the files");

/**
 * Opens a pull request from `branch` into the default branch, or returns the
 * one already open for it.
 *
 * @param {{branch: string, title: string, body?: string}} input
 * @returns {Promise<{number: number, url: string, created: boolean}>}
 */
export const openPullRequest = (input) =>
  call(() => axios.post(`${BASE}/pull-request`, input), "Could not open the pull request");
