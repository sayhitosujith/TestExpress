import React, { useCallback, useEffect, useState } from "react";
import { ArrowPathIcon, ClockIcon } from "@heroicons/react/24/solid";
import { listImpersonations } from "./api/admin";

/**
 * The "log in as" audit log: which Super Admin logged in as which account, and when.
 *
 * Read-only on purpose. The log is the record of access to other people's
 * accounts, so nothing on the page that reads it may edit or clear it.
 */
export default function ImpersonationLogModal({ onClose }) {
  const [rows, setRows] = useState([]);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    listImpersonations()
      .then((list) => {
        setRows(list || []);
        setError(null);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(load, [load]);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Log in as history"
        className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl bg-white dark:bg-gray-800 shadow-xl"
      >
        <div className="flex items-center gap-2 border-b border-gray-200 dark:border-gray-700 px-6 py-4">
          <ClockIcon className="h-5 w-5 text-gray-500 dark:text-gray-400" />
          <h3 className="flex-1 text-lg font-semibold text-gray-900 dark:text-gray-100">Log in as history</h3>
          <button
            type="button"
            onClick={load}
            disabled={loading}
            aria-label="Re-read now"
            title="Re-read now"
            className="rounded-md border border-gray-300 dark:border-gray-600 p-1 text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-50"
          >
            <ArrowPathIcon className={"h-3.5 w-3.5 " + (loading ? "animate-spin" : "")} />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close log in as history"
            className="rounded-md border border-gray-300 dark:border-gray-600 px-2 py-1 text-xs font-semibold text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700"
          >
            ✕
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {error && (
            <p className="mb-4 rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/30 px-3 py-2 text-sm text-red-800 dark:text-red-200">
              {error}
            </p>
          )}
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-gray-200 dark:border-gray-700 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                <th className="py-2 pr-4">When</th>
                <th className="py-2 pr-4">Super Admin</th>
                <th className="py-2">Logged in as</th>
              </tr>
            </thead>
            <tbody>
              {!loading && rows.length === 0 && !error && (
                <tr>
                  <td colSpan={3} className="py-6 text-center text-gray-500 dark:text-gray-400">
                    No Super Admin has logged in as another account yet.
                  </td>
                </tr>
              )}
              {rows.map((r) => (
                <tr
                  key={r.actorKey + ">" + r.targetKey + "@" + r.at}
                  className="border-b border-gray-100 dark:border-gray-700 last:border-0 text-gray-800 dark:text-gray-200"
                >
                  <td className="py-2 pr-4 tabular-nums">{r.at ? new Date(r.at).toLocaleString() : "—"}</td>
                  <td className="py-2 pr-4">{r.actorEmail || "—"}</td>
                  <td className="py-2">{r.targetEmail || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
