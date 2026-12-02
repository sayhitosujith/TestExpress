import { useEffect, useState } from "react";
import { getQaseProjects, getQaseSuites, importFromQase, qaseError } from "../api/qase";
import { button, input, muted, primaryButton } from "./viewKit";

/**
 * Test Cases → Import from Qase: pick a Qase project (and optionally one suite)
 * and fetch its cases. The caller merges them; this dialog only chooses and fetches.
 *
 * @param {object} props
 * @param {(data: {project: object, suites: object[], cases: object[], total: number, truncated: boolean}) => void} props.onImported
 *   called with what /api/qase/import returned.
 * @param {() => void} props.onClose
 */
export default function QaseImportDialog({ onImported, onClose }) {
  const [projects, setProjects] = useState(null);
  const [suites, setSuites] = useState([]);
  const [code, setCode] = useState("");
  const [suiteId, setSuiteId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    getQaseProjects()
      .then((list) => {
        setProjects(list);
        if (list.length === 1) setCode(list[0].code);
      })
      .catch((err) => setError(qaseError(err)));
  }, []);

  useEffect(() => {
    setSuiteId("");
    setSuites([]);
    if (!code) return;
    let live = true;
    getQaseSuites(code)
      .then((list) => live && setSuites(list))
      .catch((err) => live && setError(qaseError(err)));
    return () => {
      live = false;
    };
  }, [code]);

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      onImported(await importFromQase(code, suiteId));
    } catch (err) {
      setError(qaseError(err));
      setBusy(false);
    }
  };

  const label = { fontSize: 12, fontWeight: 600, color: "var(--tr-text-2)" };
  return (
    <div
      onClick={(e) => e.target === e.currentTarget && !busy && onClose()}
      style={{ position: "fixed", inset: 0, zIndex: 110, background: "rgba(2,6,23,0.55)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Import from Qase"
        style={{ width: 480, maxWidth: "96vw", display: "flex", flexDirection: "column", gap: 14, padding: 20, background: "var(--tr-bg)", border: "1px solid var(--tr-border-strong)", borderRadius: 14, boxShadow: "0 30px 80px rgba(0,0,0,0.45)" }}
      >
        <div>
          <div style={{ fontSize: 16, fontWeight: 800, color: "var(--tr-text)" }}>Import from Qase</div>
          <div style={{ ...muted, fontSize: 12, marginTop: 4, lineHeight: 1.5 }}>
            Suites become folders. Cases imported before are updated from Qase, not duplicated; their links to recorded tests and
            review status are kept.
          </div>
        </div>

        <label style={{ display: "flex", flexDirection: "column", gap: 5 }}>
          <span style={label}>Project</span>
          <select style={input} value={code} onChange={(e) => setCode(e.target.value)} disabled={!projects || busy}>
            <option value="">{projects ? "Choose a project" : "Loading projects…"}</option>
            {(projects || []).map((p) => (
              <option key={p.code} value={p.code}>
                {p.title} ({p.code})
              </option>
            ))}
          </select>
        </label>

        <label style={{ display: "flex", flexDirection: "column", gap: 5 }}>
          <span style={label}>Suite</span>
          <select style={input} value={suiteId} onChange={(e) => setSuiteId(e.target.value)} disabled={!code || busy}>
            <option value="">All suites</option>
            {suites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
                {s.casesCount ? ` (${s.casesCount})` : ""}
              </option>
            ))}
          </select>
        </label>

        {error && (
          <div role="alert" style={{ fontSize: 12.5, fontWeight: 600, color: "var(--tr-rec)" }}>
            {error}
          </div>
        )}

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
          <button type="button" style={button} onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="button" style={{ ...primaryButton, opacity: code && !busy ? 1 : 0.5 }} onClick={run} disabled={!code || busy}>
            {busy ? "Importing…" : "Import"}
          </button>
        </div>
      </div>
    </div>
  );
}
