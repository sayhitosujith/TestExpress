import { useMemo, useState } from "react";
import { REPORT_TEMPLATES, buildReport, templateById, toCsv } from "./reportTemplates";
import { EmptyNote, PageHeader, Pill, button, card, cardTitle, input, muted, plural, primaryButton, td, th } from "./viewKit";

// Saved reports are definitions (a template, a name, an optional suite), not
// snapshots, so opening one always shows the current runs. Per-browser, like
// the run history they read: a report saved here could show nothing on a
// machine whose browser holds no runs.
const STORAGE_KEY = "trReports.v1";

const loadSaved = () => {
  try {
    const list = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
};

const persist = (list) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Full storage loses the save, not the report on screen.
  }
};

const fileSlug = (name) => String(name || "report").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "report";

/** The tab strip: My reports and Templates, with counts. */
function Tabs({ tab, onTab, counts }) {
  const tabs = [
    { id: "mine", label: "My reports", count: counts.mine },
    { id: "templates", label: "Templates", count: counts.templates },
  ];
  return (
    <div role="tablist" style={{ display: "flex", gap: 18, borderBottom: "1px solid var(--tr-border)" }}>
      {tabs.map((t) => {
        const active = tab === t.id;
        return (
          <button
            key={t.id}
            role="tab"
            aria-selected={active}
            onClick={() => onTab(t.id)}
            style={{
              background: "none",
              border: "none",
              borderBottom: `2px solid ${active ? "var(--tr-text)" : "transparent"}`,
              padding: "8px 2px",
              marginBottom: -1,
              cursor: "pointer",
              fontFamily: "inherit",
              fontSize: 13,
              fontWeight: active ? 700 : 500,
              color: active ? "var(--tr-text)" : "var(--tr-dim)",
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            {t.label}
            <Pill color={active ? "var(--tr-text)" : "var(--tr-dim)"}>{t.count}</Pill>
          </button>
        );
      })}
    </div>
  );
}

/** One report, open: its filter, its table, and what can be done with it. */
function ReportDetail({ report, saved, ctx, suites, onChange, onSave, onDelete, onBack, onDownload }) {
  const built = useMemo(() => buildReport(report, ctx), [report, ctx]);
  const template = templateById(report.templateId);
  if (!built) {
    return <EmptyNote>This report's template no longer exists. Delete it and create it again from Templates.</EmptyNote>;
  }
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <button style={button} onClick={onBack}>← Back</button>
        <input
          style={{ ...input, fontSize: 14, fontWeight: 700, minWidth: 240 }}
          value={report.name}
          onChange={(e) => onChange({ name: e.target.value })}
          aria-label="Report name"
        />
        <select style={input} value={report.suiteId || ""} onChange={(e) => onChange({ suiteId: e.target.value })} aria-label="Suite">
          <option value="">All suites</option>
          {suites.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <span style={{ flex: 1 }} />
        {!saved && (
          <button style={primaryButton} onClick={onSave} disabled={!report.name.trim()}>
            Save to My reports
          </button>
        )}
        <button
          style={button}
          onClick={() => onDownload(toCsv(built), `${fileSlug(report.name)}-${new Date().toISOString().slice(0, 10)}.csv`, "text/csv;charset=utf-8")}
        >
          Download CSV
        </button>
        {saved && (
          <button style={{ ...button, color: "var(--tr-rec)" }} onClick={onDelete}>
            Delete
          </button>
        )}
      </div>
      <div style={muted}>
        {template.name} · {template.description} Live: reflects the runs in this browser now.
      </div>
      <section style={{ ...card, padding: 0, overflow: "auto" }} aria-label={report.name}>
        {!built.rows.length ? (
          <div style={{ ...muted, fontSize: 13, padding: 24, textAlign: "center" }}>Nothing to report for this selection.</div>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr>
                {built.columns.map((c) => (
                  <th key={c.key} style={th}>
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {built.rows.map((r, i) => (
                <tr key={i}>
                  {built.columns.map((c) => (
                    <td key={c.key} style={td}>
                      {r[c.key] == null ? "—" : String(r[c.key])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

/**
 * Project → Reports: reports built from templates over the recorded tests and
 * their runs. Pick a template, narrow it to a suite, save it under a name, and
 * download it as CSV. Saved reports are live: they recompute from the current
 * runs every time they are opened.
 *
 * @param {object} props
 * @param {object[]} props.tests the recorded tests.
 * @param {Object<string, object[]>} props.runs run history per test id.
 * @param {{id: string, name: string}[]} props.suites every suite, named "Project › Suite".
 * @param {(suiteId: string) => string} props.suiteNameOf a suite's display name.
 * @param {(test: object) => string[]} props.tagsOf a test's tags.
 * @param {(content: string, fileName: string, mime: string) => void} props.onDownload saves a file.
 */
export default function ReportsView({ tests, runs, suites, suiteNameOf, tagsOf, onDownload }) {
  const [saved, setSaved] = useState(loadSaved);
  const [tab, setTab] = useState(() => (loadSaved().length ? "mine" : "templates"));
  // The report open in the detail pane: a saved one (has an id) or an unsaved
  // draft from a template.
  const [open, setOpen] = useState(null);
  const ctx = useMemo(() => ({ tests, runs, suiteNameOf, tagsOf }), [tests, runs, suiteNameOf, tagsOf]);

  const write = (list) => {
    setSaved(list);
    persist(list);
  };

  const change = (patch) => {
    const next = { ...open, ...patch };
    setOpen(next);
    if (next.id) write(saved.map((r) => (r.id === next.id ? next : r)));
  };

  const save = () => {
    const report = { ...open, name: open.name.trim(), id: `rpt-${Date.now().toString(36)}`, createdAt: Date.now() };
    write([report, ...saved]);
    setOpen(report);
    setTab("mine");
  };

  const remove = () => {
    if (!window.confirm(`Delete the report "${open.name}"?`)) return;
    write(saved.filter((r) => r.id !== open.id));
    setOpen(null);
  };

  const suiteLabel = (id) => (id ? (suites.find((s) => s.id === id) || {}).name || "Deleted suite" : "All suites");

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <PageHeader
        title="Reports"
        subtitle="Reports built from your tests and runs. Start from a template, narrow it to a suite, save it, and download it as CSV."
      />
      {open ? (
        <ReportDetail
          report={open}
          saved={!!open.id}
          ctx={ctx}
          suites={suites}
          onChange={change}
          onSave={save}
          onDelete={remove}
          onBack={() => setOpen(null)}
          onDownload={onDownload}
        />
      ) : (
        <>
          <Tabs tab={tab} onTab={setTab} counts={{ mine: saved.length, templates: REPORT_TEMPLATES.length }} />
          {tab === "mine" ? (
            !saved.length ? (
              <EmptyNote>
                No saved reports yet. Open one from <b>Templates</b> and choose <b>Save to My reports</b>.
              </EmptyNote>
            ) : (
              <section style={{ ...card, padding: 0 }}>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead>
                    <tr>
                      <th style={th}>Report</th>
                      <th style={th}>Template</th>
                      <th style={th}>Suite</th>
                      <th style={th}>Created</th>
                    </tr>
                  </thead>
                  <tbody>
                    {saved.map((r) => (
                      <tr key={r.id} onClick={() => setOpen(r)} style={{ cursor: "pointer" }}>
                        <td style={{ ...td, color: "var(--tr-text)", fontWeight: 600 }}>{r.name}</td>
                        <td style={td}>{(templateById(r.templateId) || { name: "—" }).name}</td>
                        <td style={td}>{suiteLabel(r.suiteId)}</td>
                        <td style={td}>{new Date(r.createdAt).toLocaleDateString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 12 }}>
              {REPORT_TEMPLATES.map((t) => (
                <section key={t.id} style={{ ...card, display: "flex", flexDirection: "column", gap: 8 }} aria-label={t.name}>
                  <div style={cardTitle}>{t.name}</div>
                  <div style={{ ...muted, fontSize: 12, flex: 1 }}>{t.description}</div>
                  <div>
                    <button style={button} onClick={() => setOpen({ name: t.name, templateId: t.id, suiteId: "" })}>
                      Open
                    </button>
                  </div>
                </section>
              ))}
            </div>
          )}
          <div style={muted}>{plural(tests.length, "test")} available to report on.</div>
        </>
      )}
    </div>
  );
}
