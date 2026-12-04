import { useEffect, useRef, useState } from "react";
import { generateTestFromStory, startPageOf } from "../api/storyTest";
import { storyOfCase, testFromDraft } from "./caseAutomation";
import { button, input, muted, plural, primaryButton } from "./viewKit";

// The start page last used, so automating the next batch does not mean typing it again.
const START_KEY = "trAutomate.startPage";

const readStart = () => {
  try {
    return localStorage.getItem(START_KEY) || "";
  } catch {
    return "";
  }
};

const STATE_TEXT = { waiting: "Waiting", writing: "Writing the test…" };

/**
 * Automate with AI: writes a web test for each picked manual case with the AI
 * test writer, files it, and links it as the case's Automated by.
 *
 * One case at a time, not all at once: each call crawls the start page in a
 * real browser and spends the server's model quota, and a batch fired in
 * parallel would mostly come back rate-limited. Each test is saved the moment
 * it is written, so closing the dialog part-way keeps the finished ones.
 *
 * @param {object} props
 * @param {object[]} props.cases the manual cases to automate.
 * @param {(c: object, test: object) => string|null} props.onAutomated files the
 *   test and links the case; answers why it could not, or null.
 * @param {() => void} props.onClose
 */
export default function AutomateDialog({ cases, onAutomated, onClose }) {
  const [start, setStart] = useState(readStart);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState({}); // case id -> { state, text }
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const page = startPageOf(start, window.location.origin);
  const badStart = !!start.trim() && !page;
  const finished = Object.values(progress).filter((p) => p.state === "done").length;
  const started = Object.keys(progress).length > 0;
  const mark = (id, state, text = "") => alive.current && setProgress((p) => ({ ...p, [id]: { state, text } }));

  const run = async () => {
    setRunning(true);
    try {
      localStorage.setItem(START_KEY, start.trim());
    } catch {
      // Remembering the start page is a convenience; a full storage is not a reason to stop.
    }
    setProgress(Object.fromEntries(cases.map((c) => [c.id, { state: "waiting", text: "" }])));
    for (const c of cases) {
      // Closing the dialog stops the batch: nobody is watching the rest.
      if (!alive.current) return;
      mark(c.id, "writing");
      try {
        // A case's own URL wins over the batch's start page: it is where that case begins.
        const from = startPageOf(c.url, window.location.origin) || page;
        const draft = await generateTestFromStory("web", { story: storyOfCase(c), ...(from || {}) });
        if (!draft.steps || !draft.steps.length) throw new Error("No runnable steps came back. Add steps with expected results to the case and try again.");
        const reason = onAutomated(c, testFromDraft(c, draft, from ? from.startPath : ""));
        if (reason) throw new Error(reason);
        const guessed = draft.steps.filter((s) => s.unverified).length;
        mark(c.id, "done", `${draft.name} · ${plural(draft.steps.length, "step")}${guessed ? `, ${guessed} unverified` : ""}`);
      } catch (err) {
        mark(c.id, "failed", err.message);
      }
    }
    if (alive.current) setRunning(false);
  };

  const color = { done: "var(--tr-pass)", failed: "var(--tr-rec)", writing: "var(--tr-info)", waiting: "var(--tr-dim)" };

  return (
    <div
      onClick={(e) => e.target === e.currentTarget && !running && onClose()}
      style={{ position: "fixed", inset: 0, zIndex: 110, background: "rgba(2,6,23,0.55)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Automate with AI"
        style={{ width: 720, maxWidth: "96vw", maxHeight: "90vh", display: "flex", flexDirection: "column", background: "var(--tr-bg)", border: "1px solid var(--tr-border-strong)", borderRadius: 14, overflow: "hidden", boxShadow: "0 30px 80px rgba(0,0,0,0.45)" }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "14px 20px", background: "var(--tr-panel)", borderBottom: "1px solid var(--tr-border)" }}>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 15, fontWeight: 800, color: "var(--tr-text)" }}>⚡ Automate with AI</div>
            <div style={muted}>
              Writes a web test for {plural(cases.length, "manual case")} from {cases.length === 1 ? "its" : "their"} steps and links it, so the case turns Automated.
            </div>
          </div>
          <button type="button" style={button} onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>

        <div style={{ padding: "14px 20px", display: "flex", flexDirection: "column", gap: 12, overflowY: "auto" }}>
          <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: "var(--tr-text)" }}>Start page</span>
            <input
              style={input}
              value={start}
              disabled={running}
              onChange={(e) => setStart(e.target.value)}
              placeholder="/login   or   https://staging.example.com/login"
              aria-invalid={badStart}
            />
            <span style={muted}>
              {badStart
                ? "That is not a URL that can be opened."
                : "Opened in a real browser first, so the steps use elements that are really on the page. Leave it empty and every selector is guessed from the case alone."}
            </span>
          </label>

          <div style={{ display: "flex", flexDirection: "column", border: "1px solid var(--tr-border)", borderRadius: 10, overflow: "hidden" }}>
            {cases.map((c, i) => {
              const p = progress[c.id];
              return (
                <div key={c.id} style={{ display: "flex", alignItems: "flex-start", gap: 10, padding: "8px 12px", borderTop: i ? "1px solid var(--tr-border)" : "none", background: "var(--tr-panel)" }}>
                  <span style={{ ...muted, fontFamily: "ui-monospace, Menlo, Consolas, monospace", minWidth: 56, paddingTop: 1 }}>{c.key}</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 12.5, fontWeight: 600, color: "var(--tr-text)" }}>{c.title}</div>
                    {p ? (
                      <div style={{ fontSize: 11.5, color: color[p.state], marginTop: 2 }}>
                        {p.state === "done" ? "✓ " : p.state === "failed" ? "✕ " : ""}
                        {p.text || STATE_TEXT[p.state]}
                      </div>
                    ) : (
                      <div style={{ ...muted, marginTop: 2 }}>{c.steps.length ? plural(c.steps.length, "step") : "No steps: the test is written from the title alone"}</div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "12px 20px", background: "var(--tr-panel)", borderTop: "1px solid var(--tr-border)" }}>
          <span style={{ ...muted, flex: 1 }}>
            {started ? `${finished} of ${cases.length} automated${running ? " so far" : ""}` : "Generated tests are filed in each case's folder. Review them in Test Explorer before relying on them."}
          </span>
          <button type="button" style={button} onClick={onClose}>
            {started && !running ? "Done" : "Cancel"}
          </button>
          {!started && (
            <button type="button" style={{ ...primaryButton, opacity: badStart ? 0.5 : 1 }} disabled={badStart || running} onClick={run}>
              ⚡ Automate {cases.length}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
