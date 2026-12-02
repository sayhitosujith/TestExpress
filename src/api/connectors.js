// Connected apps (Claude, Qase, Sheets, Jira, Slack, GitHub, TestRail): Super Admin only. Secrets go
// to the server once and never come back; the server answers with whether each
// one is set.
import axios from "axios";
import { apiMessage } from "./apiError";

const API_BASE = process.env.REACT_APP_API_URL || "";
const BASE = `${API_BASE}/api/connectors`;

/**
 * The app catalog, what is connected, and whether the server can store secrets.
 *
 * @returns {Promise<{catalog: object[], connections: object[], encryptionReady: boolean}>}
 */
export async function getConnectors() {
  try {
    const { data } = await axios.get(BASE);
    return data;
  } catch (err) {
    throw new Error(apiMessage(err, "Could not load connectors"));
  }
}

/**
 * Connects an app or updates it. Blank secret fields keep the stored ones.
 *
 * @param {string} id the catalog id, e.g. "jira".
 * @param {object} values the form's fields.
 * @returns {Promise<object>} the saved connection, secrets reduced to set/unset.
 */
export async function saveConnector(id, values) {
  try {
    const { data } = await axios.put(`${BASE}/${encodeURIComponent(id)}`, values);
    return data.connection;
  } catch (err) {
    throw new Error(apiMessage(err, "Could not save this connector"));
  }
}

/**
 * Tests an app's credentials with one read-only call to it.
 *
 * @param {string} id the catalog id.
 * @param {object} [values] the form's fields to test unsaved; omit to test what is saved.
 * @returns {Promise<{ok: boolean, detail: string, at: string}>}
 */
export async function testConnector(id, values) {
  try {
    const { data } = await axios.post(`${BASE}/${encodeURIComponent(id)}/test`, values || {});
    return data.result;
  } catch (err) {
    throw new Error(apiMessage(err, "Could not test this connector"));
  }
}

/**
 * Disconnects an app, deleting its stored credentials.
 *
 * @param {string} id the catalog id.
 */
export async function removeConnector(id) {
  try {
    await axios.delete(`${BASE}/${encodeURIComponent(id)}`);
  } catch (err) {
    throw new Error(apiMessage(err, "Could not disconnect this app"));
  }
}
