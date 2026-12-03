import axios from "axios";
import { apiMessage } from "./apiError";

const API_BASE = process.env.REACT_APP_API_URL || "";
const BRANDING = `${API_BASE}/api/settings/branding`;

// The installation's branding, held in the `settings` table rather than in one
// person's browser. See src/appBranding.js for how the two fit together:
// localStorage stays the copy the first paint reads, this is the one everybody
// shares.

/**
 * The branding the server holds, or null when it has none to give.
 *
 * Null rather than an error for the two ordinary "no shared branding" cases — a
 * backend with no DATABASE_URL answers 501, and a backend that is not running
 * answers nothing at all. Both mean the same thing to the caller: carry on with
 * this browser's copy. A real fault still throws, because a database that is
 * configured and failing is worth knowing about.
 *
 * @returns {Promise<{logo: string|null, name: string|null, tagline: string|null}|null>}
 */
export async function getBranding() {
  try {
    const { data } = await axios.get(BRANDING);
    return data;
  } catch (err) {
    if (!err.response || err.response.status === 501) return null;
    throw new Error(apiMessage(err, "Could not load the app branding"));
  }
}

/**
 * Stores a change for everyone. Needs a Super Admin session.
 *
 * A patch: send only the fields that changed, so saving a name cannot clear a
 * logo it never mentioned. An empty string or null clears a field back to the
 * app's built-in value.
 *
 * @param {{logo?: string|null, name?: string, tagline?: string}} patch
 * @returns {Promise<{logo: string|null, name: string|null, tagline: string|null}>}
 *   the stored branding, trimmed and capped as the server accepted it.
 */
export async function putBranding(patch) {
  try {
    const { data } = await axios.put(BRANDING, patch);
    return data;
  } catch (err) {
    // The status rides along so the caller can tell a refusal (4xx: retrying
    // will not help) from a failure worth retrying (5xx, or no answer at all).
    const error = new Error(apiMessage(err, "Could not save the app branding"));
    error.status = err.response ? err.response.status : null;
    throw error;
  }
}

const DEPLOYMENTS = `${API_BASE}/api/settings/deployments`;

/**
 * Where the frontend, backend and database are hosted: a link to each host's
 * deploy dashboard, plus whether this install can store changes to them.
 *
 * @returns {Promise<{deployments: Record<"frontend"|"backend"|"database", {url: string, custom: boolean}>, editable: boolean}>}
 */
export async function getDeployments() {
  try {
    const { data } = await axios.get(DEPLOYMENTS);
    return data;
  } catch (err) {
    throw new Error(apiMessage(err, "Could not load the deployment links"));
  }
}

/**
 * Changes deployment links for everyone. Needs a Super Admin session. A patch:
 * only the links sent change, and an empty one goes back to its default.
 *
 * @param {{frontend?: string, backend?: string, database?: string}} patch
 */
export async function putDeployments(patch) {
  try {
    const { data } = await axios.put(DEPLOYMENTS, patch);
    return data;
  } catch (err) {
    throw new Error(apiMessage(err, "Could not save the deployment links"));
  }
}
