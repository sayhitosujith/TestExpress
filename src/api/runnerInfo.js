// What the Settings dialog shows about the runner's backend: the model that
// writes tests, the engines that run them, and the live browser sessions.
import axios from "axios";
import { apiMessage } from "./apiError";

const API_BASE = process.env.REACT_APP_API_URL || "";
const RUNNER = `${API_BASE}/api/testrunner`;

/**
 * The model that generates tests from user stories, and whether the server
 * has a key for it.
 *
 * @returns {Promise<{provider: string, model: string, effort: string,
 *   configured: boolean, usedFor: string[]}>}
 */
export async function getLlmInfo() {
  try {
    const { data } = await axios.get(`${RUNNER}/llm`);
    return data;
  } catch (err) {
    throw new Error(apiMessage(err, "Could not read the AI configuration"));
  }
}

/**
 * The automation engines the backend drives tests with, and their installed
 * versions (null when an engine is not installed). For a Super Admin, each
 * engine with a newer release also carries `update`: what to do about it.
 *
 * @returns {Promise<{id: string, name: string, version: string|null, purpose: string,
 *   server?: {name: string, version: string|null},
 *   update?: {latest: string, kind: string, advice: string, commands: string[], deploy: string, notes: string}}[]>}
 */
export async function getEngines() {
  try {
    const { data } = await axios.get(`${RUNNER}/engines`);
    return data.engines;
  } catch (err) {
    throw new Error(apiMessage(err, "Could not read the automation engines"));
  }
}

/**
 * Installs an engine's newest release on the backend (Super Admin only).
 *
 * @param {string} id engine id, e.g. "playwright".
 * @param {string} version the version the Super Admin approved; refused if npm has moved on.
 * @returns {Promise<object>} the update's status, as getEngineUpdate returns it.
 */
export async function startEngineUpdate(id, version) {
  try {
    const { data } = await axios.post(`${RUNNER}/engines/${encodeURIComponent(id)}/update`, { version });
    return data;
  } catch (err) {
    throw new Error(apiMessage(err, "Could not start the update"));
  }
}

/**
 * The current or last engine update (Super Admin only).
 *
 * @returns {Promise<{state: "idle"|"running"|"done"|"failed", engine?: string, name?: string,
 *   version?: string, error?: string, restartRequired?: boolean, log: string[]}>}
 */
export async function getEngineUpdate() {
  try {
    const { data } = await axios.get(`${RUNNER}/engines/update`);
    return data;
  } catch (err) {
    throw new Error(apiMessage(err, "Could not read the update's progress"));
  }
}

/**
 * The signed-in user's live browser sessions (every session, for a Super Admin).
 *
 * @returns {Promise<{sessions: object[], idleTimeoutMs: number}>}
 */
export async function listBrowserSessions() {
  try {
    const { data } = await axios.get(`${RUNNER}/sessions`);
    return data;
  } catch (err) {
    throw new Error(apiMessage(err, "Could not list browser sessions"));
  }
}

/**
 * Closes one browser session on the backend.
 *
 * @param {string} id the session id.
 */
export async function closeBrowserSession(id) {
  try {
    await axios.delete(`${RUNNER}/session/${encodeURIComponent(id)}`);
  } catch (err) {
    throw new Error(apiMessage(err, "Could not close that session"));
  }
}
