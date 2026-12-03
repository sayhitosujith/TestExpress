import { useEffect, useMemo, useState } from "react";
import { planManualCases, planTests } from "./dashboardStats";
import { ImportCasesDialog, portal } from "./PlanCaseImport";
import { STATUS_COLOR, copyPlanLink, cycleCounts, cyclesOf, nextCycleName, statusOf } from "./planModel";
import { tagsOf } from "./spec";
import { PRIORITIES, TYPES, automationOf } from "./testCases";
import { EmptyNote, Pill, ago, button, card, cardTitle, input, muted, plural, primaryButton, td, th } from "./viewKit";

const TABS = [
  { value: "cases", label: "Test Cases" },
  { value: "cycles", label: "Cycles" },
];

const optionOf = (list, value) => list.find((o) => o.value === value) || { label: value, color: "var(--tr-dim)" };
const mono = { fontFamily: "ui-monospace, Menlo, Consolas, monospace" };

/** Copies the plan's link, showing "Copied" on the button for two seconds. */
function ShareButton({ plan }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return undefined;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <button type="button" style={button} onClick={async () => setCopied(await copyPlanLink(plan))} title="Copy a link that opens this plan for anyone signed in" aria-live="polite">
      {copied ? "✓ Copied" : "🔗 Share"}
    </button>
  );
}

/**
 * The plan's test cases as a table, in the order they were added, with
 * + Add Test Cases (the Import from Test Cases dialog) and a remove button
 * per row. Removing a case only takes it out of this plan.
 */
function CasesTab({ plan, tests, cases, folders, onUpdate, onReloadCases }) {
  const [adding, setAdding] = useState(false);
  const recorded = useMemo(() => new Set((tests || []).map((t) => t.id)), [tests]);
  const byId = useMemo(() => new Map(cases.map((c) => [c.id, c])), [cases]);
  const caseIds = plan.caseIds || [];
  // A case deleted on the Test Cases page drops out here rather than showing as a blank row.
  const rows = caseIds.map((id) => byId.get(id)).filter(Boolean);
  // Tests picked by name or tag rather than through a case; the plan runs them too.
  const direct = planTests({ testIds: plan.testIds, tags: plan.tags }, tests, tagsOf);

  const setCaseIds = (next) => onUpdate({ ...plan, caseIds: next });

  return (
    <>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <span style={{ ...cardTitle, flex: 1 }}>Test Cases in Plan</span>
        <button
          type="button"
          style={primaryButton}
          onClick={() => {
            onReloadCases();
            setAdding(true);
          }}
        >
          + Add Test Cases
        </button>
      </div>
      {!rows.length ? (
        <EmptyNote>No test cases in this plan yet. Add them with + Add Test Cases.</EmptyNote>
      ) : (
        <div style={{ ...card, padding: 0, overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr>
                <th style={th}>Title</th>
                <th style={{ ...th, width: 110 }}>Priority</th>
                <th style={{ ...th, width: 120 }}>Type</th>
                <th style={{ ...th, width: 120 }}>Automation</th>
                <th style={{ ...th, width: 40 }} aria-label="Remove" />
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => {
                const priority = optionOf(PRIORITIES, c.priority);
                const type = optionOf(TYPES, c.type);
                const automated = automationOf(c, recorded) === "automated";
                return (
                  <tr key={c.id}>
                    <td style={td}>
                      <span style={{ ...muted, ...mono, marginRight: 8 }}>{c.key}</span>
                      <span style={{ color: "var(--tr-text)", fontWeight: 600 }}>{c.title}</span>
                    </td>
                    <td style={td}>
                      <Pill color={priority.color}>{priority.label}</Pill>
                    </td>
                    <td style={td}>
                      <Pill color={type.color}>{type.label}</Pill>
                    </td>
                    <td style={td}>
                      <Pill color={automated ? "var(--tr-pass)" : "var(--tr-dim)"}>{automated ? "Automated" : "Manual"}</Pill>
                    </td>
                    <td style={{ ...td, textAlign: "center" }}>
                      <button
                        type="button"
                        onClick={() => setCaseIds(caseIds.filter((id) => id !== c.id))}
                        aria-label={`Remove ${c.key} from the plan`}
                        title="Remove from this plan"
                        style={{ background: "none", border: "none", cursor: "pointer", color: "var(--tr-dim)", fontSize: 14 }}
                      >
                        ✕
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {direct.length > 0 && (
        <div style={muted}>
          This plan also runs {plural(direct.length, "recorded test")} picked by name or tag. Use Edit to change them.
        </div>
      )}
      {adding &&
        portal(
          <ImportCasesDialog
            cases={cases}
            tests={tests}
            folders={folders}
            selected={new Set(caseIds)}
            onApply={(next) => {
              // Kept cases stay where they were; new ones go at the end.
              setCaseIds([...caseIds.filter((id) => next.has(id)), ...[...next].filter((id) => !caseIds.includes(id))]);
              setAdding(false);
            }}
            onClose={() => setAdding(false)}
          />,
        )}
    </>
  );
}

/**
 * The plan's cycles, newest first, each with its progress through the
 * manual cases and an Execute button; + New cycle starts the next round.
 */
function CyclesTab({ plan, tests, cases, onStartCycle, onDeleteCycle, onExecute }) {
  const [naming, setNaming] = useState(null); // null, or the new cycle's name while typing
  const cycles = cyclesOf(plan);
  const manual = planManualCases(plan, cases, tests);
  const width = (n, total) => `${total ? (n / total) * 100 : 0}%`;

  const create = (e) => {
    e.preventDefault();
    onStartCycle(naming);
    setNaming(null);
  };

  return (
    <>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <span style={{ ...cardTitle, flex: 1 }}>Cycles</span>
        {naming === null ? (
          <button type="button" style={primaryButton} onClick={() => setNaming(nextCycleName(plan))}>
            + New cycle
          </button>
        ) : (
          <form onSubmit={create} style={{ display: "flex", gap: 6 }}>
            <input autoFocus style={input} value={naming} onChange={(e) => setNaming(e.target.value)} aria-label="Cycle name" placeholder="e.g. Cycle 2 – retest" />
            <button type="submit" style={primaryButton}>
              Start
            </button>
            <button type="button" style={button} onClick={() => setNaming(null)}>
              Cancel
            </button>
          </form>
        )}
      </div>
      <div style={muted}>
        A cycle is one round of executing this plan&apos;s {plural(manual.length, "manual case")}, with its own results. Automated tests are tracked by their latest ▶ Run.
      </div>
      {!cycles.length ? (
        <EmptyNote>No cycles yet. Start one, then Execute it to record Pass, Fail or Blocked for each manual case.</EmptyNote>
      ) : (
        [...cycles].reverse().map((cycle) => {
          const n = cycleCounts(cycle, manual);
          return (
            <section key={cycle.id} style={{ ...card, display: "flex", flexDirection: "column", gap: 8 }} aria-label={cycle.name}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 800, color: "var(--tr-text)" }}>{cycle.name}</div>
                  <div style={muted}>
                    Started {cycle.createdAt ? ago(cycle.createdAt) : "before cycles existed"}
                    {cycle.createdBy ? ` by ${cycle.createdBy}` : ""}
                  </div>
                </div>
                <button
                  type="button"
                  style={{ ...button, color: "var(--tr-rec)", whiteSpace: "nowrap" }}
                  onClick={() => window.confirm(`Delete ${cycle.name} and its results?`) && onDeleteCycle(cycle.id)}
                >
                  Delete
                </button>
                <button type="button" style={{ ...primaryButton, whiteSpace: "nowrap", opacity: manual.length ? 1 : 0.5 }} disabled={!manual.length} onClick={() => onExecute(cycle.id)}>
                  ✓ Execute
                </button>
              </div>
              <div style={{ display: "flex", height: 6, borderRadius: 3, overflow: "hidden", background: "var(--tr-border)" }} aria-hidden="true">
                <span style={{ width: width(n.passed, n.total), background: "var(--tr-pass)" }} />
                <span style={{ width: width(n.failed, n.total), background: "var(--tr-rec)" }} />
                <span style={{ width: width(n.blocked, n.total), background: "var(--tr-warn)" }} />
              </div>
              <div style={{ display: "flex", gap: 10, fontSize: 11.5, fontWeight: 600, flexWrap: "wrap" }}>
                <span style={{ color: "var(--tr-pass)" }}>{n.passed} passed</span>
                <span style={{ color: "var(--tr-rec)" }}>{n.failed} failed</span>
                <span style={{ color: "var(--tr-warn)" }}>{n.blocked} blocked</span>
                <span style={muted}>{n.untested} untested</span>
              </div>
            </section>
          );
        })
      )}
    </>
  );
}

/**
 * Open plan: the plan's header (key, version, sprint, status) with Share,
 * Edit and Delete, and two tabs: its test cases, and its cycles.
 *
 * @param {object} props
 * @param {object} props.plan
 * @param {object[]} props.tests the recorded tests.
 * @param {object[]} props.cases every written test case.
 * @param {{id: string, name: string}[]} props.folders the test-case folders.
 * @param {"cases"|"cycles"} props.tab the open tab, held by the parent so returning from execution lands on Cycles.
 * @param {(tab: string) => void} props.onTab
 * @param {(plan: object) => void} props.onUpdate saves a changed plan.
 * @param {() => void} props.onReloadCases re-reads the test cases before importing.
 * @param {(name: string) => void} props.onStartCycle
 * @param {(cycleId: string) => void} props.onDeleteCycle
 * @param {(cycleId: string) => void} props.onExecute opens a cycle for manual execution.
 * @param {() => void} props.onBack back to the plan list.
 * @param {() => void} props.onEdit
 * @param {() => void} props.onDelete
 */
export default function PlanDetail({ plan, tests, cases, folders, tab, onTab, onUpdate, onReloadCases, onStartCycle, onDeleteCycle, onExecute, onBack, onEdit, onDelete }) {
  const status = statusOf(plan);
  const counts = { cases: (plan.caseIds || []).filter((id) => cases.some((c) => c.id === id)).length, cycles: cyclesOf(plan).length };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <nav aria-label="Breadcrumb" style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5 }}>
        <button type="button" onClick={onBack} style={{ background: "none", border: "none", padding: 0, cursor: "pointer", color: "var(--tr-text-2)", font: "inherit" }}>
          Test Plans
        </button>
        <span style={muted}>›</span>
        <span style={{ color: "var(--tr-text)", fontWeight: 600 }}>{plan.name}</span>
      </nav>

      <section style={{ ...card, display: "flex", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
        <div style={{ flex: 1, minWidth: 220, display: "flex", flexDirection: "column", gap: 6 }}>
          <div style={{ fontSize: 18, fontWeight: 800, color: "var(--tr-text)" }}>{plan.name}</div>
          {plan.description && <div style={{ fontSize: 12.5, color: "var(--tr-text-2)" }}>{plan.description}</div>}
          <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginTop: 4 }}>
            <Pill>{plan.key}</Pill>
            {plan.version && <Pill>{plan.version}</Pill>}
            {plan.sprint && <Pill>{plan.sprint}</Pill>}
            <Pill color={STATUS_COLOR[status]}>{status}</Pill>
          </div>
        </div>
        <div style={{ display: "flex", gap: 6 }}>
          <ShareButton plan={plan} />
          <button type="button" style={button} onClick={onEdit}>
            ✎ Edit
          </button>
          <button type="button" style={{ ...button, color: "var(--tr-rec)" }} onClick={onDelete}>
            🗑 Delete
          </button>
        </div>
      </section>

      <div role="tablist" aria-label="Plan sections" style={{ ...card, padding: 6, display: "flex", gap: 4 }}>
        {TABS.map((t) => (
          <button
            key={t.value}
            type="button"
            role="tab"
            aria-selected={tab === t.value}
            onClick={() => onTab(t.value)}
            style={{ ...button, border: "none", background: tab === t.value ? "var(--tr-hover-2)" : "transparent", fontWeight: tab === t.value ? 700 : 500 }}
          >
            {t.label} <Pill>{counts[t.value]}</Pill>
          </button>
        ))}
      </div>

      {tab === "cycles" ? (
        <CyclesTab plan={plan} tests={tests} cases={cases} onStartCycle={onStartCycle} onDeleteCycle={onDeleteCycle} onExecute={onExecute} />
      ) : (
        <CasesTab plan={plan} tests={tests} cases={cases} folders={folders} onUpdate={onUpdate} onReloadCases={onReloadCases} />
      )}
    </div>
  );
}
