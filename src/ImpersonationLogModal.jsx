import React, { useCallback, useEffect, useState } from "react";
import { ArrowPathIcon, ClockIcon, XMarkIcon } from "@heroicons/react/24/solid";
import { listImpersonations } from "./api/admin";

/**
 * Login History: the "log in as" audit log -- which Super Admin logged in as
 * which account, and when.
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
        aria-labelledby="login-history-title"
        className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl bg-white dark:bg-gray-800 shadow-xl"
      >
        <div className="flex items-start gap-3 border-b border-gray-200 dark:border-gray-700 px-4 py-4 sm:px-6">
          <ClockIcon className="mt-0.5 h-5 w-5 flex-shrink-0 text-gray-500 dark:text-gray-400" />
          <div className="min-w-0 flex-1">
            <h3 id="login-history-title" className="text-lg font-semibold text-gray-900 dark:text-gray-100">
              Login History
            </h3>
            {/* Said under the title because the title alone reads as every
                sign-in to the product; this log holds only the times a Super
                Admin entered somebody else's account. */}
            <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
              Each time a Super Admin logged in as another account.
            </p>
          </div>
          <button
            type="button"
            onClick={load}
            disabled={loading}
            aria-label="Re-read now"
            title="Re-read now"
            className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-md border border-gray-300 dark:border-gray-600 text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-50"
          >
            <ArrowPathIcon className={"h-4 w-4 " + (loading ? "animate-spin" : "")} />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close login history"
            className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-md border border-gray-300 dark:border-gray-600 text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700"
          >
            <XMarkIcon className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-2 sm:px-6">
          {error && (
            <p className="my-3 rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/30 px-3 py-2 text-sm text-red-800 dark:text-red-200">
              {error}
            </p>
          )}
          {!loading && rows.length === 0 && !error && (
            <p className="py-10 text-center text-sm text-gray-500 dark:text-gray-400">
              No Super Admin has logged in as another account yet.
            </p>
          )}
          {/* A list rather than a three-column table: two email addresses and
              a timestamp side by side need ~600px, so on a phone the table
              was cut off at the account that matters most. Each entry leads
              with that account, says who entered it underneath, and keeps
              the time on the right. */}
          <ul className="divide-y divide-gray-100 dark:divide-gray-700">
            {rows.map((r) => {
              const at = r.at ? new Date(r.at) : null;
              return (
                <li key={r.actorKey + ">" + r.targetKey + "@" + r.at} className="flex items-start gap-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-gray-900 dark:text-gray-100">
                      {r.targetEmail || "—"}
                    </p>
                    <p className="truncate text-xs text-gray-500 dark:text-gray-400">
                      by {r.actorEmail || "—"}
                    </p>
                  </div>
                  {at ? (
                    <time
                      dateTime={at.toISOString()}
                      className="flex-shrink-0 text-right text-xs tabular-nums leading-5 text-gray-500 dark:text-gray-400"
                    >
                      <span className="block font-medium text-gray-700 dark:text-gray-300">
                        {at.toLocaleDateString()}
                      </span>
                      {at.toLocaleTimeString()}
                    </time>
                  ) : (
                    <span className="flex-shrink-0 text-xs text-gray-500 dark:text-gray-400">—</span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </div>
  );
}
