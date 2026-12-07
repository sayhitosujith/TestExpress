import axios from "axios";
import { apiMessage } from "./apiError";

const API_BASE = process.env.REACT_APP_API_URL || "";

// An agent call replays a browser and waits on an AI; past this the dialog
// says it gave up instead of showing "Working…" forever.
const AGENT_TIMEOUT_MS = 150000;

/** POSTs to an agent route, turning any failure into an Error with the server's reason. */
async function post(path, body, fallback) {
  try {
    const { data } = await axios.post(`${API_BASE}${path}`, body, { timeout: AGENT_TIMEOUT_MS });
    return data;
  } catch (err) {
    throw new Error(apiMessage(err, fallback));
  }
}

/**
 * Planner: drafts test cases from a story, a page, or both. Nothing is saved.
 *
 * @param {{story?: string, url?: string, single?: boolean}} input `url` absolute;
 *   `single` asks for the steps of one named case instead of a plan.
 * @returns {Promise<{cases: {title: string, priority: string, type: string, tags: string[],
 *   steps: {action: string, expected: string, data: string}[]}[], notes: string,
 *   grounded: boolean, groundNote: string|null}>}
 */
export const planTestCases = (input) => post("/api/testrunner/plan", input, "Could not plan test cases");

/**
 * Healer: proposes a fix for the step that failed. Nothing is changed.
 *
 * @param {{steps: object[], index: number, error: string, startUrl: string}} input
 *   `startUrl` absolute, so the server can replay up to the broken step.
 * @returns {Promise<{diagnosis: string, kind: "replace"|"wait_before"|"remove"|"app_bug",
 *   step: object|null, ms: number, grounded: boolean, groundNote: string|null, pageUrl: string}>}
 */
export const proposeStepHeal = (input) => post("/api/testrunner/heal", input, "Could not propose a fix");
