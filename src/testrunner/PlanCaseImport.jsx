import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { automationOf } from "./testCases";
import { Pill, button, input, muted, plural, primaryButton } from "./viewKit";

// The plan pages' case picking: the folder-grouped case list and the Import
// from Test Cases dialog, shared by the plan form and the plan detail page.

export const toggleIn = (setter, value) =>
  setter((prev) => {
    const next = new Set(prev);
    if (next.has(value)) next.delete(value);
    else next.add(value);
    return next;
  });

export const rowStyle = { display: "flex", alignItems: "center", gap: 10, padding: "7px 4px", borderTop: "1px solid var(--tr-border)", cursor: "pointer" };

/**
 * Renders `node` into the themed root, outside the plan's <form>: Enter in a
 * dialog's input would otherwise submit the plan, and <body> has no --tr-*
 * colours.
 */
export const portal = (node) => createPortal(node, document.querySelector("[data-tr-theme]") || document.body);

const matches = (c, q) =>
  !q || c.title.toLowerCase().includes(q) || String(c.key || "").toLowerCase().includes(q) || (c.tags || []).some((t) => t.toLowerCase().includes(q));

/**
 * Written test cases grouped by folder, each with a checkbox. A folder's own
 * checkbox picks or clears all its matching cases at once, because a plan is
 * usually "this area" rather than a hand-assembled list. Shared by the plan
 * form's inline list and the Import from Test Cases dialog.
 *
 * @param {object} props
 * @param {object[]} props.cases every written case.
 * @param {object[]} props.tests the recorded tests, to tell automated from manual.
 * @param {{id: string, name: string}[]} props.folders the test-case folders.
 * @param {string} props.query the filter, already lower-cased and trimmed.
 * @param {Set<string>} props.selected the picked case ids.
 * @param {(update: (prev: Set<string>) => Set<string>) => void} props.onChange
 * @param {number} props.maxHeight
 * @param {boolean} [props.expandAll] open every folder (the dialog, where browsing is the point).
 */
export function CaseList({ cases, tests, folders, query: q, selected, onChange, maxHeight, expandAll = false }) {
  const [open, setOpen] = useState(() => new Set());
  const recorded = useMemo(() => new Set((tests || []).map((t) => t.id)), [tests]);

  const groups = useMemo(() => {
    const nameOf = new Map((folders || []).map((f) => [f.id, f.name]));
    const by = new Map();
    cases
      .filter((c) => matches(c, q))
      .forEach((c) => {
        // A case filed in a folder that no longer exists is listed as unfiled.
        const id = nameOf.has(c.folderId) ? c.folderId : "";
        if (!by.has(id)) by.set(id, { id, name: id ? nameOf.get(id) : "No folder", cases: [] });
        by.get(id).cases.push(c);
      });
    return [...by.values()].sort((a, b) => (!a.id ? 1 : !b.id ? -1 : a.name.localeCompare(b.name)));
  }, [cases, folders, q]);

  const setMany = (list, on) =>
    onChange((prev) => {
      const next = new Set(prev);
      list.forEach((c) => (on ? next.add(c.id) : next.delete(c.id)));
      return next;
    });

  return (
    <div style={{ marginTop: 10, maxHeight, overflowY: "auto", display: "flex", flexDirection: "column" }}>
      {!cases.length && <div style={{ ...muted, padding: 8 }}>No test cases yet. Write one with + New manual case, or create and import them on the Test Cases page.</div>}
      {cases.length > 0 && !groups.length && <div style={{ ...muted, padding: 8 }}>No test cases match.</div>}
      {groups.map((g) => {
        const picked = g.cases.filter((c) => selected.has(c.id)).length;
        // Expanded while filtering, so every match is visible without a click.
        const expanded = expandAll || Boolean(q) || open.has(g.id);
        return (
          <div key={g.id || "none"}>
            <div style={{ ...rowStyle, cursor: "default", background: "var(--tr-hover)", fontWeight: 700 }}>
              <input
                type="checkbox"
                checked={picked === g.cases.length}
                ref={(el) => el && (el.indeterminate = picked > 0 && picked < g.cases.length)}
                onChange={() => setMany(g.cases, picked !== g.cases.length)}
                aria-label={`Select every case in ${g.name}`}
              />
              <button
                type="button"
                onClick={() => toggleIn(setOpen, g.id)}
                aria-expanded={expanded}
                style={{ flex: 1, display: "flex", alignItems: "center", gap: 8, background: "none", border: "none", padding: 0, font: "inherit", fontSize: 12.5, color: "var(--tr-text)", cursor: "pointer", textAlign: "left" }}
              >
                <span style={{ ...muted, width: 10 }}>{expanded ? "▾" : "▸"}</span>
                {g.name}
                <span style={{ ...muted, fontWeight: 400 }}>{picked ? `${picked} of ${g.cases.length}` : g.cases.length}</span>
              </button>
            </div>
            {expanded &&
              g.cases.map((c) => {
                const automated = automationOf(c, recorded) === "automated";
                return (
                  <label key={c.id} style={{ ...rowStyle, paddingLeft: 28 }}>
                    <input type="checkbox" checked={selected.has(c.id)} onChange={() => toggleIn(onChange, c.id)} />
                    <span style={{ ...muted, fontFamily: "ui-monospace, Menlo, Consolas, monospace", minWidth: 56 }}>{c.key}</span>
                    <span style={{ flex: 1, minWidth: 0, fontSize: 12.5, fontWeight: 600, color: "var(--tr-text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={c.title}>
                      {c.title}
                    </span>
                    <Pill color={automated ? "var(--tr-pass)" : "var(--tr-dim)"}>{automated ? "Automated" : "Manual"}</Pill>
                  </label>
                );
              })}
          </div>
        );
      })}
    </div>
  );
}


/**
 * Import from Test Cases: every case on the Test Cases page, by folder, with
 * search and select-all, picked into a draft that only reaches the plan on
 * "Add to plan". Cases already in the plan start ticked, so unticking one here
 * removes it.
 */
export function ImportCasesDialog({ cases, tests, folders, selected, onApply, onClose }) {
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState(() => new Set(selected));
  const q = query.trim().toLowerCase();
  const shown = cases.filter((c) => matches(c, q));
  const added = [...draft].filter((id) => !selected.has(id)).length;
  const removed = [...selected].filter((id) => !draft.has(id)).length;

  return (
    <div
      onClick={(e) => e.target === e.currentTarget && onClose()}
      style={{ position: "fixed", inset: 0, zIndex: 110, background: "rgba(2,6,23,0.55)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Import from Test Cases"
        style={{ width: 760, maxWidth: "96vw", maxHeight: "90vh", display: "flex", flexDirection: "column", background: "var(--tr-bg)", border: "1px solid var(--tr-border-strong)", borderRadius: 14, overflow: "hidden", boxShadow: "0 30px 80px rgba(0,0,0,0.45)" }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "14px 20px", background: "var(--tr-panel)", borderBottom: "1px solid var(--tr-border)" }}>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 15, fontWeight: 800, color: "var(--tr-text)" }}>Import from Test Cases</div>
            <div style={muted}>{plural(cases.length, "test case")} on the Test Cases page</div>
          </div>
          <button type="button" style={button} onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
        <div style={{ padding: "12px 20px", display: "flex", flexDirection: "column", minHeight: 0, flex: 1 }}>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <input
              autoFocus
              style={{ ...input, flex: "1 1 240px" }}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search title, TC id or tag"
              aria-label="Search test cases"
            />
            <button type="button" style={button} onClick={() => setDraft((d) => new Set([...d, ...shown.map((c) => c.id)]))}>
              Select all{q ? " shown" : ""}
            </button>
            <button
              type="button"
              style={button}
              onClick={() => setDraft((d) => new Set([...d].filter((id) => !shown.some((c) => c.id === id))))}
            >
              Clear{q ? " shown" : ""}
            </button>
          </div>
          <CaseList cases={cases} tests={tests} folders={folders} query={q} selected={draft} onChange={setDraft} maxHeight="55vh" expandAll />
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "12px 20px", background: "var(--tr-panel)", borderTop: "1px solid var(--tr-border)" }}>
          <span style={{ ...muted, flex: 1 }}>
            {plural(draft.size, "test case")} selected
            {added ? ` · ${added} to add` : ""}
            {removed ? ` · ${removed} to remove` : ""}
          </span>
          <button type="button" style={button} onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            style={{ ...primaryButton, opacity: added || removed ? 1 : 0.5 }}
            onClick={() => onApply(draft)}
            disabled={!added && !removed}
          >
            {added ? `Add ${added} to plan` : "Update plan"}
          </button>
        </div>
      </div>
    </div>
  );
}
