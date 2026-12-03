import React, { useEffect, useState } from "react";
import axios from "axios";
import { wipeAllData } from "./dataWipe";
import { GroupRow, SettingsGroup } from "./SuperAdminSystemTabs";

const API_BASE = process.env.REACT_APP_API_URL || "";

/**
 * The server's own sentence for a failed request. A 404 means the backend
 * predates this feature (not restarted or not deployed since it was added),
 * which axios would otherwise report as a bare status code.
 */
const failure = (err) =>
  err.response && err.response.status === 404
    ? "This backend does not have Clear all data yet. Restart it (or deploy it) with the latest code, then reopen this tab."
    : (err.response && err.response.data && err.response.data.error) || err.message;

/**
 * Super Admin → Settings → Data: clear every record except what signing in
 * needs (accounts, plans, connectors, app settings), on the server and in
 * every browser.
 *
 * One button, but behind a typed phrase: the wipe is irreversible and goes to
 * whichever database the backend is connected to, including production when
 * running locally.
 */
export function DataResetTab() {
  const [scope, setScope] = useState(null);
  const [error, setError] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  useEffect(() => {
    axios
      .get(`${API_BASE}/api/data/scope`)
      .then(({ data }) => setScope(data))
      .catch((err) => setError(failure(err)));
  }, []);

  const wipe = async () => {
    setBusy(true);
    setError(null);
    try {
      setResult(await wipeAllData(typed));
      setConfirming(false);
      setTyped("");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const phrase = scope ? scope.confirmPhrase : "";
  // Sheets tabs are recorded as cleared (1), not as a row count, so they stay out of the total.
  const total = result
    ? Object.entries(result.deleted).reduce((n, [k, v]) => (k.startsWith("sheet:") ? n : n + v), 0)
    : 0;

  return (
    <div className="space-y-4">
      <SettingsGroup>
        <GroupRow
          name="Clear all data"
          hint={
            <>
              Deletes every record except accounts, plans, connectors and app settings: tests, projects, runs, test
              cases, data sets, schedules, patients, appointments, doctors, logs, activity (including log-ins as
              another account), checkouts, plan history, team memberships and API tokens. Every browser clears its own copy the next time it loads or syncs.{" "}
              <b>This cannot be undone</b>, and it applies to the database this server is connected to.
            </>
          }
        >
          {!confirming && (
            <button
              type="button"
              disabled={!scope}
              onClick={() => {
                setConfirming(true);
                setResult(null);
              }}
              className="rounded-md bg-red-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
            >
              Clear all data
            </button>
          )}
        </GroupRow>
      </SettingsGroup>

      {confirming && scope && (
        <div role="alertdialog" aria-label="Confirm clearing all data" className="space-y-3 rounded-lg border border-red-300 bg-red-50 p-4 dark:border-red-800 dark:bg-red-900/20">
          <div className="text-sm text-red-900 dark:text-red-200">
            Deletes from {scope.postgres.length} database tables ({scope.postgres.join(", ")}), the server's local
            store ({scope.sqlite.join(", ")})
            {scope.sheets.length ? <> and the Google Sheets tabs ({scope.sheets.join(", ")}), if a sheet is connected</> : null}.
          </div>
          <label className="block text-sm text-red-900 dark:text-red-200">
            Type <b className="font-mono">{phrase}</b> to confirm.
            <input
              autoFocus
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              className="mt-1 block w-full rounded-md border border-red-300 bg-white px-3 py-1.5 font-mono text-sm text-gray-900 dark:border-red-700 dark:bg-gray-900 dark:text-gray-100"
            />
          </label>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={typed !== phrase || busy}
              onClick={wipe}
              className="rounded-md bg-red-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
            >
              {busy ? "Deleting…" : "Delete everything"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setConfirming(false);
                setTyped("");
              }}
              className="rounded-md border border-gray-300 px-3 py-1.5 text-sm font-semibold text-gray-700 dark:border-gray-600 dark:text-gray-200"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          {error}
        </p>
      )}

      {result && (
        <div className="space-y-2 rounded-lg border border-gray-200 p-4 text-sm dark:border-gray-700">
          <div className="font-semibold text-gray-900 dark:text-gray-100">
            All data cleared at {new Date(result.clearedAt).toLocaleString()}: {total} records deleted.
          </div>
          {result.warnings.map((w) => (
            <div key={w} className="text-amber-700 dark:text-amber-400">
              {w}
            </div>
          ))}
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-md border border-gray-300 px-3 py-1.5 text-sm font-semibold text-gray-700 dark:border-gray-600 dark:text-gray-200"
          >
            Reload the app
          </button>
        </div>
      )}
    </div>
  );
}
