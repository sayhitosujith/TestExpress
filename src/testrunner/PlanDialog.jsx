import { useEffect, useRef, useState } from "react";
import { planTestCases } from "../api/testAgents";
import AgentModal from "./AgentModal";
import { pageFrom } from "./caseAgents";
import { PRIORITIES, optionOf } from "./testCases";
import { Pill, button, input, muted, plural, primaryButton } from "./viewKit";

/**
 * Plan with AI: a story, a page URL, or both, in; draft test cases out, each
 * one ticked to keep or unticked to drop before anything is filed.
 *
 * Kept cases are added as AI generated and In Review: a plan is a proposal,
 * and nobody should mistake one for cases a person wrote and approved.
 *
 * @param {object} props
 * @param {{id: string, name: string}[]} props.folders where the kept cases can be filed.
 * @param {string} props.folderId the folder being viewed, the default.
 * @param {(drafts: object[], folderId: string|null, url: string) => void} props.onAdd
 * @param {() => void} props.onClose
 */
export default function PlanDialog({ folders, folderId, onAdd, onClose }) {
  const [story, setStory] = useState("");
  const [url, setUrl] = useState("");
  const [folder, setFolder] = useState(folderId || "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const [plan, setPlan] = useState(null); // { cases, notes, grounded, groundNote }
  const [keep, setKeep] = useState(() => new Set());
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const page = pageFrom(url);
  const badUrl = !!url.trim() && !page;
  const ready = (story.trim() || page) && !badUrl && !busy;

  const run = async () => {
    setBusy(true);
    setErr(null);
    setPlan(null);
    try {
      const r = await planTestCases({ story: story.trim(), ...(page ? { url: page.startUrl } : {}) });
      if (!alive.current) return;
      if (!r.cases.length) throw new Error("The planner returned no cases. Say more about what the feature should do.");
      setPlan(r);
      setKeep(new Set(r.cases.map((_, i) => i)));
    } catch (e) {
      if (alive.current) setErr(e.message);
    } finally {
      if (alive.current) setBusy(false);
    }
  };

  const toggle = (i) =>
    setKeep((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });

  const footer = (
    <>
      <span style={{ ...muted, flex: 1 }}>{plan ? `${keep.size} of ${plural(plan.cases.length, "case")} kept` : "The planner reads the page in a real browser when a URL is given."}</span>
      <button type="button" style={button} onClick={onClose}>
        Cancel
      </button>
      {plan ? (
        <button
          type="button"
          style={{ ...primaryButton, opacity: keep.size ? 1 : 0.5 }}
          disabled={!keep.size}
          onClick={() => onAdd(plan.cases.filter((_, i) => keep.has(i)), folder || null, page ? page.startPath : "")}
        >
          + Add {plural(keep.size, "case")}
        </button>
      ) : (
        <button type="button" style={{ ...primaryButton, opacity: ready ? 1 : 0.5 }} disabled={!ready} onClick={run}>
          {busy ? "Planning…" : "✨ Plan"}
        </button>
      )}
    </>
  );

  return (
    <AgentModal title="✨ Plan test cases with AI" subtitle="Planner: describe the feature, point at a page, or both. You choose which drafts to keep." busy={busy} onClose={onClose} footer={footer}>
      <label style={field}>
        <span style={label}>What to test</span>
        <textarea
          style={{ ...input, minHeight: 90, resize: "vertical" }}
          value={story}
          disabled={busy}
          onChange={(e) => setStory(e.target.value)}
          placeholder="As a registered user I can sign in with my email and password, and I see an error when the password is wrong…"
        />
      </label>
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
        <label style={{ ...field, flex: "2 1 260px" }}>
          <span style={label}>Page URL (optional)</span>
          <input style={input} value={url} disabled={busy} onChange={(e) => setUrl(e.target.value)} placeholder="/login   or   https://staging.example.com/login" aria-invalid={badUrl} />
          {badUrl && <span style={{ ...muted, color: "var(--tr-rec)" }}>That is not a URL that can be opened.</span>}
        </label>
        <label style={{ ...field, flex: "1 1 180px" }}>
          <span style={label}>File into</span>
          <select style={input} value={folder} onChange={(e) => setFolder(e.target.value)}>
            <option value="">No folder</option>
            {folders.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      {err && <div style={{ fontSize: 12.5, color: "var(--tr-rec)", fontWeight: 600 }}>{err}</div>}
      {plan && (
        <>
          {!plan.grounded && plan.groundNote && <div style={muted}>⚠ Planned without reading the page: {plan.groundNote}.</div>}
          <div style={{ display: "flex", flexDirection: "column", border: "1px solid var(--tr-border)", borderRadius: 10, overflow: "hidden" }}>
            {plan.cases.map((c, i) => (
              <label key={i} style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "8px 12px", borderTop: i ? "1px solid var(--tr-border)" : "none", background: "var(--tr-panel)", cursor: "pointer" }}>
                <input type="checkbox" checked={keep.has(i)} onChange={() => toggle(i)} style={{ marginTop: 3 }} aria-label={`Keep ${c.title}`} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                    <span style={{ fontSize: 12.5, fontWeight: 600, color: "var(--tr-text)" }}>{c.title}</span>
                    <Pill color={optionOf(PRIORITIES, c.priority).color}>{optionOf(PRIORITIES, c.priority).label}</Pill>
                  </div>
                  <ol style={{ margin: "4px 0 0", paddingLeft: 18, fontSize: 11.5, color: "var(--tr-text-2)" }}>
                    {c.steps.map((s, k) => (
                      <li key={k}>
                        {s.action}
                        {s.expected && <span style={muted}> → {s.expected}</span>}
                      </li>
                    ))}
                  </ol>
                </div>
              </label>
            ))}
          </div>
          {plan.notes && <div style={muted}>Planner notes: {plan.notes}</div>}
        </>
      )}
    </AgentModal>
  );
}

const field = { display: "flex", flexDirection: "column", gap: 6 };
const label = { fontSize: 12, fontWeight: 700, color: "var(--tr-text)" };
