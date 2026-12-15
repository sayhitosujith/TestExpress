import React, { useEffect, useState } from "react";
import EngineLogo from "./EngineLogo";
import { closeBrowserSession, getEngineUpdate, getEngines, getLlmInfo, listBrowserSessions, startEngineUpdate } from "./api/runnerInfo";
import { DEPLOY_PARTS, ageLabel, deployStatus, engineHint, loadConnectors, useDeployments, useLoaded } from "./settingsFeeds";
import { browserLabel } from "./trRemote";
import ConnectorIcon from "./ConnectorIcon";

/**
 * The Super Admin Settings dialog's building blocks and its system tabs
 * (LLM, Skills, Connectors, Browser Sessions, Deployments).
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
        "inline-block whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide " +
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

/** Skills: the automation engines the backend runs tests with, their versions, and pending updates. */
export function SkillsTab() {
  const info = useLoaded(getEngines);
  const update = useEngineUpdate();
  const [confirming, setConfirming] = useState(null);
  // An engine that needs no restart (k6) is in use as soon as it is installed,
  // so reload the list then: the row shows the new version and its update
  // panel goes. Keyed on finishedAt so it fires once per install.
  const liveAt = update.job && update.job.state === "done" && !update.job.restartRequired ? update.job.finishedAt : null;
  useEffect(() => {
    if (liveAt) info.reload();
    // info.reload is a new function every render; liveAt is the trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveAt]);
  return (
    feedState(info) || (
      <>
        <SettingsGroup>
          {info.data.map((e) => (
            <EngineRow key={e.id} engine={e} update={update} onUpdate={() => setConfirming(e)} />
          ))}
        </SettingsGroup>
        {update.error && <p role="alert" className="mt-3 text-sm text-red-700 dark:text-red-400">{update.error}</p>}
        {confirming && (
          <ConfirmUpdate
            engine={confirming}
            onCancel={() => setConfirming(null)}
            onApprove={() => {
              update.start(confirming);
              setConfirming(null);
            }}
          />
        )}
      </>
    )
  );
}

const UPDATE_POLL_MS = 2000;

/**
 * The backend's engine update: its status, polled while one is running, and
 * `start` to begin one.
 */
function useEngineUpdate() {
  const [job, setJob] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    getEngineUpdate().then(setJob).catch(() => {});
  }, []);
  const running = !!job && job.state === "running";
  useEffect(() => {
    if (!running) return undefined;
    const timer = setInterval(() => getEngineUpdate().then(setJob).catch((err) => setError(err.message)), UPDATE_POLL_MS);
    return () => clearInterval(timer);
  }, [running]);
  const start = (engine) => {
    setError(null);
    startEngineUpdate(engine.id, engine.update.latest).then(setJob).catch((err) => setError(err.message));
  };
  return { job, error, running, start };
}

/**
 * One engine and its installed version. When the backend reports a newer
 * release (in full only for a Super Admin), its advice follows, ending in an
 * Update button that asks for approval and then installs it on the backend.
 */
function EngineRow({ engine: e, update, onUpdate }) {
  const u = e.update;
  const job = update.job && update.job.id === e.id ? update.job : null;
  // A named group, so assistive tech (and tests) can tell which engine an
  // Update button or progress line belongs to.
  return (
    <div role="group" aria-label={e.name}>
      <GroupRow name={<><EngineLogo id={e.id} />{e.name}</>} hint={engineHint(e)}>
        {e.version ? <span className={value}>v{e.version}</span> : <Pill ok={false}>Not installed</Pill>}
      </GroupRow>
      {u && (
        <div className="space-y-2 border-t border-gray-200 px-4 py-3 dark:border-gray-700">
          <div className="flex items-center gap-2">
            <Pill ok={u.kind !== "major"}>{u.kind} update</Pill>
            <span className="text-xs text-gray-600 dark:text-gray-300">{u.advice}</span>
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400">{u.deploy}</p>
          {job && job.state === "failed" && <UpdateLog job={job} />}
          <div className="flex items-center justify-between gap-3">
            <a href={u.notes} target="_blank" rel="noreferrer" className="text-xs font-semibold text-green-600 hover:underline dark:text-green-400">
              Release notes ↗
            </a>
            <UpdateAction engine={e} job={job} busy={update.running} onUpdate={onUpdate} />
          </div>
        </div>
      )}
    </div>
  );
}

const PRIMARY =
  "rounded-md bg-green-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50";

/** The right-hand end of an engine's update panel: the button, or where its update has got to. */
function UpdateAction({ engine: e, job, busy, onUpdate }) {
  if (job && job.state === "running") {
    const last = job.log[job.log.length - 1] || "";
    return (
      <span role="status" className="min-w-0 truncate text-xs font-semibold text-gray-600 dark:text-gray-300" title={last}>
        Installing {job.version}… <span className="font-normal text-gray-500">{last}</span>
      </span>
    );
  }
  if (job && job.state === "done" && !job.restartRequired) {
    return (
      <span role="status" className="text-xs text-gray-600 dark:text-gray-300">
        Installed {job.version}. In use from the next run.
      </span>
    );
  }
  if (job && job.state === "done") {
    return (
      <span role="status" className="inline-flex items-center gap-2 text-xs text-gray-600 dark:text-gray-300">
        <Pill ok>Restart required</Pill>
        Installed {job.version}. Restart the backend to start using it.
      </span>
    );
  }
  return (
    <button
      type="button"
      onClick={onUpdate}
      disabled={busy}
      title={busy ? "Another update is being installed. Wait for it to finish." : undefined}
      className={PRIMARY}
    >
      {job && job.state === "failed" ? "Try again" : `Update to ${e.update.latest}`}
    </button>
  );
}

/** Why an update failed: the error and npm's last lines, for whoever has to fix it. */
function UpdateLog({ job }) {
  return (
    <div role="alert" className="space-y-1">
      <p className="text-xs font-semibold text-red-700 dark:text-red-400">The update failed: {job.error}</p>
      <pre className="max-h-40 overflow-auto rounded bg-gray-100 p-2 text-[11px] leading-snug text-gray-700 dark:bg-gray-900 dark:text-gray-300">
        {job.log.join("\n")}
      </pre>
    </div>
  );
}

/**
 * The approval popup: what will change, exactly what will run on the backend,
 * and what happens afterwards. Nothing runs until the Super Admin approves.
 */
function ConfirmUpdate({ engine: e, onCancel, onApprove }) {
  const u = e.update;
  useEffect(() => {
    const onKey = (ev) => ev.key === "Escape" && onCancel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-4" onClick={onCancel}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="engine-update-title"
        onClick={(ev) => ev.stopPropagation()}
        className="w-full max-w-lg space-y-3 rounded-xl border border-gray-200 bg-white p-5 shadow-2xl dark:border-gray-700 dark:bg-gray-800"
      >
        <h3 id="engine-update-title" className="text-base font-semibold text-gray-900 dark:text-gray-100">
          Update {e.name} from {e.version} to {u.latest}?
        </h3>
        <div className="flex items-center gap-2">
          <Pill ok={u.kind !== "major"}>{u.kind} update</Pill>
          <span className="text-xs text-gray-600 dark:text-gray-300">{u.advice}</span>
        </div>
        <div className="space-y-1">
          <p className="text-xs font-semibold text-gray-700 dark:text-gray-200">This runs on the backend:</p>
          {u.steps.map((c) => (
            <code key={c} className={"block rounded bg-gray-100 px-2 py-1 dark:bg-gray-900 " + value}>
              {c}
            </code>
          ))}
        </div>
        <ul className="list-disc space-y-1 pl-5 text-xs text-gray-600 dark:text-gray-300">
          {[...u.effects, u.deploy].map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <div className="flex items-center justify-between gap-3 pt-1">
          <a href={u.notes} target="_blank" rel="noreferrer" className="text-xs font-semibold text-green-600 hover:underline dark:text-green-400">
            Release notes ↗
          </a>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="rounded-md border border-gray-300 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-700"
            >
              Cancel
            </button>
            <button type="button" onClick={onApprove} className={PRIMARY} autoFocus>
              Approve and install
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Connectors: each outside service and whether the server has it set up. */
export function ConnectorsTab() {
  const info = useLoaded(loadConnectors);
  const d = info.data;
  const pill = (ok) =>
    ok == null ? <Pill ok={false}>Unavailable</Pill> : <Pill ok={ok}>{ok ? "Connected" : "Not configured"}</Pill>;
  const named = (id, name) => (
    <span className="inline-flex items-center gap-2">
      <ConnectorIcon id={id} name={name} size={22} />
      {name}
    </span>
  );
  return (
    feedState(info) || (
      <SettingsGroup>
        <GroupRow name={named("anthropic", "Anthropic Claude")} hint="Writes test cases and runnable tests from user stories. See LLM.">
          {pill(d.claude)}
        </GroupRow>
        <GroupRow
          name={named("qase", "Qase")}
          hint={
            <>
              Pushes generated test cases into Qase projects. Needs <code>QASE_API_TOKEN</code> on the server.
            </>
          }
        >
          {pill(d.qase)}
        </GroupRow>
        <GroupRow
          name={named("sheets", "Google Sheets")}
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

// Full class names, not built from parts: Tailwind only generates classes it
// can find written out in the source.
const TONE = {
  ok: { text: "text-green-700 dark:text-green-400", dot: "bg-green-600" },
  bad: { text: "text-red-700 dark:text-red-400", dot: "bg-red-600" },
  warn: { text: "text-amber-700 dark:text-amber-400", dot: "bg-amber-500" },
};

/** A part's live status and the version serving, e.g. "● Live · 2313e8f · up 3 h". */
function StatusLine({ status: st }) {
  const { text, dot } = TONE[st.tone];
  return (
    <div className="flex items-center gap-2 whitespace-nowrap text-[11.5px]" title={st.detail || undefined}>
      <span className={`inline-flex items-center gap-1.5 font-bold ${text}`}>
        <span className={`h-[7px] w-[7px] rounded-full ${dot}`} />
        {st.label}
      </span>
      {st.version && (
        <span className="rounded border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 px-1.5 py-px font-mono text-gray-600 dark:text-gray-300">
          {st.version}
        </span>
      )}
      {st.detail && st.tone !== "bad" && <span className="text-gray-500 dark:text-gray-400">{st.detail}</span>}
    </div>
  );
}

/**
 * Deployments: where the frontend, backend and database are hosted, with a
 * link to each host's deploys. This dialog is only ever open to a Super Admin,
 * so the links are editable here; the server checks the role again on save.
 */
export function DeploymentsTab() {
  const { info, editing, draft, setDraft, busy, error, startEdit, cancel, save } = useDeployments();
  const button =
    "inline-flex items-center gap-1.5 rounded-md border border-gray-300 dark:border-gray-600 px-3 py-1.5 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:cursor-not-allowed disabled:opacity-50";

  // Above the loading/error state, so a failed check can be retried from here.
  const refresh = (
    <div className="flex items-center justify-end gap-2">
      {info.loadedAt && (
        <span className="text-xs text-gray-500 dark:text-gray-400">
          Checked {new Date(info.loadedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
        </span>
      )}
      <button type="button" className={button} onClick={info.reload} disabled={info.loading} title="Check each host's live status and version again">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M21 12a9 9 0 1 1-2.6-6.4" />
          <path d="M21 4v5h-5" />
        </svg>
        {info.loading ? "Refreshing…" : "Refresh"}
      </button>
    </div>
  );

  const state = feedState(info);
  if (state) {
    return (
      <div className="space-y-3">
        {refresh}
        {state}
      </div>
    );
  }
  const { deployments, editable } = info.data;

  return (
    <div className="space-y-3">
      {refresh}
      {!editable && (
        <p role="alert" className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-900/30 dark:text-amber-300">
          These links cannot be changed until the server has a database (DATABASE_URL).
        </p>
      )}
      <SettingsGroup>
        {DEPLOY_PARTS.map((p) => {
          const d = deployments[p.id];
          return (
            <div key={p.id} className="flex flex-wrap items-center gap-4 px-4 py-4">
              <div
                aria-hidden="true"
                className="grid h-10 w-10 flex-shrink-0 place-items-center rounded-lg border text-xs font-extrabold tracking-wide"
                style={{
                  color: p.color,
                  background: `color-mix(in srgb, ${p.color} 14%, transparent)`,
                  borderColor: `color-mix(in srgb, ${p.color} 35%, transparent)`,
                }}
              >
                {p.tier}
              </div>
              <div className="min-w-[260px] flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-gray-900 dark:text-gray-100">
                  {p.host}
                  <span className="rounded-full border border-gray-300 dark:border-gray-600 px-2 py-px text-[10px] font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                    {p.layer}
                  </span>
                  {d.custom && (
                    <span className="rounded-full border border-sky-300 dark:border-sky-700 px-2 py-px text-[10px] font-bold uppercase tracking-wide text-sky-700 dark:text-sky-300">
                      Custom link
                    </span>
                  )}
                </div>
                <div className="text-xs text-gray-500 dark:text-gray-400">{p.hint}</div>
                {editing === p.id ? (
                  <form
                    className="flex flex-wrap gap-2 pt-1"
                    onSubmit={(e) => {
                      e.preventDefault();
                      save(p.id, draft.trim());
                    }}
                  >
                    <input
                      autoFocus
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      onKeyDown={(e) => e.key === "Escape" && cancel()}
                      placeholder="https://"
                      spellCheck={false}
                      aria-label={`${p.host} deploy dashboard link`}
                      className="min-w-[280px] flex-1 rounded-md border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 px-2.5 py-1.5 font-mono text-xs text-gray-800 dark:text-gray-100"
                    />
                    <button type="submit" disabled={busy} className="rounded-md bg-sky-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-800 disabled:opacity-50">
                      {busy ? "Saving…" : "Save"}
                    </button>
                    <button type="button" onClick={cancel} className={button}>
                      Cancel
                    </button>
                  </form>
                ) : (
                  <div
                    title={d.url}
                    className="truncate rounded-md border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 px-2 py-1 font-mono text-[11.5px] text-gray-600 dark:text-gray-300"
                  >
                    {d.url}
                  </div>
                )}
              </div>
              {editing !== p.id && (
                <div className="flex flex-shrink-0 flex-col items-end gap-2">
                <StatusLine status={deployStatus(p.id, info.data)} />
                <div className="flex items-center gap-2">
                  {editable && d.custom && (
                    <button type="button" disabled={busy} onClick={() => save(p.id, "")} title="Go back to the built-in link" className={button}>
                      Reset
                    </button>
                  )}
                  {editable && (
                    <button type="button" onClick={() => startEdit(p.id, d.url)} className={button}>
                      Edit
                    </button>
                  )}
                  <a href={d.url} target="_blank" rel="noopener noreferrer" title={`Open the ${p.host} deploys in a new tab`} className={button}>
                    View deploys ↗
                  </a>
                </div>
                </div>
              )}
            </div>
          );
        })}
      </SettingsGroup>
      {error && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{error}</p>}
    </div>
  );
}
