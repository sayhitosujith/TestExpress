import { useState } from "react";
import { EmptyNote, PageHeader, Pill, ago, button, card, input, muted, plural } from "./viewKit";

/** The verdicts a tester can record for a manual case, in button order. */
export const MANUAL_RESULTS = [
  { value: "passed", label: "Pass", done: "Passed", color: "var(--tr-pass)" },
  { value: "failed", label: "Fail", done: "Failed", color: "var(--tr-rec)" },
  { value: "blocked", label: "Blocked", done: "Blocked", color: "var(--tr-warn)" },
];

const resultOf = (value) => MANUAL_RESULTS.find((r) => r.value === value);

const FILTERS = [
  { value: "all", label: "All" },
  { value: "untested", label: "Untested" },
  ...MANUAL_RESULTS.map((r) => ({ value: r.value, label: r.done })),
];

/**
 * One manual case to execute: what to set up, the steps with their data and
 * expected results, and the verdict buttons with an optional note.
 */
function ManualCase({ c, result, onRecord }) {
  const [note, setNote] = useState(result ? result.note || "" : "");
  const done = result && resultOf(result.status);
  const record = (status) => onRecord(c.id, { status, note: note.trim() });

  return (
    <section style={{ ...card, display: "flex", flexDirection: "column", gap: 10, borderLeft: `3px solid ${done ? done.color : "var(--tr-border)"}` }} aria-label={`${c.key} ${c.title}`}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <span style={{ ...muted, fontFamily: "ui-monospace, Menlo, Consolas, monospace" }}>{c.key}</span>
        <span style={{ fontSize: 14, fontWeight: 800, color: "var(--tr-text)", flex: 1, minWidth: 200 }}>{c.title}</span>
        <Pill>{c.priority}</Pill>
        {done ? <Pill color={done.color}>{done.done}</Pill> : <Pill>Untested</Pill>}
      </div>
      {c.description && <div style={{ fontSize: 12.5, color: "var(--tr-text-2)" }}>{c.description}</div>}
      {c.preconditions && (
        <div style={{ fontSize: 12.5, color: "var(--tr-text-2)" }}>
          <b>Preconditions:</b> {c.preconditions}
        </div>
      )}
      {c.steps.length ? (
        <ol style={{ margin: 0, paddingLeft: 20, display: "flex", flexDirection: "column", gap: 6 }}>
          {c.steps.map((s, i) => (
            <li key={i} style={{ fontSize: 12.5, color: "var(--tr-text-2)" }}>
              <span style={{ color: "var(--tr-text)", fontWeight: 600 }}>{s.action || "—"}</span>
              {s.data && <span style={muted}> · data: {s.data}</span>}
              {s.expected && <div style={muted}>Expected: {s.expected}</div>}
            </li>
          ))}
        </ol>
      ) : (
        <div style={muted}>This case has no steps written. Add them on the Test Cases page.</div>
      )}
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <input
          style={{ ...input, flex: "1 1 260px" }}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Note (optional): what you saw, a bug id"
          aria-label={`Note for ${c.key}`}
        />
        {MANUAL_RESULTS.map((r) => {
          const active = result && result.status === r.value;
          return (
            <button
              key={r.value}
              type="button"
              aria-pressed={active}
              onClick={() => record(r.value)}
              style={{
                ...button,
                color: active ? "#fff" : r.color,
                background: active ? r.color : "var(--tr-panel)",
                borderColor: r.color,
              }}
            >
              {r.label}
            </button>
          );
        })}
        {result && (
          <button type="button" style={{ ...button, border: "none", background: "none" }} onClick={() => onRecord(c.id, null)}>
            Clear
          </button>
        )}
      </div>
      {result && (
        <div style={muted}>
          {done.done} {result.by ? `by ${result.by} ` : ""}
          {ago(result.at)}
          {result.note ? ` · ${result.note}` : ""}
        </div>
      )}
    </section>
  );
}

/**
 * Execute manually: walk a plan's manual cases one by one and record Pass,
 * Fail or Blocked for each, with a note. Verdicts are kept per cycle, so the
 * same case can fail in Cycle 1 and pass in the Cycle 2 retest, and per plan,
 * so it can pass in release 1.1 and be untested in 1.2.
 *
 * @param {object} props
 * @param {object} props.plan the plan being executed.
 * @param {{name: string, results: object}} props.cycle the cycle verdicts are recorded in.
 * @param {object[]} props.cases its manual cases (from planProgress().manual).
 * @param {(caseId: string, result: {status: string, note: string}|null) => void} props.onRecord
 *   records a verdict, or clears it with null.
 * @param {() => void} props.onBack returns to where execution was started.
 */
export default function PlanExecution({ plan, cycle, cases, onRecord, onBack }) {
  const [filter, setFilter] = useState("all");
  const results = cycle.results || {};
  const statusOf = (c) => (results[c.id] ? results[c.id].status : "untested");
  const shown = cases.filter((c) => filter === "all" || statusOf(c) === filter);
  const count = (value) => (value === "all" ? cases.length : cases.filter((c) => statusOf(c) === value).length);
  const tested = cases.length - count("untested");

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <PageHeader
        title={`Execute "${plan.name}" · ${cycle.name}`}
        subtitle={`${plan.key}${plan.version ? ` · ${plan.version}` : ""}${plan.sprint ? ` · ${plan.sprint}` : ""} · ${tested} of ${plural(cases.length, "manual case")} executed`}
      >
        <button type="button" style={button} onClick={onBack}>
          ← Back
        </button>
      </PageHeader>
      <div role="tablist" aria-label="Filter by result" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            role="tab"
            aria-selected={filter === f.value}
            onClick={() => setFilter(f.value)}
            style={{ ...button, padding: "4px 10px", fontWeight: filter === f.value ? 800 : 500, background: filter === f.value ? "var(--tr-hover-2)" : "var(--tr-panel)" }}
          >
            {f.label} <span style={muted}>{count(f.value)}</span>
          </button>
        ))}
      </div>
      {!cases.length ? (
        <EmptyNote>This plan has no manual cases. Add test cases to it from Open plan → Test cases; its automated tests run with ▶ Run.</EmptyNote>
      ) : !shown.length ? (
        <EmptyNote>No cases with this result.</EmptyNote>
      ) : (
        shown.map((c) => <ManualCase key={c.id} c={c} result={results[c.id] || null} onRecord={onRecord} />)
      )}
    </div>
  );
}
