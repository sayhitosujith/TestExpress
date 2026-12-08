// Connected apps (Claude, Qase, Sheets, Jira, Slack, GitHub, TestRail). Secrets
// go to the server once and never come back; the server answers with whether
// each one is set.
//
// Two scopes share one shape: the server default (/api/connectors, Super Admin
// only) and an account's own key (/api/my-connectors, anyone signed in, Claude
// and Qase only). Each is a ConnectorApi, so the Connect form and its actions
// take whichever scope they are editing instead of knowing about both.
import axios from "axios";
import { apiMessage } from "./apiError";

const API_BASE = process.env.REACT_APP_API_URL || "";

/**
 * @typedef {object} ConnectorApi
 * @property {(id: string, values: object) => Promise<object>} save connects or updates; blank secrets keep the stored ones.
 * @property {(id: string, values?: object) => Promise<{ok: boolean, detail: string, at: string}>} test
 *   tests the form's values unsaved, or what is saved when values are omitted.
 * @property {(id: string) => Promise<void>} remove disconnects, deleting the stored credentials.
 */

/** @returns {ConnectorApi} the save/test/remove calls for the connectors under `base`. */
function connectorApi(base) {
  const url = (id) => `${base}/${encodeURIComponent(id)}`;
  return {
    async save(id, values) {
      try {
        const { data } = await axios.put(url(id), values);
        return data.connection;
      } catch (err) {
        throw new Error(apiMessage(err, "Could not save this connector"));
      }
    },
    async test(id, values) {
      try {
        const { data } = await axios.post(`${url(id)}/test`, values || {});
        return data.result;
      } catch (err) {
        throw new Error(apiMessage(err, "Could not test this connector"));
      }
    },
    async remove(id) {
      try {
        await axios.delete(url(id));
      } catch (err) {
        throw new Error(apiMessage(err, "Could not disconnect this app"));
      }
    },
  };
}

const SERVER_BASE = `${API_BASE}/api/connectors`;
const MINE_BASE = `${API_BASE}/api/my-connectors`;

/** The server default every account falls back to. Super Admin only. */
export const serverConnectors = connectorApi(SERVER_BASE);

/** The signed-in account's own keys. */
export const myConnectors = connectorApi(MINE_BASE);

/**
 * The app catalog, what is connected, and whether the server can store secrets.
 *
 * @returns {Promise<{catalog: object[], connections: object[], encryptionReady: boolean,
 *   ai: {defaultProvider: string|null, ready: string[]}}>} ai: the default AI for writing tests, and the ones that can be chosen.
 */
export async function getConnectors() {
  try {
    const { data } = await axios.get(SERVER_BASE);
    return data;
  } catch (err) {
    throw new Error(apiMessage(err, "Could not load connectors"));
  }
}

/**
 * Sets the AI that writes tests for anyone without their own Claude key.
 * Super Admin only.
 *
 * @param {string|null} provider a connected AI's catalog id, or null for "first connected".
 */
export async function setDefaultAi(provider) {
  try {
    await axios.put(`${SERVER_BASE}/default-ai`, { provider });
  } catch (err) {
    throw new Error(apiMessage(err, "Could not set the default AI"));
  }
}

/**
 * The caller's own keys, per service that takes one: the catalog entry, their
 * key (or null), their company's (team owner's) key status, and which key
 * their requests use ("personal" | "company" | "default" | "none").
 *
 * @returns {Promise<{services: {entry: object, mine: object|null, company: {owner: string, connected: boolean}|null,
 *   using: string}[], sharedWith: number, encryptionReady: boolean}>}
 */
export async function getMyConnectors() {
  try {
    const { data } = await axios.get(MINE_BASE);
    return data;
  } catch (err) {
    throw new Error(apiMessage(err, "Could not load your keys"));
  }
}

/**
 * The apps TestExpress can connect to, for the public home page. Needs no
 * sign-in and says nothing about what anyone has connected.
 *
 * @returns {Promise<{id: string, name: string, category: string, description: string}[]>}
 */
export async function getConnectorCatalog() {
  const { data } = await axios.get(`${API_BASE}/api/connector-catalog`);
  return data.catalog || [];
}

/** Server default: test. Kept for the Super Admin dialog. */
export const testConnector = serverConnectors.test;

/** Server default: disconnect. Kept for the Super Admin dialog. */
export const removeConnector = serverConnectors.remove;
