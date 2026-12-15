import React, { useState } from "react";
import { getConnectors, removeConnector, setDefaultAi, testConnector } from "./api/connectors";
import ConnectorIcon from "./ConnectorIcon";
import { useLoaded } from "./settingsFeeds";
import { useConnectorForm } from "./useConnectorForm";
import { GroupRow, Pill, SettingsGroup } from "./SuperAdminSystemTabs";

/**
 * Settings → Connectors → Connected apps: connect Claude, Qase, Google Sheets,
 * Jira, Slack, GitHub or TestRail from a catalog, test the credentials, edit or
 * disconnect.
 *
 * Three views in one place (list, pick an app, the app's form) rather than a
 * second dialog on top of Settings, which already is one.
 */

const btn =
  "rounded-md border border-gray-300 dark:border-gray-600 px-3 py-1.5 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:cursor-not-allowed disabled:opacity-50";
const primary =
  "rounded-md bg-green-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50";
const input =
  "w-full rounded-md border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 px-2.5 py-1.5 text-sm text-gray-900 dark:text-gray-100 placeholder-gray-400 focus:border-green-500 focus:outline-none";

/** The outcome of a connection test, in a line. */
function TestResult({ result }) {
  if (!result) return null;
  return (
    <p role="status" className={"text-xs font-medium " + (result.ok ? "text-green-700 dark:text-green-400" : "text-red-700 dark:text-red-400")}>
      {result.ok ? "✓ " : "✕ "}
      {result.detail}
    </p>
  );
}

/**
 * The form for one app: its catalog fields, with secrets that are already
 * stored shown as such and kept when left blank.
 */
function ConnectorForm({ entry, connection, onCancel, onSaved }) {
  const { busy, result, error, run, inputProps } = useConnectorForm(entry, connection, onSaved);

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        run("save");
      }}
    >
      <div>
        <div className="text-base font-semibold text-gray-900 dark:text-gray-100">
          {connection ? `Edit ${entry.name}` : `Connect ${entry.name}`}
        </div>
        <p className="text-xs text-gray-500 dark:text-gray-400">{entry.description}</p>
      </div>
      <SettingsGroup>
        <div className="space-y-4 px-4 py-4">
          {entry.fields.map((f) => (
            <label key={f.key} className="block space-y-1">
              <span className="text-xs font-semibold text-gray-700 dark:text-gray-200">
                {f.label}
                {!f.required && <span className="font-normal text-gray-400"> (optional)</span>}
              </span>
              <input className={input} {...inputProps(f)} />
              {f.help && <span className="block text-xs text-gray-500 dark:text-gray-400">{f.help}</span>}
            </label>
          ))}
        </div>
      </SettingsGroup>
      <div className="flex flex-wrap items-center gap-2">
        <div className="mr-auto min-w-0">
          <TestResult result={result} />
          {error && <p role="alert" className="text-xs font-medium text-red-700 dark:text-red-400">{error}</p>}
        </div>
        <button type="button" className={btn} onClick={onCancel} disabled={!!busy}>
          Cancel
        </button>
        <button type="button" className={btn} onClick={() => run("test")} disabled={!!busy}>
          {busy === "test" ? "Testing…" : "Test connection"}
        </button>
        <button type="submit" className={primary} disabled={!!busy}>
          {busy === "save" ? "Saving…" : connection ? "Save changes" : "Connect"}
        </button>
      </div>
    </form>
  );
}

/** One connected app's row: what it points at, its last test, and its actions. */
function ConnectionRow({ entry, connection, onEdit, onChanged }) {
  const [busy, setBusy] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState(null);
  const summary = Object.values(connection.values).filter(Boolean).join(" · ");
  const last = connection.lastTest;

  const act = async (kind) => {
    setBusy(kind);
    setError(null);
    try {
      if (kind === "test") await testConnector(entry.id);
      else await removeConnector(entry.id);
      onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      // The row survives a test (it only re-reads), so the buttons must come back.
      setBusy(null);
    }
  };

  return (
    <GroupRow
      name={
        <span className="inline-flex flex-wrap items-center gap-2">
          <ConnectorIcon id={entry.id} name={entry.name} size={22} />
          {entry.name}
          <span className="font-normal text-gray-400">· {entry.category}</span>
          {last ? <Pill ok={last.ok}>{last.ok ? "Working" : "Failing"}</Pill> : <Pill ok={false}>Not tested</Pill>}
        </span>
      }
      hint={
        <>
          {summary && <span className="break-all font-mono">{summary}</span>}
          {summary && <br />}
          {last ? last.detail : "Run Test to check the credentials."}
          {connection.connectedBy && <> · by {connection.connectedBy}</>}
          {error && <span className="block text-red-700 dark:text-red-400">{error}</span>}
        </>
      }
    >
      {confirming ? (
        <div className="flex items-center gap-2">
          <span className="text-xs text-gray-600 dark:text-gray-300">Disconnect and delete its credentials?</span>
          <button type="button" className={btn} onClick={() => setConfirming(false)} disabled={!!busy}>
            Keep
          </button>
          <button type="button" className={btn + " text-red-700 dark:text-red-400"} onClick={() => act("remove")} disabled={!!busy}>
            {busy === "remove" ? "Disconnecting…" : "Disconnect"}
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <button type="button" className={btn} onClick={() => act("test")} disabled={!!busy}>
            {busy === "test" ? "Testing…" : "Test"}
          </button>
          <button type="button" className={btn} onClick={onEdit} disabled={!!busy}>
            Edit
          </button>
          <button type="button" className={btn + " text-red-700 dark:text-red-400"} onClick={() => setConfirming(true)} disabled={!!busy}>
            Disconnect
          </button>
        </div>
      )}
    </GroupRow>
  );
}

/**
 * "Default AI for writing tests": which connected AI writes tests (Automate,
 * story to test) for anyone without their own or team Claude key. Only AIs the
 * server can call are offered; "Automatic" uses the first connected one.
 */
function DefaultAiPicker({ catalog, ai, onChanged }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const nameOf = (id) => (catalog.find((c) => c.id === id) || { name: id }).name;

  const choose = async (value) => {
    setBusy(true);
    setError(null);
    try {
      await setDefaultAi(value || null);
      onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <SettingsGroup>
      <GroupRow
        name={
          <span className="inline-flex items-center gap-2">
            {ai.defaultProvider && <ConnectorIcon id={ai.defaultProvider} size={22} />}
            Default AI for writing tests
          </span>
        }
        hint={
          <>
            {ai.ready.length
              ? "Used by Automate and story-to-test for everyone. A user's own or team Claude key still comes first."
              : "Connect an AI below (Gemini and Groq have free keys) to choose it here."}
            {error && <span className="block text-red-700 dark:text-red-400">{error}</span>}
          </>
        }
      >
        <select
          className="rounded-md border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-2 py-1.5 text-sm text-gray-900 dark:text-gray-100"
          value={ai.defaultProvider || ""}
          disabled={busy || !ai.ready.length}
          onChange={(e) => choose(e.target.value)}
          aria-label="Default AI for writing tests"
        >
          <option value="">{ai.ready.length ? `Automatic (${nameOf(ai.ready[0])})` : "None connected"}</option>
          {ai.ready.map((id) => (
            <option key={id} value={id}>
              {nameOf(id)}
            </option>
          ))}
        </select>
      </GroupRow>
    </SettingsGroup>
  );
}

/** The Connected apps section: the list, the catalog picker, or one app's form. */
export default function ConnectedApps() {
  const feed = useLoaded(getConnectors);
  const [view, setView] = useState({ kind: "list" }); // list | pick | {kind: "form", id}

  if (feed.error) return <p role="alert" className="text-sm text-red-700 dark:text-red-400">{feed.error}</p>;
  if (!feed.data) return <p className="text-sm text-gray-500 dark:text-gray-400">Loading…</p>;

  const { catalog, connections, encryptionReady } = feed.data;
  const entryOf = (id) => catalog.find((c) => c.id === id);
  const connectionOf = (id) => connections.find((c) => c.id === id) || null;
  const backToList = () => {
    setView({ kind: "list" });
    feed.reload();
  };

  if (view.kind === "form") {
    return (
      <ConnectorForm
        entry={entryOf(view.id)}
        connection={connectionOf(view.id)}
        onCancel={() => setView({ kind: "list" })}
        onSaved={backToList}
      />
    );
  }

  if (view.kind === "pick") {
    return (
      <div className="space-y-4">
        <div className="flex items-center">
          <div className="flex-1 text-base font-semibold text-gray-900 dark:text-gray-100">Add an MCP server</div>
          <button type="button" className={btn} onClick={() => setView({ kind: "list" })}>
            Cancel
          </button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {catalog.map((c) => {
            const connected = !!connectionOf(c.id);
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setView({ kind: "form", id: c.id })}
                className="rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-4 text-left transition hover:border-green-500"
              >
                <div className="flex items-start gap-3">
                  <span className="text-gray-900 dark:text-gray-100">
                    <ConnectorIcon id={c.id} name={c.name} size={36} />
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-gray-900 dark:text-gray-100">{c.name}</span>
                      {connected && <Pill ok>Connected</Pill>}
                    </div>
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">{c.category}</div>
                    <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{c.description}</p>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <div className="flex-1">
          <div className="text-sm font-semibold text-gray-900 dark:text-gray-100">Connected apps</div>
          <p className="text-xs text-gray-500 dark:text-gray-400">Credentials are encrypted on the server and never shown again.</p>
        </div>
        <button
          type="button"
          className={primary}
          disabled={!encryptionReady}
          title={encryptionReady ? "Connect an outside service" : "Set CONNECTOR_SECRET_KEY on the server first"}
          onClick={() => setView({ kind: "pick" })}
        >
          + Add connector
        </button>
      </div>
      {!encryptionReady && (
        <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-900/30 dark:text-amber-300">
          Apps cannot be connected until the server has an encryption key. Set <code>CONNECTOR_SECRET_KEY</code> (a long random
          string, for example from <code>openssl rand -base64 32</code>) and restart the backend.
        </p>
      )}
      {feed.data.ai && <DefaultAiPicker catalog={catalog} ai={feed.data.ai} onChanged={feed.reload} />}
      {connections.length === 0 ? (
        <SettingsGroup>
          <p className="px-4 py-4 text-xs text-gray-500 dark:text-gray-400">No apps connected yet.</p>
        </SettingsGroup>
      ) : (
        <SettingsGroup>
          {connections.map((c) => (
            <ConnectionRow
              key={c.id}
              entry={entryOf(c.id)}
              connection={c}
              onEdit={() => setView({ kind: "form", id: c.id })}
              onChanged={feed.reload}
            />
          ))}
        </SettingsGroup>
      )}
    </div>
  );
}
