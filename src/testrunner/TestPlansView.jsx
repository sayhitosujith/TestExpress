import { useEffect, useMemo, useState } from "react";
import { planManualCases, planProgress, planTests } from "./dashboardStats";
import { tagsOf } from "./spec";
import CaseDialog from "./CaseDialog";
import { CaseList, ImportCasesDialog, portal, rowStyle, toggleIn } from "./PlanCaseImport";
import PlanDetail from "./PlanDetail";
import PlanExecution from "./PlanExecution";
import { PLAN_STATUSES, STATUS_COLOR, copyPlanLink, cyclesOf, latestCycle, recordInCycle, removeCycle, startCycle, statusOf } from "./planModel";
import { loadCases, loadPlans, persistCases, persistPlans } from "./store";
import { createCase, normalizeCase } from "./testCases";
import { EmptyNote, PageHeader, Pill, button, card, cardTitle, input, muted, pct, plural, primaryButton } from "./viewKit";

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
 * to play, so it stays in the plan and is executed by hand, one cycle at a time.
 *
 * Plans list as cards (key, version, sprint, status, progress), searchable and
 * filtered by status, with bulk delete. Open plan shows the detail page (its
 * test cases and cycles); Edit there opens the form.
 *
 * @param {object} props
 * @param {object[]} props.tests the recorded tests.
 * @param {Object<string, object[]>} props.runs run history per test id, for each plan's progress.
 * @param {{id: string, name: string}[]} props.folders the test-case folders.
 * @param {(suiteId: string) => string} props.suiteNameOf a suite's display name.
 * @param {(tests: object[], label: string) => void} props.onRun runs tests as one batch.
 * @param {boolean} props.busy whether a run is already in progress.
 * @param {string|null} props.userEmail the signed-in user, recorded as creator of cases and cycles.
 * @param {string|null} [props.openPlanId] a plan to open straight away, from a shared link.
 * @param {() => void} [props.onLinkOpened] called once the linked plan has been handled, so it is not reopened.
 */
export default function TestPlansView({ tests, runs, folders, suiteNameOf, onRun, busy, userEmail, openPlanId, onLinkOpened }) {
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
  const linked = openPlanId && plans.some((p) => p.id === openPlanId) ? openPlanId : null;
  const [viewing, setViewing] = useState(linked); // the plan whose detail page is open
  const [detailTab, setDetailTab] = useState("cases");
  const [editing, setEditing] = useState(null); // null | "new" | plan id
  // A link to a plan this browser does not have: deleted since it was shared,
  // or made so recently that the sync has not brought it here yet.
  const [error, setError] = useState(() =>
    openPlanId && !linked ? "The shared plan was not found. It may have been deleted, or not synced yet: reload in a few seconds." : null,
  );

  useEffect(() => {
    if (openPlanId && onLinkOpened) onLinkOpened();
    // Only on opening: the link is consumed once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [picked, setPicked] = useState(null); // null when not bulk-selecting, else plan ids
  const [executing, setExecuting] = useState(null); // { planId, cycleId } while executing by hand

  const save = (next) => {
    const reason = persistPlans(next);
    setError(reason);
    if (!reason) setPlans(next);
    return !reason;
  };

  /** Saves one changed plan in place. */
  const update = (plan) => save(plans.map((p) => (p.id === plan.id ? plan : p)));

  /** Starts a cycle on a plan; answers it, or null if it could not be saved. */
  const beginCycle = (plan, name) => {
    const started = startCycle(plan, name, userEmail);
    return update(started.plan) ? started.cycle : null;
  };

  // Execute manually from a card: the newest cycle, or Cycle 1 when there is none yet.
  const executeLatest = (plan) => {
    reloadCases();
    const cycle = latestCycle(plan) || beginCycle(plan);
    if (cycle) setExecuting({ planId: plan.id, cycleId: cycle.id });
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

  const errorNote = error && <div style={{ ...muted, color: "var(--tr-rec)" }}>{error}</div>;

  // cyclesOf, not plan.cycles: a pre-cycle plan's legacy Cycle 1 has to be
  // findable here too, or Execute manually on it would show nothing.
  const running = executing && plans.find((p) => p.id === executing.planId);
  const cycle = running && cyclesOf(running).find((c) => c.id === executing.cycleId);
  if (running && cycle) {
    return (
      <>
        {errorNote}
        <PlanExecution
          plan={running}
          cycle={cycle}
          cases={planProgress(running, tests, cases, runs, tagsOf).manual}
          onRecord={(caseId, result) => update(recordInCycle(running, cycle.id, caseId, result, userEmail))}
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
          const id = plan ? plan.id : `plan-${now}`;
          const next = plan
            ? plans.map((p) => (p.id === plan.id ? { ...p, ...fields, updatedAt: now } : p))
            : [...plans, { id, key: nextPlanKey(plans), ...fields, createdAt: now, updatedAt: now }];
          if (!save(next)) return;
          setEditing(null);
          // A new plan opens on its detail page, the next place you would go.
          setViewing(id);
        }}
      />
    );
  }

  const open = viewing && plans.find((p) => p.id === viewing);
  if (open) {
    return (
      <>
        {errorNote}
        <PlanDetail
          plan={open}
          tests={tests}
          cases={cases}
          folders={folders}
          tab={detailTab}
          onTab={setDetailTab}
          onUpdate={update}
          onReloadCases={reloadCases}
          onStartCycle={(name) => beginCycle(open, name)}
          onDeleteCycle={(cycleId) => update(removeCycle(open, cycleId))}
          onExecute={(cycleId) => {
            reloadCases();
            setExecuting({ planId: open.id, cycleId });
          }}
          onBack={() => {
            setViewing(null);
            setError(null);
          }}
          onEdit={() => setEditing(open.id)}
          onDelete={() => removePlans([open.id]) && setViewing(null)}
        />
      </>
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
              onOpen={() => {
                setDetailTab("cases");
                setViewing(plan.id);
              }}
              onRun={(list) => onRun(list, plan.name)}
              onDelete={() => removePlans([plan.id])}
              onShare={() => copyPlanLink(plan)}
              onExecute={() => executeLatest(plan)}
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
function PlanCard({ plan, progress: pr, busy, picked, onPick, onOpen, onRun, onDelete, onExecute, onShare }) {
  const picking = typeof picked === "boolean";
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return undefined;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);
  const share = async () => setCopied(await onShare());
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
        <span>
          {plural(pr.total, "test case")} · {new Date(plan.createdAt || plan.updatedAt || Date.now()).toLocaleDateString()}
        </span>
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
      {!picking && (
        // Labels never wrap inside a button; on a narrow card the row wraps
        // instead, with Delete and Share kept apart from the run actions.
        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", marginTop: 2 }}>
          <button type="button" style={{ ...action, color: "var(--tr-rec)" }} onClick={onDelete}>
            Delete
          </button>
          <button type="button" style={action} onClick={share} title="Copy a link that opens this plan for anyone signed in" aria-live="polite">
            {copied ? "✓ Copied" : "🔗 Share"}
          </button>
          <span style={{ flex: 1 }} />
          <button
            type="button"
            style={{ ...action, opacity: busy || !pr.automated.length ? 0.5 : 1 }}
            disabled={busy || !pr.automated.length}
            title={runTitle}
            onClick={() => onRun(pr.automated)}
          >
            ▶ Run
          </button>
          <button
            type="button"
            style={{ ...action, opacity: pr.manual.length ? 1 : 0.5 }}
            disabled={!pr.manual.length}
            title={pr.manual.length ? `Execute ${plural(pr.manual.length, "manual case")} by hand and record each result` : "This plan has no manual cases"}
            onClick={onExecute}
          >
            ✓ Execute manually
          </button>
          <button type="button" style={{ ...primaryButton, whiteSpace: "nowrap" }} onClick={onOpen}>
            Open plan
          </button>
        </div>
      )}
    </section>
  );
}

const action = { ...button, whiteSpace: "nowrap" };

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
