// The behaviour behind a connector's Connect/Edit form, shared by the Super
// Admin dialog (Tailwind) and the Test Runner's Settings (inline styles). Each
// draws its own fields; the state, the test-versus-save calls and the rule for
// stored secrets live here once.
import { useState } from "react";
import { serverConnectors } from "./api/connectors";

/**
 * Form state for one catalog entry.
 *
 * @param {object} entry the catalog entry (id, name, fields).
 * @param {object|null} connection the stored connection, or null when connecting afresh.
 * @param {(connection: object) => void} onSaved called with the saved connection.
 * @param {import("./api/connectors").ConnectorApi} [api] which scope to save to: the
 *   server default unless given, or the account's own keys (myConnectors).
 * @returns {{busy: string|null, result: {ok: boolean, detail: string}|null, error: string|null,
 *   run: (kind: "test"|"save") => Promise<void>, inputProps: (field: object) => object}}
 *   inputProps gives an <input> its type, placeholder, value and onChange for a field.
 */
export function useConnectorForm(entry, connection, onSaved, api = serverConnectors) {
  const [values, setValues] = useState(() => ({ ...(connection ? connection.values : {}) }));
  const [busy, setBusy] = useState(null); // "test" | "save"
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  const setField = (key, value) => {
    setValues((v) => ({ ...v, [key]: value }));
    // A result describes the values it was run on; stale once they change.
    setResult(null);
  };

  const run = async (kind) => {
    setBusy(kind);
    setError(null);
    setResult(null);
    try {
      if (kind === "test") setResult(await api.test(entry.id, values));
      else onSaved(await api.save(entry.id, values));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(null);
    }
  };

  // Secrets are never sent back, so a stored one shows as a placeholder and a
  // blank field keeps it (the server applies the same rule).
  const inputProps = (f) => ({
    type: f.type === "secret" ? "password" : f.type === "url" ? "url" : "text",
    autoComplete: f.type === "secret" ? "new-password" : "off",
    placeholder:
      f.type === "secret" && connection && connection.secretsSet[f.key]
        ? "•••••••• saved. Leave blank to keep it."
        : f.placeholder || "",
    value: values[f.key] || "",
    onChange: (e) => setField(f.key, e.target.value),
  });

  return { busy, result, error, run, inputProps };
}
