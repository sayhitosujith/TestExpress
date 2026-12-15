// The read-only feeds behind the system tabs of both Settings dialogs (the
// Test Runner's and the Super Admin's). Each page draws them in its own style;
// the fetching is shared so the two cannot disagree about what is configured.
import { useEffect, useState } from "react";
import { getQaseStatus } from "./api/qase";
import { getSheetsStatus } from "./api/sheets";
import { getDeployments, putDeployments } from "./api/settings";

/**
 * The three hosted halves of the installation, in the order a request crosses
 * them. The colour is each host's own, so its tile is recognisable at a glance.
 */
export const DEPLOY_PARTS = [
  { id: "frontend", tier: "FE", layer: "Frontend", host: "Netlify", color: "#00ad9f", hint: "The web app. Builds and deploys from main." },
  { id: "backend", tier: "BE", layer: "Backend", host: "Render", color: "#6d4aff", hint: "The API server. Deploys from main." },
  { id: "database", tier: "DB", layer: "Database", host: "Neon", color: "#00b386", hint: "Postgres, on the production branch." },
];

const STATUS_LOOK = {
  live: { label: "Live", tone: "ok" },
  down: { label: "Down", tone: "bad" },
  "not-configured": { label: "Not configured", tone: "warn" },
};

/**
 * What is serving for one part right now: a status, the version and a short
 * detail line. The frontend reports its own build (the commit Netlify baked
 * in); the backend and database come from the server's `runtime` answer.
 *
 * @param {"frontend"|"backend"|"database"} part
 * @param {{runtime?: {backend: object, database: object}}} data the deployments response.
 * @returns {{label: string, tone: "ok"|"bad"|"warn", version: string|null, detail: string|null}}
 */
export function deployStatus(part, data) {
  if (part === "frontend") {
    const commit = process.env.REACT_APP_COMMIT_REF || "";
    // This page loaded, so the frontend is serving.
    return { ...STATUS_LOOK.live, version: commit ? commit.slice(0, 7) : "local build", detail: null };
  }
  const r = data.runtime && data.runtime[part];
  if (!r) return { label: "Unknown", tone: "warn", version: null, detail: null };
  const look = STATUS_LOOK[r.status] || { label: r.status, tone: "warn" };
  if (part === "backend") {
    return { ...look, version: r.version || "local build", detail: r.startedAt ? `up ${ageLabel(Date.now() - r.startedAt)}` : null };
  }
  return { ...look, version: r.version, detail: r.error || null };
}

/**
 * The deployment links and the state of editing one, shared by both Settings
 * dialogs so they save the same way. Whether editing is offered is the
 * caller's decision; the server refuses a save from anyone but a Super Admin.
 *
 * @returns {{info: ReturnType<typeof useLoaded>, editing: string|null,
 *   draft: string, setDraft: (v: string) => void, busy: boolean,
 *   error: string|null, startEdit: (part: string, url: string) => void,
 *   cancel: () => void, save: (part: string, value: string) => Promise<void>}}
 */
export function useDeployments() {
  const info = useLoaded(getDeployments);
  const [editing, setEditing] = useState(null); // part id being edited
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const startEdit = (part, url) => {
    setDraft(url);
    setError(null);
    setEditing(part);
  };
  // An empty value puts the link back to its built-in default.
  const save = async (part, value) => {
    setBusy(true);
    setError(null);
    try {
      await putDeployments({ [part]: value });
      setEditing(null);
      info.reload();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  return { info, editing, draft, setDraft, busy, error, startEdit, cancel: () => setEditing(null), save };
}

/**
 * Loads `load` once and tracks its outcome.
 *
 * @param {() => Promise<any>} load the request to make.
 * @returns {{data: any, error: string|null, loading: boolean, loadedAt: number|null, reload: () => void}}
 *   `loadedAt` is when the last successful load finished, for "checked at" labels.
 */
export function useLoaded(load) {
  const [state, setState] = useState({ data: null, error: null, loading: true, loadedAt: null });
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    let live = true;
    setState((st) => ({ ...st, loading: true }));
    load()
      .then((data) => live && setState({ data, error: null, loading: false, loadedAt: Date.now() }))
      .catch((err) => live && setState((st) => ({ data: null, error: err.message, loading: false, loadedAt: st.loadedAt })));
    return () => {
      live = false;
    };
    // `load` is a fresh closure each render; the nonce is what asks for a reload.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nonce]);
  return { ...state, reload: () => setNonce((n) => n + 1) };
}

/**
 * Whether each outside service is set up on the server. A status call that
 * failed is null ("unknown"), which is not the same as "not configured".
 *
 * @returns {Promise<{claude: boolean|null, qase: boolean|null, sheets: boolean|null}>}
 */
export async function loadConnectors() {
  const [q, sh] = await Promise.allSettled([getQaseStatus(), getSheetsStatus()]);
  const qase = q.status === "fulfilled" ? q.value : null;
  return {
    claude: qase ? !!qase.claude.configured : null,
    qase: qase ? !!qase.qase.configured : null,
    sheets: sh.status === "fulfilled" ? !!sh.value.configured : null,
  };
}

/** Minutes or hours, for a session's age. */
export const ageLabel = (ms) =>
  ms < 60_000 ? "just now" : ms < 3_600_000 ? `${Math.floor(ms / 60_000)} min` : `${Math.floor(ms / 3_600_000)} h`;

/**
 * An engine row's hint: what the engine is for, plus the device server it
 * drives through when it has one, which is a separate package that every
 * mobile run depends on.
 */
export const engineHint = (e) =>
  e.server ? `${e.purpose} Device server: ${e.server.name} ${e.server.version ? `v${e.server.version}` : "not installed"}.` : e.purpose;

/**
 * "Playwright 1.65.2 → 1.66.0 (minor), …" for engines with a newer release,
 * worded once so the Super Admin and Test Runner notices always agree.
 */
export const describeUpdates = (engines) =>
  engines.map((e) => `${e.name} ${e.version} → ${e.update.latest} (${e.update.kind})`).join(", ");
