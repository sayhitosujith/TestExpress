import React from "react";
import { getEngineUpdate, getEngines } from "./api/runnerInfo";
import { describeUpdates, useLoaded } from "./settingsFeeds";

/**
 * The Super Admin dashboard's notice that an automation engine has a newer
 * release, or has one installed and waiting for a restart. Renders nothing
 * otherwise, including when the check fails: a missing notice is the right
 * outcome when there is nothing to act on.
 *
 * @param {{onReview: () => void}} props onReview opens Settings → Skills.
 */
export default function EngineUpdatesAlert({ onReview }) {
  const engines = useLoaded(getEngines);
  // The status only matters once something has been installed; a failure here
  // just means "nothing installed yet", which is what null already says.
  const job = useLoaded(() => getEngineUpdate().catch(() => null));
  const pending = (engines.data || []).filter((e) => e.update);
  if (!pending.length) return null;

  const installed = (e) => job.data && job.data.id === e.id && job.data.state === "done" && job.data.restartRequired;
  const waitingRestart = pending.filter(installed);
  const available = pending.filter((e) => !installed(e));

  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 dark:border-amber-800 dark:bg-amber-900/20"
    >
      <div className="min-w-0 text-sm text-amber-900 dark:text-amber-200">
        {available.length > 0 && (
          <p>
            <span className="font-semibold">{available.length === 1 ? "Engine update available: " : "Engine updates available: "}</span>
            {describeUpdates(available)}
          </p>
        )}
        {waitingRestart.length > 0 && (
          <p>
            <span className="font-semibold">Restart the backend to finish updating: </span>
            {waitingRestart.map((e) => `${e.name} ${job.data.version}`).join(", ")}
          </p>
        )}
      </div>
      <button
        type="button"
        onClick={onReview}
        className="rounded-md bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
      >
        Review in Settings
      </button>
    </div>
  );
}
