import { useEffect, useState } from "react";
import { startPageOf } from "../api/storyTest";
import { PRIORITIES, REVIEWS, SOURCES, STATUSES, TYPES, optionOf } from "./testCases";
import { loadTestData } from "./store";
import TestDataPicker, { DataRefPreview } from "./TestDataPicker";
import { Pill, button, cardTitle, input, muted, primaryButton } from "./viewKit";

/**
 * Viewing, creating or editing one written test case, in a dialog over the
 * Test Cases table.
 *
 * One component for all three because they show the same fields: view is the
 * form read-only, and Edit flips it in place rather than opening a second
 * dialog.
 *
 * @param {object} props
 * @param {object|null} props.value the case to show, or null for a new one.
 * @param {"view"|"edit"} props.mode how it opens.
 * @param {{id: string, name: string}[]} props.folders the folders a case can be filed in.
 * @param {object[]} props.tests recorded tests a case can be linked to.
 * @param {{value: string, label: string}[]} props.people who a case can be assigned to (value is an email).
 * @param {(fields: object) => void} props.onSave saves the edited fields.
 * @param {(test: object) => void} props.onOpenTest opens a linked recorded test.
 * @param {() => void} props.onClose dismisses the dialog.
 */
export default function CaseDialog({ value, mode: initialMode, folders, tests, people, onSave, onOpenTest, onClose }) {
  const [mode, setMode] = useState(value ? initialMode : "edit");
  // The form's starting point, reused by Cancel so an abandoned edit is
  // thrown away rather than left showing as if it were saved.
  const initial = () => ({
    title: "",
    description: "",
    preconditions: "",
    url: "",
    priority: "medium",
    type: "functional",
    status: "draft",
    review: "none",
    folderId: null,
    linkedTestId: null,
    assignee: null,
    steps: [{ action: "", expected: "", data: "" }],
    ...(value || {}),
    tags: value ? value.tags.join(", ") : "",
  });
  const [draft, setDraft] = useState(initial);
  const [problem, setProblem] = useState(null);
  // Read once: the data sets do not change while a case is open, and the
  // picker and the previews must agree on what they show.
  const [testData] = useState(loadTestData);
  const [mappingStep, setMappingStep] = useState(null); // index of the step whose data is being mapped
  const editing = mode === "edit";

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const set = (field) => (e) => setDraft((d) => ({ ...d, [field]: e.target.value || (field.endsWith("Id") || field === "assignee" ? null : "") }));
  const setStep = (i, field, v) => setDraft((d) => ({ ...d, steps: d.steps.map((s, k) => (k === i ? { ...s, [field]: v } : s)) }));
  // Swaps step i with its neighbour (dir -1 up, +1 down). The data picker is
  // closed because it is tied to a row index, which now holds another step.
  const moveStep = (i, dir) => {
    setMappingStep(null);
    setDraft((d) => {
      const j = i + dir;
      if (j < 0 || j >= d.steps.length) return d;
      const steps = [...d.steps];
      [steps[i], steps[j]] = [steps[j], steps[i]];
      return { ...d, steps };
    });
  };
  const linked = tests.find((t) => t.id === draft.linkedTestId) || null;
  const startPage = startPageOf(draft.url, window.location.origin);
  const badUrl = !!(draft.url || "").trim() && !startPage;

  const save = () => {
    if (!draft.title.trim()) return setProblem("A test case needs a title.");
    if (badUrl) return setProblem("The URL is not a web address. Use e.g. https://www.naukri.com/ or /login.");
    onSave({
      ...draft,
      title: draft.title.trim(),
      url: (draft.url || "").trim(),
      tags: draft.tags.split(",").map((t) => t.trim()).filter(Boolean),
      steps: draft.steps.filter((s) => s.action.trim() || s.expected.trim() || s.data.trim()),
    });
  };

  const select = (field, options, label) => (
    <label style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
      <span style={labelStyle}>{label}</span>
      {editing ? (
        <select style={input} value={draft[field]} onChange={set(field)}>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      ) : (
        <span>
          <Pill color={optionOf(options, draft[field]).color}>{optionOf(options, draft[field]).label}</Pill>
        </span>
      )}
    </label>
  );
  const text = (field, label, rows) => (
    <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <span style={labelStyle}>{label}</span>
      {editing ? (
        rows ? (
          <textarea style={{ ...input, resize: "vertical" }} rows={rows} value={draft[field]} onChange={set(field)} />
        ) : (
          <input style={input} value={draft[field]} onChange={set(field)} />
        )
      ) : (
        <span style={{ fontSize: 13, color: draft[field] ? "var(--tr-text-2)" : "var(--tr-muted)", whiteSpace: "pre-wrap" }}>
          {draft[field] || "—"}
        </span>
      )}
    </label>
  );

  return (
    <div
      onClick={(e) => e.target === e.currentTarget && onClose()}
      style={{ position: "fixed", inset: 0, zIndex: 110, background: "rgba(2,6,23,0.55)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={value ? `Test case ${value.key}` : "New test case"}
        style={{ width: 860, maxWidth: "96vw", maxHeight: "90vh", display: "flex", flexDirection: "column", background: "var(--tr-bg)", border: "1px solid var(--tr-border-strong)", borderRadius: 14, overflow: "hidden", boxShadow: "0 30px 80px rgba(0,0,0,0.45)" }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "14px 20px", background: "var(--tr-panel)", borderBottom: "1px solid var(--tr-border)" }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ ...muted, fontFamily: "ui-monospace, Menlo, Consolas, monospace" }}>
              {value ? value.key : "New test case"}
              {value && ` · ${optionOf(SOURCES, value.source).label}`}
            </div>
            {editing ? (
              <input
                autoFocus
                style={{ ...input, width: "100%", fontSize: 15, fontWeight: 700, marginTop: 4 }}
                placeholder="What does this case check?"
                value={draft.title}
                onChange={set("title")}
                aria-label="Title"
              />
            ) : (
              <div style={{ fontSize: 16, fontWeight: 800, color: "var(--tr-text)", marginTop: 2 }}>{draft.title}</div>
            )}
          </div>
          {!editing && (
            <button type="button" style={button} onClick={() => setMode("edit")}>
              Edit
            </button>
          )}
          <button type="button" style={button} onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>

        <div style={{ overflowY: "auto", padding: 20, display: "flex", flexDirection: "column", gap: 16 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12 }}>
            {select("priority", PRIORITIES, "Priority")}
            {select("type", TYPES, "Type")}
            {select("status", STATUSES, "Status")}
            {select("review", REVIEWS, "Review")}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 12 }}>
            <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span style={labelStyle}>Folder</span>
              {editing ? (
                <select style={input} value={draft.folderId || ""} onChange={set("folderId")}>
                  <option value="">No folder</option>
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              ) : (
                <span style={{ fontSize: 13, color: "var(--tr-text-2)" }}>{(folders.find((f) => f.id === draft.folderId) || { name: "No folder" }).name}</span>
              )}
            </label>
            <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span style={labelStyle}>Automated by</span>
              {editing ? (
                <select style={input} value={draft.linkedTestId || ""} onChange={set("linkedTestId")}>
                  <option value="">Nothing yet (manual)</option>
                  {/* This lists recorded tests, not people: say so when there are none, or the empty list reads as broken. */}
                  {!tests.length && (
                    <option value="" disabled>
                      No recorded tests yet: record one with AI Recorder to link it here
                    </option>
                  )}
                  {tests.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              ) : linked ? (
                <button type="button" onClick={() => onOpenTest(linked)} style={{ ...button, alignSelf: "flex-start" }} title="Open the recorded test">
                  ▶ {linked.name}
                </button>
              ) : (
                <span style={{ fontSize: 13, color: "var(--tr-muted)" }}>Manual: no recorded test linked</span>
              )}
            </label>
            <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span style={labelStyle}>Assigned to</span>
              {editing ? (
                <select style={input} value={draft.assignee || ""} onChange={set("assignee")}>
                  <option value="">Unassigned</option>
                  {(people || []).map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </select>
              ) : (
                <span style={{ fontSize: 13, color: draft.assignee ? "var(--tr-text-2)" : "var(--tr-muted)" }}>
                  {draft.assignee ? ((people || []).find((p) => p.value === draft.assignee) || { label: draft.assignee }).label : "Unassigned"}
                </span>
              )}
            </label>
          </div>
          {editing ? (
            <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span style={labelStyle}>Tags</span>
              <input style={input} placeholder="smoke, checkout" value={draft.tags} onChange={set("tags")} />
            </label>
          ) : (
            draft.tags && (
              <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                {draft.tags.split(",").map((t) => t.trim()).filter(Boolean).map((t) => (
                  <Pill key={t}>{t}</Pill>
                ))}
              </div>
            )
          )}
          {text("description", "Description", 2)}
          {text("preconditions", "Preconditions", 2)}
          <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <span style={labelStyle}>URL</span>
            {editing ? (
              <>
                <input style={input} type="text" inputMode="url" placeholder="https://www.naukri.com/ or /login" value={draft.url || ""} onChange={set("url")} aria-invalid={badUrl} />
                <span style={badUrl ? { ...muted, color: "var(--tr-warn)" } : muted}>
                  {badUrl ? "⚠ Not a web address." : "Run opens the browser here; Automate starts the written test here."}
                </span>
              </>
            ) : startPage ? (
              <a href={startPage.startUrl} target="_blank" rel="noopener noreferrer" style={{ fontSize: 13, color: "var(--tr-accent)", wordBreak: "break-all" }}>
                {draft.url}
              </a>
            ) : (
              <span style={{ fontSize: 13, color: "var(--tr-muted)" }}>—</span>
            )}
          </label>

          <div>
            <div style={{ ...cardTitle, marginBottom: 8 }}>Steps</div>
            <div style={{ border: "1px solid var(--tr-border)", borderRadius: 10, overflow: "hidden", background: "var(--tr-panel)" }}>
              {/* tr-step* classes: below 600px each step stacks into a card (see
                  the phone rules in TestRunner.jsx's stylesheet), because four
                  columns left each field a few words wide on a phone. */}
              <div className="tr-stephead" style={{ display: "grid", gridTemplateColumns: stepCols(editing), gap: 8, padding: "8px 10px", ...muted, fontWeight: 600, textTransform: "uppercase" }}>
                <span>#</span>
                <span>Action</span>
                <span>Expected result</span>
                <span>Test data</span>
                {editing && <span />}
              </div>
              {draft.steps.map((s, i) => (
                <div key={i} className="tr-steprow" style={{ display: "grid", gridTemplateColumns: stepCols(editing), gap: 8, padding: "8px 10px", borderTop: "1px solid var(--tr-border)", alignItems: "start" }}>
                  {editing ? (
                    <div className="tr-stepnum" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }}>
                      <button type="button" style={moveBtn(i > 0)} disabled={i === 0} onClick={() => moveStep(i, -1)} title="Move up" aria-label={`Move step ${i + 1} up`}>
                        ▲
                      </button>
                      <span style={muted}>{i + 1}</span>
                      <button type="button" style={moveBtn(i < draft.steps.length - 1)} disabled={i === draft.steps.length - 1} onClick={() => moveStep(i, 1)} title="Move down" aria-label={`Move step ${i + 1} down`}>
                        ▼
                      </button>
                    </div>
                  ) : (
                    <span className="tr-stepnum" style={muted}>{i + 1}</span>
                  )}
                  {["action", "expected", "data"].map((f) => {
                    const cls = `tr-stepfield tr-sf-${f}`;
                    const field = editing ? (
                      <textarea key={f} className={f === "data" ? undefined : cls} rows={1} style={{ ...input, resize: "vertical" }} value={s[f]} placeholder={STEP_LABEL[f]} onChange={(e) => setStep(i, f, e.target.value)} aria-label={`Step ${i + 1} ${f}`} />
                    ) : (
                      <span key={f} className={f === "data" ? undefined : cls} style={{ fontSize: 12.5, color: s[f] ? "var(--tr-text-2)" : "var(--tr-muted)", whiteSpace: "pre-wrap" }}>
                        {s[f] || "—"}
                      </span>
                    );
                    if (f !== "data") return field;
                    return (
                      <div key={f} className={cls} style={{ minWidth: 0 }}>
                        {field}
                        <DataRefPreview value={s.data} testData={testData} />
                        {editing && (
                          <button
                            type="button"
                            style={{ ...button, padding: "2px 8px", fontSize: 11.5, marginTop: 4 }}
                            onClick={() => setMappingStep(mappingStep === i ? null : i)}
                            title="Use a value from Test Data instead of typing it here"
                          >
                            🗄 Map from Test Data
                          </button>
                        )}
                      </div>
                    );
                  })}
                  {editing && (
                    <button
                      type="button"
                      className="tr-stepdel"
                      style={{ ...button, padding: "6px 9px" }}
                      onClick={() => {
                        setMappingStep(null);
                        setDraft((d) => ({ ...d, steps: d.steps.filter((_, k) => k !== i) }));
                      }}
                      aria-label={`Remove step ${i + 1}`}
                    >
                      ✕
                    </button>
                  )}
                  {editing && mappingStep === i && (
                    <div style={{ gridColumn: "1 / -1" }}>
                      <TestDataPicker
                        testData={testData}
                        onPick={(ref) => {
                          setStep(i, "data", ref);
                          setMappingStep(null);
                        }}
                        onClose={() => setMappingStep(null)}
                      />
                    </div>
                  )}
                </div>
              ))}
              {!draft.steps.length && <div style={{ ...muted, padding: 12, borderTop: "1px solid var(--tr-border)" }}>No steps.</div>}
            </div>
            {editing && (
              <button type="button" style={{ ...button, marginTop: 8 }} onClick={() => setDraft((d) => ({ ...d, steps: [...d.steps, { action: "", expected: "", data: "" }] }))}>
                + Add step
              </button>
            )}
          </div>
        </div>

        {editing && (
          <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "12px 20px", background: "var(--tr-panel)", borderTop: "1px solid var(--tr-border)" }}>
            <span style={{ flex: 1, fontSize: 12.5, color: "var(--tr-rec)" }}>{problem}</span>
            <button
              type="button"
              style={button}
              onClick={
                value
                  ? () => {
                      setDraft(initial());
                      setProblem(null);
                      setMode("view");
                    }
                  : onClose
              }
            >
              Cancel
            </button>
            <button type="button" style={primaryButton} onClick={save}>
              {value ? "Save changes" : "Create test case"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

const labelStyle = { fontSize: 11, fontWeight: 600, color: "var(--tr-dim)", textTransform: "uppercase", letterSpacing: 0.3 };
// The column headings, repeated as placeholders: on a phone the headings row
// is hidden and the stacked fields need to say what they are.
const STEP_LABEL = { action: "Action", expected: "Expected result", data: "Test data" };
const stepCols = (editing) => (editing ? "28px 1fr 1fr 0.7fr 36px" : "24px 1fr 1fr 0.7fr");
const moveBtn = (enabled) => ({ border: "1px solid var(--tr-border)", borderRadius: 6, background: "var(--tr-panel)", color: "var(--tr-text-2)", fontSize: 9, lineHeight: 1, padding: "3px 6px", cursor: enabled ? "pointer" : "default", opacity: enabled ? 1 : 0.35 });
