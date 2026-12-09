import axios from "axios";
import { apiMessage } from "./apiError";

const API_BASE = process.env.REACT_APP_API_URL || "";

/**
 * Where a test's start page is, in the two forms the generator needs.
 *
 * The backend crawls an absolute URL, but the test should store the portable
 * form the recorder stores: a bare path when the page is on this app's own
 * origin, so the same test runs against staging and production. Only the
 * browser knows which origin is its own, which is why this is decided here.
 *
 * @param {string} input what was typed: a path, a host, or a full URL.
 * @param {string} origin this app's origin.
 * @returns {{startUrl: string, startPath: string}|null} null when nothing usable was typed.
 */
export function startPageOf(input, origin) {
  const raw = String(input || "").trim();
  if (!raw) return null;
  // "example.com/login" names a host, not a path on this app.
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) || raw.startsWith("/") ? raw : `https://${raw}`;
  let url;
  try {
    url = new URL(withScheme, origin);
  } catch {
    return null;
  }
  const own = url.origin === origin;
  return { startUrl: url.href, startPath: own ? url.pathname + url.search : url.href };
}

// Where each kind of test is generated. Mobile lives with the mobile routes,
// which own the device; web and API with the browser engine's.
const ENDPOINT = {
  web: "/api/testrunner/story",
  api: "/api/testrunner/story/api",
  mobile: "/api/mobile/story",
};

/**
 * Writes one test from a user story, grounded in the real page, OpenAPI
 * document or app screen when the server can reach it.
 *
 * Nothing is saved by this call: the caller files the result, as it would a
 * recording.
 *
 * @param {"web"|"api"|"mobile"} kind what is being tested.
 * @param {object} input `{story}` plus, per kind: web `{startUrl, startPath}`,
 *   api `{baseUrl, specUrl | specText}`, mobile `{app, udid}`.
 * @returns {Promise<{name: string, tags: string[], steps: object[], coverageNotes: string,
 *   unverified: number, dropped: string[], grounded: boolean, groundNote: string|null,
 *   inventorySize?: number, specPaths?: number}>}
 */
export async function generateTestFromStory(kind, input) {
  try {
    const { data } = await axios.post(`${API_BASE}${ENDPOINT[kind]}`, input);
    return data;
  } catch (err) {
    throw new Error(apiMessage(err, "Could not generate the test"));
  }
}
