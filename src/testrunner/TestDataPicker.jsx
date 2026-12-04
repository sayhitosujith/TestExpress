import { useMemo, useState } from "react";
import { DYNAMIC_TOKENS, MASK, isDynamic, normKey, setFor, varsOf } from "./testdata";
import { button, input, muted } from "./viewKit";

// Mapping a written case's test data to Test Data (the TDM): a step's data
// becomes a {{key}} reference, the same syntax recorded tests use and
// playback resolves, so a case and the test automated from it share one value.
// No value is ever shown here, secret or not: a case is read by everyone who
// can open it, and the reference and its set are all a reader needs. Values
// are seen and edited in Test Data only.

const REF = /\{\{\s*([$a-zA-Z0-9_.\- ]+?)\s*\}\}/g;

/** The {{keys}} a text refers to, in order, without repeats. */
const refsIn = (text) => [...new Set([...String(text || "").matchAll(REF)].map((m) => m[1].trim()))];

/**
 * Where a step's test data comes from, one line per reference: the live data
 * set that holds it (never the value), "generated at run time", or a warning
 * that the live set has no such key. Nothing when there is no reference.
 *
 * @param {object} props
 * @param {string} props.value the step's test data text.
 * @param {{sets: object[], activeId: string|null}} props.testData
 */
export function DataRefPreview({ value, testData }) {
  const refs = refsIn(value);
  if (!refs.length) return null;
  const live = setFor(testData, {});
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 2, marginTop: 4 }}>
      {refs.map((key) => {
        if (isDynamic(key)) return <span key={key} style={muted}>🗄 {key}: generated at run time</span>;
        const found = varsOf(live).find((v) => v.key === normKey(key));
        return found ? (
          <span key={key} style={muted}>
            🗄 {`{{${key}}}`} <span style={{ opacity: 0.7 }}>· {MASK} · from {live.name}</span>
          </span>
        ) : (
          <span key={key} style={{ ...muted, color: "var(--tr-warn)" }}>
            ⚠ {key} is not in {live ? `the live set “${live.name}”` : "any data set"}
          </span>
        );
      })}
    </div>
  );
}

/**
 * The list a step's test data is mapped from: every data set's values, then
 * the generated ones. Picking one hands back its {{reference}}.
 *
 * Shown inline under the step rather than as a floating menu: the steps table
 * clips its overflow, and a menu cut off at the table edge is worse than a
 * taller row.
 *
 * @param {object} props
 * @param {{sets: object[], activeId: string|null}} props.testData
 * @param {(ref: string) => void} props.onPick called with e.g. "{{password}}".
 * @param {() => void} props.onClose
 */
export default function TestDataPicker({ testData, onPick, onClose }) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const matches = (...texts) => !q || texts.some((t) => String(t || "").toLowerCase().includes(q));

  // One row per key: the same key in several sets is one reference, resolved
  // from whichever set is live, so it is listed once with every set it is in.
  const values = useMemo(() => {
    const byKey = new Map();
    testData.sets.forEach((set) =>
      varsOf(set).forEach((v) => {
        const row = byKey.get(v.key) || { key: v.key, sets: [], secret: v.secret };
        row.sets.push(set.name);
        byKey.set(v.key, row);
      }),
    );
    return [...byKey.values()].sort((a, b) => a.key.localeCompare(b.key));
  }, [testData]);

  // Searched by key and set only: matching on values would reveal them one keystroke at a time.
  const shownValues = values.filter((v) => matches(v.key, v.sets.join(" ")));
  const shownTokens = DYNAMIC_TOKENS.filter((t) => matches(t.token, t.label, t.hint));
  const row = { display: "flex", alignItems: "baseline", gap: 8, width: "100%", textAlign: "left", padding: "6px 10px", border: "none", borderTop: "1px solid var(--tr-border)", background: "transparent", cursor: "pointer", color: "var(--tr-text)", font: "inherit" };
  const mono = { fontFamily: "ui-monospace, Menlo, Consolas, monospace", fontSize: 12, fontWeight: 700 };

  return (
    <div style={{ border: "1px solid var(--tr-accent-line, var(--tr-border-strong))", borderRadius: 10, background: "var(--tr-bg)", overflow: "hidden" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, padding: 8 }}>
        <input autoFocus style={{ ...input, flex: 1 }} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search test data by key or set" aria-label="Search test data" />
        <button type="button" style={button} onClick={onClose}>
          Close
        </button>
      </div>
      <div style={{ maxHeight: 240, overflowY: "auto" }}>
        {!values.length && (
          <div style={{ ...muted, padding: "8px 10px", borderTop: "1px solid var(--tr-border)" }}>
            No test data yet. Add values (mark passwords as secret) in Test Management → Test Data, then map them here.
          </div>
        )}
        {shownValues.map((v) => (
          <button key={v.key} type="button" style={row} onClick={() => onPick(`{{${v.key}}}`)}>
            <span style={mono}>{`{{${v.key}}}`}</span>
            <span style={{ ...muted, flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {v.secret ? `🔒 ${MASK}` : MASK}
            </span>
            <span style={muted}>{v.sets.join(", ")}</span>
          </button>
        ))}
        {shownTokens.length > 0 && (
          <div style={{ ...muted, fontWeight: 700, textTransform: "uppercase", padding: "8px 10px 4px", borderTop: "1px solid var(--tr-border)" }}>Generated each run</div>
        )}
        {shownTokens.map((t) => (
          <button key={t.token} type="button" style={row} onClick={() => onPick(t.ref)} title={t.hint}>
            <span style={mono}>{t.ref}</span>
            <span style={{ ...muted, flex: 1 }}>{t.label}</span>
          </button>
        ))}
        {q && !shownValues.length && !shownTokens.length && <div style={{ ...muted, padding: "8px 10px", borderTop: "1px solid var(--tr-border)" }}>Nothing matches “{query}”.</div>}
      </div>
    </div>
  );
}
