// The read-only feeds behind the system tabs of both Settings dialogs (the
// Test Runner's and the Super Admin's). Each page draws them in its own style;
// the fetching is shared so the two cannot disagree about what is configured.
import { useEffect, useState } from "react";
import { getQaseStatus } from "./api/qase";
import { getSheetsStatus } from "./api/sheets";

/**
 * Loads `load` once and tracks its outcome.
 *
 * @param {() => Promise<any>} load the request to make.
 * @returns {{data: any, error: string|null, loading: boolean, reload: () => void}}
 */
export function useLoaded(load) {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    let live = true;
    setState((st) => ({ ...st, loading: true }));
    load()
      .then((data) => live && setState({ data, error: null, loading: false }))
      .catch((err) => live && setState({ data: null, error: err.message, loading: false }));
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
