// What the Settings dialog shows about the runner's backend: the model that
// writes tests, and the live browser sessions.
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
