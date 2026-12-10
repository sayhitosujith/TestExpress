// The Jira test flow: read an issue to write a test from, and comment the
// result back. The connected site's token stays on the server.
import axios from "axios";
import { apiMessage } from "./apiError";

const API_BASE = process.env.REACT_APP_API_URL || "";
const BASE = `${API_BASE}/api/jira`;

/**
 * One issue, shaped as a user story.
 *
 * @param {string} key "PROJ-123" or a browse URL.
 * @returns {Promise<{key: string, url: string, summary: string, type: string|null,
 *   status: string|null, story: string}>}
 */
export async function getJiraIssue(key) {
  try {
    const { data } = await axios.get(`${BASE}/issue/${encodeURIComponent(String(key).trim())}`);
    return data;
  } catch (err) {
    throw new Error(apiMessage(err, "Could not read the Jira issue"));
  }
}

/**
 * Adds a comment to an issue.
 *
 * @param {string} key the issue.
 * @param {string} text plain text; addresses in it become links.
 * @returns {Promise<{id: string, url: string}>}
 */
export async function commentOnJira(key, text) {
  try {
    const { data } = await axios.post(`${BASE}/issue/${encodeURIComponent(key)}/comment`, { text });
    return data;
  } catch (err) {
    throw new Error(apiMessage(err, "Could not comment on the Jira issue"));
  }
}
