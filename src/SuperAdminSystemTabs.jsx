import React, { useState } from "react";
import { closeBrowserSession, getLlmInfo, listBrowserSessions } from "./api/runnerInfo";
import { ageLabel, loadConnectors, useLoaded } from "./settingsFeeds";
import { browserLabel } from "./trRemote";

/**
 * The Super Admin Settings dialog's building blocks and its system tabs
 * (LLM, Skills, Connectors, Browser Sessions).
 *
 * The same content as the Test Runner's tabs, drawn in this page's Tailwind
 * style; the data comes from ./settingsFeeds so both dialogs agree.
 */

/** A bordered card whose rows are ruled off from one another. */
export function SettingsGroup({ children }) {
  return (
    <div className="divide-y divide-gray-200 dark:divide-gray-700 overflow-hidden rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800">
      {children}
    </div>
  );
}

/**
 * One row inside a SettingsGroup: name and hint on the left, control on the right.
 *
 * @param {{name: React.ReactNode, hint?: React.ReactNode, children?: React.ReactNode}} props
 */
export function GroupRow({ name, hint, children }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-3.5">
      <div className="min-w-[240px] max-w-xl flex-1">
        <div className="text-sm font-semibold text-gray-800 dark:text-gray-100">{name}</div>
        {hint && <div className="mt-0.5 text-xs leading-relaxed text-gray-500 dark:text-gray-400">{hint}</div>}
      </div>
      {children && <div className="flex-shrink-0">{children}</div>}
    </div>
  );
}

/** A status chip: green when ready, amber when it needs attention. */
export function Pill({ ok, children }) {
  return (
    <span
      className={
        "inline-block rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide " +
        (ok
          ? "border-green-300 bg-green-50 text-green-800 dark:border-green-800 dark:bg-green-900/30 dark:text-green-300"
          : "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-900/30 dark:text-amber-300")
      }
    >
      {children}
    </span>
  );
}

const value = "font-mono text-xs font-semibold text-gray-700 dark:text-gray-200";

/** The loading or error line for a feed, or null once it has data. */
function feedState({ loading, error, data }) {
  if (error) return <p role="alert" className="text-sm text-red-700 dark:text-red-400">{error}</p>;
  if (loading && !data) return <p className="text-sm text-gray-500 dark:text-gray-400">Loading…</p>;
  return null;
}

/** LLM: the model that writes tests, and whether the server can call it. */
export function LlmTab() {
  const info = useLoaded(getLlmInfo);
  const d = info.data;
  return (
    feedState(info) || (
      <SettingsGroup>
        <GroupRow name="Provider" hint="Who runs the model.">
          <span className={value}>{d.provider}</span>
        </GroupRow>
        <GroupRow name="Model" hint="Used for every story-to-test generation, for every account.">
          <span className={value}>{d.model}</span>
        </GroupRow>
        <GroupRow name="Reasoning effort" hint="Higher effort picks elements and endpoints more carefully, and takes longer.">
          <span className={value}>{d.effort}</span>
        </GroupRow>
        <GroupRow
          name="API key"
          hint={
            d.configured ? (
              "Set on the server. The key itself is never sent to the browser."
            ) : (
              <>
                Set <code>ANTHROPIC_API_KEY</code> on the backend to turn on AI test generation.
              </>
            )
          }
        >
          <Pill ok={d.configured}>{d.configured ? "Configured" : "Not configured"}</Pill>
        </GroupRow>
        <GroupRow name="Used for" hint={d.usedFor.join(". ") + "."} />
      </SettingsGroup>
    )
  );
}

/** Skills: not built yet. */
export function SkillsTab() {
  return (
    <SettingsGroup>
      <div className="space-y-2 px-4 py-4">
        <Pill ok={false}>Coming soon</Pill>
        <p className="text-xs text-gray-500 dark:text-gray-400">
          Skills are not available yet. When they are, you will manage them here.
        </p>
      </div>
    </SettingsGroup>
  );
}

/** Connectors: each outside service and whether the server has it set up. */
export function ConnectorsTab() {
  const info = useLoaded(loadConnectors);
  const d = info.data;
  const pill = (ok) =>
    ok == null ? <Pill ok={false}>Unavailable</Pill> : <Pill ok={ok}>{ok ? "Connected" : "Not configured"}</Pill>;
  return (
    feedState(info) || (
      <SettingsGroup>
        <GroupRow name="Anthropic Claude" hint="Writes test cases and runnable tests from user stories. See LLM.">
          {pill(d.claude)}
        </GroupRow>
        <GroupRow
          name="Qase"
          hint={
            <>
              Pushes generated test cases into Qase projects. Needs <code>QASE_API_TOKEN</code> on the server.
            </>
          }
        >
          {pill(d.qase)}
        </GroupRow>
        <GroupRow
          name="Google Sheets"
          hint={
            <>
              Syncs the app's collections to a spreadsheet. Needs <code>GOOGLE_SHEET_ID</code> and a service account
              on the server.
            </>
          }
        >
          {pill(d.sheets)}
        </GroupRow>
      </SettingsGroup>
    )
  );
}

/**
 * Browser Sessions: every live backend browser, across all accounts (the
 * server returns them all to a Super Admin), with its owner and a Close.
 */
export function SessionsTab() {
  const info = useLoaded(listBrowserSessions);
  const [closing, setClosing] = useState(null);
  const [error, setError] = useState(null);
  const list = info.data ? info.data.sessions : [];

  const close = async (id) => {
    setClosing(id);
    setError(null);
    try {
      await closeBrowserSession(id);
      info.reload();
    } catch (err) {
      setError(err.message);
    } finally {
      setClosing(null);
    }
  };

  const button =
    "rounded-md border border-gray-300 dark:border-gray-600 px-3 py-1.5 text-xs font-semibold hover:bg-gray-100 dark:hover:bg-gray-700 disabled:cursor-not-allowed disabled:opacity-50";
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <p className="flex-1 text-xs text-gray-500 dark:text-gray-400">
          {info.data
            ? `${list.length} open across all accounts. Idle sessions close on their own after ${Math.round(
                info.data.idleTimeoutMs / 60_000,
              )} minutes.`
            : ""}
        </p>
        <button type="button" onClick={info.reload} disabled={info.loading} className={button + " text-gray-700 dark:text-gray-200"}>
          {info.loading ? "Refreshing…" : "Refresh"}
        </button>
      </div>
      {feedState(info) ||
        (list.length === 0 ? (
          <SettingsGroup>
            <p className="px-4 py-4 text-xs text-gray-500 dark:text-gray-400">No browser sessions are open.</p>
          </SettingsGroup>
        ) : (
          <SettingsGroup>
            {list.map((x) => (
              <GroupRow
                key={x.id}
                name={
                  <span className="inline-flex flex-wrap items-center gap-2">
                    {browserLabel(x.browser)}
                    {x.deviceName && <span className="font-normal text-gray-500 dark:text-gray-400">· {x.deviceName}</span>}
                    {x.recording && <Pill ok>Recording</Pill>}
                    {x.headless && <Pill ok>Headless</Pill>}
                  </span>
                }
                hint={
                  <>
                    <span className="break-all font-mono">{x.href || x.baseUrl}</span>
                    <br />
                    {x.owner || "Opened signed out"} · started {ageLabel(Date.now() - x.createdAt)} ago · idle{" "}
                    {ageLabel(x.idleMs)}
                  </>
                }
              >
                <button
                  type="button"
                  disabled={closing === x.id}
                  onClick={() => close(x.id)}
                  className={button + " text-red-700 dark:text-red-400"}
                >
                  {closing === x.id ? "Closing…" : "Close"}
                </button>
              </GroupRow>
            ))}
          </SettingsGroup>
        ))}
      {error && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{error}</p>}
    </div>
  );
}
