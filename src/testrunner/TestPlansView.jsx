import { useMemo, useState } from "react";
import { planTests } from "./dashboardStats";
import { tagsOf } from "./spec";
import { loadPlans, persistPlans } from "./store";
import { EmptyNote, PageHeader, Pill, ago, button, card, cardTitle, input, muted, plural, primaryButton } from "./viewKit";

/**
 * Test Management → Test Plans: named sets of tests (picked one by one, by
 * tag, or both) that run together as one batch.
 *
 * Tags are kept as tags rather than expanded into test ids when saved, so a
 * plan for "@smoke" picks up a smoke test recorded next week without editing
 * the plan. A plan's run goes through the same suite queue as a suite's Run,
 * so it appears in Recent Executions under the plan's name.
 *
 * @param {object} props
 * @param {object[]} props.tests the recorded tests.
 * @param {(suiteId: string) => string} props.suiteNameOf a suite's display name.
 * @param {(tests: object[], label: string) => void} props.onRun runs tests as one batch.
 * @param {boolean} props.busy whether a run is already in progress.
 */
export default function TestPlansView({ tests, suiteNameOf, onRun, busy }) {
  const [plans, setPlans] = useState(loadPlans);
  const [editing, setEditing] = useState(null); // null | "new" | plan id
  const [error, setError] = useState(null);

  const save = (next) => {
    const reason = persistPlans(next);
    setError(reason);
    if (!reason) setPlans(next);
    return !reason;
  };

  if (editing) {
    const plan = editing === "new" ? null : plans.find((p) => p.id === editing);
    return (
      <PlanForm
        plan={plan}
        tests={tests}
        suiteNameOf={suiteNameOf}
        error={error}
        onCancel={() => {
          setEditing(null);
          setError(null);
        }}
        onSave={(fields) => {
          const now = Date.now();
          const next = plan
            ? plans.map((p) => (p.id === plan.id ? { ...p, ...fields, updatedAt: now } : p))
            : [...plans, { id: `plan-${now}`, ...fields, createdAt: now, updatedAt: now }];
          if (save(next)) setEditing(null);
        }}
      />
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <PageHeader title="Test Plans" subtitle="Named sets of tests that run together as one execution">
        <button type="button" style={primaryButton} onClick={() => setEditing("new")}>
          + New plan
        </button>
      </PageHeader>
      {error && <div style={{ ...muted, color: "var(--tr-rec)" }}>{error}</div>}
      {!plans.length ? (
        <EmptyNote>No plans yet. A plan is a named set of tests, for example a smoke pack or a release checklist.</EmptyNote>
      ) : (
        plans.map((plan) => {
          const resolved = planTests(plan, tests, tagsOf);
          return (
            <section key={plan.id} style={card} aria-label={`Plan: ${plan.name}`}>
              <div style={{ display: "flex", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
                <div style={{ flex: "1 1 300px", minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 800, color: "var(--tr-text)" }}>{plan.name}</div>
                  <div style={{ ...muted, marginTop: 3 }}>
                    {plural(resolved.length, "test")} · updated {ago(plan.updatedAt)}
                  </div>
                  <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginTop: 8 }}>
                    {(plan.tags || []).map((tag) => (
                      <Pill key={tag} color="var(--tr-accent)">
                        tag: {tag}
                      </Pill>
                    ))}
                    {(plan.testIds || []).length > 0 && <Pill>{plural(plan.testIds.length, "picked test")}</Pill>}
                  </div>
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button
                    type="button"
                    style={{ ...primaryButton, opacity: busy || !resolved.length ? 0.5 : 1 }}
                    disabled={busy || !resolved.length}
                    title={busy ? "A run is already in progress" : !resolved.length ? "This plan has no tests" : `Run ${plural(resolved.length, "test")}`}
                    onClick={() => onRun(resolved, plan.name)}
                  >
                    ▶ Run plan
                  </button>
                  <button type="button" style={button} onClick={() => setEditing(plan.id)}>
                    Edit
                  </button>
                  <button
                    type="button"
                    style={{ ...button, color: "var(--tr-rec)" }}
                    onClick={() => {
                      if (window.confirm(`Delete the plan "${plan.name}"? Its tests are not affected.`)) {
                        save(plans.filter((p) => p.id !== plan.id));
                      }
                    }}
                  >
                    Delete
                  </button>
                </div>
              </div>
            </section>
          );
        })
      )}
    </div>
  );
}

/** Creating or editing a plan: its name, its tags, and hand-picked tests. */
function PlanForm({ plan, tests, suiteNameOf, error, onCancel, onSave }) {
  const [name, setName] = useState(plan ? plan.name : "");
  const [tags, setTags] = useState(() => new Set(plan ? plan.tags || [] : []));
  const [ids, setIds] = useState(() => new Set(plan ? plan.testIds || [] : []));
  const [query, setQuery] = useState("");
  const [problem, setProblem] = useState(null);

  const allTags = useMemo(() => [...new Set((tests || []).flatMap(tagsOf))].sort(), [tests]);
  const resolved = planTests({ tags: [...tags], testIds: [...ids] }, tests, tagsOf);
  const q = query.trim().toLowerCase();
  const listed = (tests || []).filter((t) => !q || t.name.toLowerCase().includes(q) || suiteNameOf(t.suiteId).toLowerCase().includes(q));
  const toggle = (setter, value) =>
    setter((prev) => {
      const next = new Set(prev);
      if (next.has(value)) next.delete(value);
      else next.add(value);
      return next;
    });

  return (
    <form
      style={{ display: "flex", flexDirection: "column", gap: 14 }}
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return setProblem("Give the plan a name.");
        if (!resolved.length) return setProblem("Pick at least one test or tag.");
        onSave({ name: name.trim(), tags: [...tags], testIds: [...ids] });
      }}
    >
      <PageHeader title={plan ? `Edit "${plan.name}"` : "New test plan"} subtitle={`${plural(resolved.length, "test")} selected`}>
        <button type="button" style={button} onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" style={primaryButton}>
          {plan ? "Save plan" : "Create plan"}
        </button>
      </PageHeader>
      {(problem || error) && <div style={{ ...muted, color: "var(--tr-rec)", fontSize: 12.5 }}>{problem || error}</div>}

      <section style={card}>
        <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <span style={cardTitle}>Name</span>
          <input style={input} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Smoke pack, Release 2.4 checklist" />
        </label>
      </section>

      <section style={card}>
        <div style={cardTitle}>By tag</div>
        <div style={{ ...muted, margin: "2px 0 10px" }}>Every test with a chosen tag, including ones tagged later.</div>
        {!allTags.length ? (
          <div style={muted}>No tests have tags yet.</div>
        ) : (
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {allTags.map((tag) => (
              <button
                key={tag}
                type="button"
                aria-pressed={tags.has(tag)}
                onClick={() => toggle(setTags, tag)}
                style={{
                  ...button,
                  padding: "3px 10px",
                  borderRadius: 999,
                  ...(tags.has(tag) ? { background: "var(--tr-accent-bg-2)", borderColor: "var(--tr-accent-line)", color: "var(--tr-accent)" } : {}),
                }}
              >
                {tag}
              </button>
            ))}
          </div>
        )}
      </section>

      <section style={card}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <div style={{ flex: 1 }}>
            <div style={cardTitle}>Pick tests</div>
            <div style={muted}>Tests added by name stay in the plan whatever their tags.</div>
          </div>
          <input style={{ ...input, flex: "0 1 240px" }} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filter tests" aria-label="Filter tests" />
        </div>
        <div style={{ marginTop: 10, maxHeight: 320, overflowY: "auto", display: "flex", flexDirection: "column" }}>
          {listed.map((t) => {
            const viaTag = !ids.has(t.id) && tagsOf(t).some((tag) => tags.has(tag));
            return (
              <label key={t.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "7px 4px", borderTop: "1px solid var(--tr-border)", cursor: "pointer" }}>
                <input type="checkbox" checked={ids.has(t.id) || viaTag} disabled={viaTag} onChange={() => toggle(setIds, t.id)} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ fontSize: 12.5, fontWeight: 600, color: "var(--tr-text)" }}>{t.name}</span>
                  <span style={{ ...muted, marginLeft: 8 }}>{suiteNameOf(t.suiteId)}</span>
                </span>
                {viaTag && <span style={muted}>included by tag</span>}
              </label>
            );
          })}
          {!listed.length && <div style={{ ...muted, padding: 8 }}>No tests match.</div>}
        </div>
      </section>
    </form>
  );
}
