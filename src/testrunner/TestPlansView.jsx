import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { planManualCases, planProgress, planTests } from "./dashboardStats";
import { tagsOf } from "./spec";
import CaseDialog from "./CaseDialog";
import PlanExecution from "./PlanExecution";
import { loadCases, loadPlans, persistCases, persistPlans } from "./store";
import { automationOf, createCase, normalizeCase } from "./testCases";
import { EmptyNote, PageHeader, Pill, button, card, cardTitle, input, muted, pct, plural, primaryButton } from "./viewKit";

/** A plan's lifecycle, in the order the status tabs list it. */
const PLAN_STATUSES = ["Draft", "Active", "Completed", "Archived"];
const STATUS_COLOR = { Draft: "var(--tr-dim)", Active: "var(--tr-info)", Completed: "var(--tr-pass)", Archived: "var(--tr-dim)" };

/** A plan's status. Plans saved before statuses existed were in use, so they read as Active. */
const statusOf = (plan) => (PLAN_STATUSES.includes(plan.status) ? plan.status : "Active");

const keyNumber = (plan) => Number(String(plan.key || "").replace(/^TP-/, "")) || 0;

/** The next free plan key, TP-1, TP-2…, never reusing a deleted plan's. */
const nextPlanKey = (plans) => `TP-${Math.max(0, ...plans.map(keyNumber)) + 1}`;

/** Gives keyless plans (saved before keys existed) one each, in creation order. */
function withKeys(plans) {
  let next = Math.max(0, ...plans.map(keyNumber));
  const order = [...plans].sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  const keys = new Map(order.filter((p) => !p.key).map((p) => [p.id, `TP-${(next += 1)}`]));
  return plans.map((p) => (keys.has(p.id) ? { ...p, key: keys.get(p.id) } : p));
}

/**
 * Test Management → Test Plans: named sets of tests (picked one by one, by
 * tag, or both) and written test cases, run together as one batch.
 *
 * Tags are kept as tags rather than expanded into test ids when saved, so a
 * plan for "@smoke" picks up a smoke test recorded next week without editing
 * the plan. A plan's run goes through the same suite queue as a suite's Run,
 * so it appears in Recent Executions under the plan's name. A picked test case
 * runs through the recorded test it is automated by; a manual case has nothing
 * to play, so it stays in the plan and is counted rather than run.
 *
 * Plans list as cards (key, version, sprint, status, progress by each test's
 * latest run), searchable and filtered by status, with bulk delete.
 *
 * @param {object} props
 * @param {object[]} props.tests the recorded tests.
 * @param {Object<string, object[]>} props.runs run history per test id, for each plan's progress.
 * @param {{id: string, name: string}[]} props.folders the test-case folders.
 * @param {(suiteId: string) => string} props.suiteNameOf a suite's display name.
 * @param {(tests: object[], label: string) => void} props.onRun runs tests as one batch.
 * @param {boolean} props.busy whether a run is already in progress.
 * @param {string|null} props.userEmail the signed-in user, recorded as creator of cases written here.
 */
export default function TestPlansView({ tests, runs, folders, suiteNameOf, onRun, busy, userEmail }) {
  const [plans, setPlans] = useState(() => withKeys(loadPlans()));
  // Read on opening (this view is remounted whenever you come back to it), and
  // added to when a case is written from the plan form.
  const [cases, setCases] = useState(() => loadCases().map(normalizeCase));

  // Re-read before importing: cases written on the Test Cases page in another
  // tab, or brought in by the database sync after this view opened.
  const reloadCases = () => setCases(loadCases().map(normalizeCase));

  /** Saves a new hand-written case; answers it, or the reason it was not saved. */
  const addCase = (fields) => {
    const record = createCase(fields, cases, userEmail);
    const next = [record, ...cases];
    const reason = persistCases(next);
    if (reason) return { reason };
    setCases(next);
    return { record };
  };
  const [editing, setEditing] = useState(null); // null | "new" | plan id
  const [error, setError] = useState(null);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [picked, setPicked] = useState(null); // null when not bulk-selecting, else plan ids
  const [executing, setExecuting] = useState(null); // plan id being executed manually

  /** Records (or with null, clears) a manual case's verdict in one plan, stamped with who and when. */
  const recordResult = (planId, caseId, result) =>
    save(
      plans.map((p) => {
        if (p.id !== planId) return p;
        const manualResults = { ...(p.manualResults || {}) };
        if (result) manualResults[caseId] = { ...result, at: Date.now(), by: userEmail || null };
        else delete manualResults[caseId];
        return { ...p, manualResults, updatedAt: Date.now() };
      }),
    );

  const save = (next) => {
    const reason = persistPlans(next);
    setError(reason);
    if (!reason) setPlans(next);
    return !reason;
  };

  // Plans saved before keys existed get theirs once, in creation order, and
  // keep them: a key that moved when another plan was deleted would be useless
  // as a reference.
  useEffect(() => {
    if (loadPlans().some((p) => !p.key)) persistPlans(plans);
    // Only on opening: after that every save carries the keys.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const q = query.trim().toLowerCase();
  const matchesQuery = (p) =>
    !q || [p.name, p.description, p.key, p.version, p.sprint].some((v) => String(v || "").toLowerCase().includes(q));
  const searched = plans.filter(matchesQuery);
  const shown = searched.filter((p) => status === "all" || statusOf(p) === status);
  const countOf = (s) => (s === "all" ? searched.length : searched.filter((p) => statusOf(p) === s).length);

  // One delete path for one plan or many, with one confirmation either way.
  const removePlans = (ids) => {
    if (!ids.length) return false;
    const gone = new Set(ids);
    const one = ids.length === 1 && plans.find((p) => p.id === ids[0]);
    const what = one ? `the plan "${one.name}"` : plural(ids.length, "plan");
    if (!window.confirm(`Delete ${what}? ${ids.length === 1 ? "Its" : "Their"} tests and test cases are not affected.`)) return false;
    return save(plans.filter((p) => !gone.has(p.id)));
  };

  const togglePick = (id) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const running = executing && plans.find((p) => p.id === executing);
  if (running) {
    return (
      <>
        {error && <div style={{ ...muted, color: "var(--tr-rec)" }}>{error}</div>}
        <PlanExecution
          plan={running}
          cases={planProgress(running, tests, cases, runs, tagsOf).manual}
          onRecord={(caseId, result) => recordResult(running.id, caseId, result)}
          onBack={() => setExecuting(null)}
        />
      </>
    );
  }

  if (editing) {
    const plan = editing === "new" ? null : plans.find((p) => p.id === editing);
    return (
      <PlanForm
        plan={plan}
        tests={tests}
        cases={cases}
        folders={folders}
        suiteNameOf={suiteNameOf}
        userEmail={userEmail}
        onCreateCase={addCase}
        onReloadCases={reloadCases}
        error={error}
        onCancel={() => {
          setEditing(null);
          setError(null);
        }}
        onSave={(fields) => {
          const now = Date.now();
          const next = plan
            ? plans.map((p) => (p.id === plan.id ? { ...p, ...fields, updatedAt: now } : p))
            : [...plans, { id: `plan-${now}`, key: nextPlanKey(plans), ...fields, createdAt: now, updatedAt: now }];
          if (save(next)) setEditing(null);
        }}
      />
    );
  }

  const small = { ...button, padding: "4px 10px", fontSize: 12 };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <PageHeader title="Test Plans" subtitle="Manage test plans, cycles and execution">
        {plans.length > 0 && (
          <button type="button" style={button} onClick={() => setPicked((p) => (p ? null : new Set()))}>
            {picked ? "Cancel" : "Select"}
          </button>
        )}
        <button type="button" style={primaryButton} onClick={() => setEditing("new")}>
          + New plan
        </button>
      </PageHeader>
      {error && <div style={{ ...muted, color: "var(--tr-rec)" }}>{error}</div>}

      {plans.length > 0 && (
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <input
            style={{ ...input, flex: "1 1 280px" }}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search plans by name, key, version or sprint"
            aria-label="Search plans"
          />
          <div role="tablist" aria-label="Plan status" style={{ ...card, padding: 3, display: "flex", gap: 2 }}>
            {["all", ...PLAN_STATUSES].map((s) => (
              <button
                key={s}
                type="button"
                role="tab"
                aria-selected={status === s}
                onClick={() => setStatus(s)}
                style={{
                  border: "none",
                  borderRadius: 6,
                  padding: "4px 10px",
                  fontSize: 12,
                  fontFamily: "inherit",
                  cursor: "pointer",
                  fontWeight: status === s ? 700 : 500,
                  background: status === s ? "var(--tr-hover-2)" : "transparent",
                  color: status === s ? "var(--tr-text)" : "var(--tr-text-2)",
                }}
              >
                {s === "all" ? "All" : s} <span style={muted}>{countOf(s)}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {picked && (
        <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
          <span style={muted}>{plural(picked.size, "plan")} selected</span>
          <button type="button" style={small} onClick={() => setPicked(new Set(shown.map((p) => p.id)))}>
            All shown
          </button>
          <button type="button" style={small} onClick={() => setPicked(new Set())}>
            None
          </button>
          <button
            type="button"
            disabled={!picked.size}
            style={{ ...small, color: "var(--tr-rec)", opacity: picked.size ? 1 : 0.5 }}
            onClick={() => removePlans([...picked]) && setPicked(null)}
          >
            Delete {picked.size || ""}
          </button>
        </div>
      )}

      {!plans.length ? (
        <EmptyNote>No plans yet. A plan is a named set of tests and test cases, for example a smoke pack or a release checklist.</EmptyNote>
      ) : !shown.length ? (
        <EmptyNote>No plans match.</EmptyNote>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(380px, 1fr))", gap: 12 }}>
          {shown.map((plan) => (
            <PlanCard
              key={plan.id}
              plan={plan}
              progress={planProgress(plan, tests, cases, runs, tagsOf)}
              busy={busy}
              picked={picked ? picked.has(plan.id) : null}
              onPick={() => togglePick(plan.id)}
              onOpen={() => setEditing(plan.id)}
              onRun={(list) => onRun(list, plan.name)}
              onDelete={() => removePlans([plan.id])}
              onExecute={() => {
                reloadCases();
                setExecuting(plan.id);
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * One plan as a card: key, version, sprint and status; how much of it has run
 * and passed; and its actions. While bulk-selecting (`picked` is a boolean) it
 * carries a checkbox instead of actions, so picking a plan cannot delete it.
 */
function PlanCard({ plan, progress: pr, busy, picked, onPick, onOpen, onRun, onDelete, onExecute }) {
  const picking = typeof picked === "boolean";
  const status = statusOf(plan);
  const width = (n) => `${pr.total ? (n / pr.total) * 100 : 0}%`;
  const runTitle = busy
    ? "A run is already in progress"
    : !pr.automated.length
      ? "Nothing in this plan is automated yet"
      : `Run ${plural(pr.automated.length, "test")}${pr.manual.length ? ` (${plural(pr.manual.length, "manual case")} not run)` : ""}`;
  return (
    <section
      style={{ ...card, display: "flex", flexDirection: "column", gap: 8, outline: picked ? "2px solid var(--tr-accent)" : "none" }}
      aria-label={`Plan: ${plan.name}`}
    >
      <div style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
        {picking && <input type="checkbox" checked={picked} onChange={onPick} aria-label={`Select plan ${plan.name}`} style={{ marginTop: 3 }} />}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 14, fontWeight: 800, color: "var(--tr-text)" }}>{plan.name}</div>
          {plan.description && <div style={{ ...muted, fontSize: 12, marginTop: 2 }}>{plan.description}</div>}
        </div>
      </div>
      <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
        <Pill>{plan.key}</Pill>
        {plan.version && <Pill>{plan.version}</Pill>}
        {plan.sprint && <Pill>{plan.sprint}</Pill>}
        <Pill color={STATUS_COLOR[status]}>{status}</Pill>
        {(plan.tags || []).map((tag) => (
          <Pill key={tag} color="var(--tr-accent)">
            tag: {tag}
          </Pill>
        ))}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", ...muted }}>
        <span>{plural(pr.total, "test case")}</span>
        <span>
          {pr.executed}/{pr.total} executed ({pct(pr.executed, pr.total)}%)
        </span>
      </div>
      <div style={{ display: "flex", height: 6, borderRadius: 3, overflow: "hidden", background: "var(--tr-border)" }} aria-hidden="true">
        <span style={{ width: width(pr.passed), background: "var(--tr-pass)" }} />
        <span style={{ width: width(pr.failed), background: "var(--tr-rec)" }} />
        <span style={{ width: width(pr.blocked), background: "var(--tr-warn)" }} />
      </div>
      <div style={{ display: "flex", gap: 10, fontSize: 11.5, fontWeight: 600 }}>
        <span style={{ color: "var(--tr-pass)" }}>{pr.passed} passed</span>
        <span style={{ color: "var(--tr-rec)" }}>{pr.failed} failed</span>
        {pr.blocked > 0 && <span style={{ color: "var(--tr-warn)" }}>{pr.blocked} blocked</span>}
        {pr.manual.length > 0 && <span style={muted}>{plural(pr.manual.length, "manual case")}</span>}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 2 }}>
        <span style={{ ...muted, flex: 1 }}>{new Date(plan.createdAt || plan.updatedAt || Date.now()).toLocaleDateString()}</span>
        {!picking && (
          <>
            <button type="button" style={{ ...button, color: "var(--tr-rec)" }} onClick={onDelete}>
              Delete
            </button>
            <button
              type="button"
              style={{ ...button, opacity: busy || !pr.automated.length ? 0.5 : 1 }}
              disabled={busy || !pr.automated.length}
              title={runTitle}
              onClick={() => onRun(pr.automated)}
            >
              ▶ Run
            </button>
            <button
              type="button"
              style={{ ...button, opacity: pr.manual.length ? 1 : 0.5 }}
              disabled={!pr.manual.length}
              title={pr.manual.length ? `Execute ${plural(pr.manual.length, "manual case")} by hand and record each result` : "This plan has no manual cases"}
              onClick={onExecute}
            >
              ✓ Execute manually
            </button>
            <button type="button" style={primaryButton} onClick={onOpen}>
              Open plan
            </button>
          </>
        )}
      </div>
    </section>
  );
}

const toggleIn = (setter, value) =>
  setter((prev) => {
    const next = new Set(prev);
    if (next.has(value)) next.delete(value);
    else next.add(value);
    return next;
  });

const rowStyle = { display: "flex", alignItems: "center", gap: 10, padding: "7px 4px", borderTop: "1px solid var(--tr-border)", cursor: "pointer" };

/** Creating or editing a plan: its name, its tags, hand-picked tests and test cases. */
function PlanForm({ plan, tests, cases, folders, suiteNameOf, userEmail, onCreateCase, onReloadCases, error, onCancel, onSave }) {
  const [name, setName] = useState(plan ? plan.name : "");
  // A new plan starts as a draft; an existing one keeps the status it reads as.
  const [meta, setMeta] = useState(() => ({
    description: (plan && plan.description) || "",
    version: (plan && plan.version) || "",
    sprint: (plan && plan.sprint) || "",
    status: plan ? statusOf(plan) : "Draft",
  }));
  const setField = (field) => (e) => setMeta((m) => ({ ...m, [field]: e.target.value }));
  const [tags, setTags] = useState(() => new Set(plan ? plan.tags || [] : []));
  const [ids, setIds] = useState(() => new Set(plan ? plan.testIds || [] : []));
  const [caseIds, setCaseIds] = useState(() => new Set(plan ? plan.caseIds || [] : []));
  const [query, setQuery] = useState("");
  const [problem, setProblem] = useState(null);

  const allTags = useMemo(() => [...new Set((tests || []).flatMap(tagsOf))].sort(), [tests]);
  const draft = { tags: [...tags], testIds: [...ids], caseIds: [...caseIds] };
  const resolved = planTests(draft, tests, tagsOf, cases);
  const manual = planManualCases(draft, cases, tests);
  const q = query.trim().toLowerCase();
  const listed = (tests || []).filter((t) => !q || t.name.toLowerCase().includes(q) || suiteNameOf(t.suiteId).toLowerCase().includes(q));

  return (
    <form
      style={{ display: "flex", flexDirection: "column", gap: 14 }}
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return setProblem("Give the plan a name.");
        if (!resolved.length && !caseIds.size) return setProblem("Pick at least one test, tag or test case.");
        onSave({
          name: name.trim(),
          description: meta.description.trim(),
          version: meta.version.trim(),
          sprint: meta.sprint.trim(),
          status: meta.status,
          ...draft,
        });
      }}
    >
      <PageHeader
        title={plan ? `Edit "${plan.name}"` : "New test plan"}
        subtitle={`${plural(resolved.length, "automated test")} · ${plural(caseIds.size, "test case")} selected${manual.length ? ` (${manual.length} manual)` : ""}`}
      >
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
        <label style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 12 }}>
          <span style={cardTitle}>Description</span>
          <input style={input} value={meta.description} onChange={setField("description")} placeholder="What this plan verifies" />
        </label>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 12, marginTop: 12 }}>
          <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span style={cardTitle}>Version</span>
            <input style={input} value={meta.version} onChange={setField("version")} placeholder="e.g. V1.1" />
          </label>
          <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span style={cardTitle}>Sprint</span>
            <input style={input} value={meta.sprint} onChange={setField("sprint")} placeholder="e.g. Sprint 2" />
          </label>
          <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span style={cardTitle}>Status</span>
            <select style={input} value={meta.status} onChange={setField("status")}>
              {PLAN_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      <section style={card}>
        <div style={cardTitle}>By tag</div>
        <div style={{ ...muted, margin: "2px 0 10px" }}>Every recorded test with a chosen tag, including ones tagged later.</div>
        {!allTags.length ? (
          <div style={muted}>No tests have tags yet.</div>
        ) : (
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {allTags.map((tag) => (
              <button
                key={tag}
                type="button"
                aria-pressed={tags.has(tag)}
                onClick={() => toggleIn(setTags, tag)}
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

      <CasePicker
        cases={cases}
        tests={tests}
        folders={folders}
        selected={caseIds}
        onChange={setCaseIds}
        userEmail={userEmail}
        onCreateCase={onCreateCase}
        onReloadCases={onReloadCases}
      />

      <section style={card}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <div style={{ flex: 1 }}>
            <div style={cardTitle}>Recorded tests</div>
            <div style={muted}>Tests added by name stay in the plan whatever their tags.</div>
          </div>
          <input style={{ ...input, flex: "0 1 240px" }} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filter tests" aria-label="Filter tests" />
        </div>
        <div style={{ marginTop: 10, maxHeight: 320, overflowY: "auto", display: "flex", flexDirection: "column" }}>
          {listed.map((t) => {
            const viaTag = !ids.has(t.id) && tagsOf(t).some((tag) => tags.has(tag));
            return (
              <label key={t.id} style={rowStyle}>
                <input type="checkbox" checked={ids.has(t.id) || viaTag} disabled={viaTag} onChange={() => toggleIn(setIds, t.id)} />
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

/**
 * Renders `node` into the themed root, outside the plan's <form>: Enter in a
 * dialog's input would otherwise submit the plan, and <body> has no --tr-*
 * colours.
 */
const portal = (node) => createPortal(node, document.querySelector("[data-tr-theme]") || document.body);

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
function CaseList({ cases, tests, folders, query: q, selected, onChange, maxHeight, expandAll = false }) {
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
 * The plan form's test cases: the inline list, plus Import from Test Cases
 * (a dialog to browse and pick) and + New manual case.
 */
function CasePicker({ cases, tests, folders, selected, onChange, userEmail, onCreateCase, onReloadCases }) {
  const [query, setQuery] = useState("");
  const [writing, setWriting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [problem, setProblem] = useState(null);

  // A case written here is picked for the plan at once: that is why it was written.
  const create = (fields) => {
    const { record, reason } = onCreateCase(fields);
    if (reason) {
      setProblem(reason);
      return;
    }
    setProblem(null);
    setWriting(false);
    onChange((prev) => new Set(prev).add(record.id));
  };

  return (
    <section style={card}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <div style={{ flex: 1 }}>
          <div style={cardTitle}>Test cases</div>
          <div style={muted}>
            {plural(selected.size, "test case")} in this plan, of {cases.length}. Automated cases run through their linked test; manual ones stay in the plan as a checklist.
          </div>
        </div>
        <input style={{ ...input, flex: "0 1 240px" }} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filter by title, ID or tag" aria-label="Filter test cases" />
        <button
          type="button"
          style={primaryButton}
          onClick={() => {
            onReloadCases();
            setImporting(true);
          }}
        >
          Import from Test Cases
        </button>
        <button type="button" style={button} onClick={() => setWriting(true)}>
          + New manual case
        </button>
      </div>
      {problem && <div style={{ ...muted, color: "var(--tr-rec)", fontSize: 12.5, marginTop: 6 }}>{problem}</div>}
      {writing &&
        portal(
          <CaseDialog
            value={null}
            mode="edit"
            folders={folders}
            tests={tests}
            people={userEmail ? [{ value: userEmail.toLowerCase(), label: userEmail }] : []}
            onSave={create}
            onOpenTest={() => {}}
            onClose={() => setWriting(false)}
          />,
        )}
      {importing &&
        portal(
          <ImportCasesDialog
            cases={cases}
            tests={tests}
            folders={folders}
            selected={selected}
            onApply={(next) => {
              onChange(() => next);
              setImporting(false);
            }}
            onClose={() => setImporting(false)}
          />,
        )}
      <CaseList cases={cases} tests={tests} folders={folders} query={query.trim().toLowerCase()} selected={selected} onChange={onChange} maxHeight={420} />
    </section>
  );
}

/**
 * Import from Test Cases: every case on the Test Cases page, by folder, with
 * search and select-all, picked into a draft that only reaches the plan on
 * "Add to plan". Cases already in the plan start ticked, so unticking one here
 * removes it.
 */
function ImportCasesDialog({ cases, tests, folders, selected, onApply, onClose }) {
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
