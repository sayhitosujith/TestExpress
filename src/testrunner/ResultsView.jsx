import { useMemo, useState } from "react";
import { Pill, card, fmtDuration, input, muted } from "./viewKit";

/**
 * The Results page: every execution, newest first, grouped by day, with
 * filters, headline figures and three layouts.
 *
 * An execution is a batch (a suite, plan or Run-all pass) or a lone test run,
 * as ./dashboardStats' recentExecutions builds them, so this page, the
 * Dashboard's trend and its Recent Executions table always count the same runs.
 *
 * The per-test table, the failing-steps summary and the report download depend
 * on TestRunner internals (run storage, screenshots, the report generator), so
 * they arrive as ready-made elements rather than being rebuilt here.
 *
 * @param {object} props
 * @param {object[]} props.executions every execution, newest first.
 * @param {(execution: object) => void} props.onOpenRun opens a run's test.
 * @param {React.ReactNode} [props.actions] header buttons (the report download).
 * @param {React.ReactNode} [props.notice] shown above the runs (what is failing).
 * @param {React.ReactNode} props.table the per-test table, for the Table layout.
 * @param {"rich"|"compact"|"table"} [props.initialLayout] the layout to open in.
 */
export default function ResultsView({ executions, onOpenRun, actions, notice, table, initialLayout = "rich" }) {
  const [status, setStatus] = useState("all"); // all | passed | failed
  const [where, setWhere] = useState("all"); // all | local | remote
  const [layout, setLayout] = useState(initialLayout); // rich | compact | table
  const [perPage, setPerPage] = useState(20);
  const [page, setPage] = useState(0);
  // Read once per render: the relative times only need to be as fresh as the
  // last run that landed, and a landing run re-renders this anyway.
  const now = Date.now();

  const counts = useMemo(() => countRuns(executions), [executions]);
  const shown = useMemo(
    () => executions.filter((e) => matchesStatus(e, status) && matchesWhere(e, where)),
    [executions, status, where],
  );
  const pages = Math.max(1, Math.ceil(shown.length / perPage));
  const current = Math.min(page, pages - 1);
  const slice = shown.slice(current * perPage, (current + 1) * perPage);
  const filter = (set) => (value) => {
    set(value);
    setPage(0);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 18, fontWeight: 800, color: "var(--tr-text)", marginRight: 6 }}>
          <ChartGlyph /> Test Results
        </span>
        {layout !== "table" && (
          <>
            <ChipGroup
              value={status}
              onChange={filter(setStatus)}
              options={[
                { id: "all", label: `All ${counts.all}` },
                { id: "passed", label: `Passed ${counts.passed}`, color: "var(--tr-pass)" },
                { id: "failed", label: `Failed ${counts.failed}`, color: "var(--tr-rec)" },
              ]}
            />
            <span aria-hidden="true" style={{ ...muted, fontSize: 13 }}>⏷</span>
            <ChipGroup
              value={where}
              onChange={filter(setWhere)}
              options={[
                { id: "all", label: `All ${counts.all}` },
                { id: "local", label: `▷ Local ${counts.local}`, title: "Played in this browser (the in-page engine)" },
                { id: "remote", label: `☁ Remote ${counts.remote}`, title: "Played by Playwright on the backend" },
              ]}
            />
          </>
        )}
        <span style={{ flex: 1 }} />
        <span style={muted}>{counts.all} runs</span>
        {actions}
      </div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <Stat value={counts.all} label="Total Runs" />
        <Stat value={counts.avgRate == null ? "—" : `${counts.avgRate}%`} label="Avg Pass Rate" color={rateColor(counts.avgRate)} />
        <Stat value={counts.failed} label="Failed" color={counts.failed ? "var(--tr-rec)" : undefined} />
        <Stat value={fmtDuration(counts.avgMs)} label="Avg Duration" />
        {/* A green suite the healer keeps patching is about to go red all at
            once, so repairs earn a figure of their own when there are any. */}
        {counts.healed > 0 && <Stat value={counts.healed} label="Locators Healed" color="var(--tr-info)" />}
      </div>

      {notice}

      <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 8 }}>
        <span style={muted}>View</span>
        <ChipGroup
          value={layout}
          onChange={setLayout}
          options={[
            { id: "rich", label: "Rich" },
            { id: "compact", label: "Compact" },
            { id: "table", label: "Table", title: "One row per test case, with its run history" },
          ]}
        />
      </div>

      {layout === "table" ? (
        table
      ) : !shown.length ? (
        <div style={{ ...card, ...muted, fontSize: 13, textAlign: "center", padding: 28 }}>
          {executions.length ? "No runs match these filters." : "Nothing has run yet. Every run collects here."}
        </div>
      ) : (
        <>
          {byDay(slice, now).map((day) => (
            <section key={day.key} aria-label={day.label} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <div style={{ ...muted, fontWeight: 700, letterSpacing: 0.4, display: "flex", alignItems: "center", gap: 8 }}>
                <span>
                  {day.label} <span style={{ fontWeight: 400 }}>· {day.runs.length} run{day.runs.length === 1 ? "" : "s"}</span>
                </span>
                <span style={{ flex: 1, height: 1, background: "var(--tr-border)" }} />
              </div>
              {day.runs.map((e) =>
                layout === "rich" ? (
                  <RunCard key={e.id} run={e} now={now} onOpen={() => onOpenRun(e)} />
                ) : (
                  <RunRow key={e.id} run={e} now={now} onOpen={() => onOpenRun(e)} />
                ),
              )}
            </section>
          ))}
          <Pager
            page={current}
            pages={pages}
            perPage={perPage}
            total={shown.length}
            onPage={setPage}
            onPerPage={(n) => {
              setPerPage(n);
              setPage(0);
            }}
          />
        </>
      )}
    </div>
  );
}

const LOCAL = "";
const isLocal = (e) => e.browsers.length > 0 && e.browsers.every((b) => b === LOCAL);
const isRemote = (e) => e.browsers.some((b) => b !== LOCAL);
const matchesStatus = (e, s) => s === "all" || (s === "failed" ? e.status === "failed" : e.status === "passed");
const matchesWhere = (e, w) => w === "all" || (w === "local" ? isLocal(e) : isRemote(e));
const rateOf = (e) => (e.passed + e.failed ? (e.passed / (e.passed + e.failed)) * 100 : null);
const rateColor = (rate) => (rate == null ? undefined : rate === 100 ? "var(--tr-pass)" : rate < 80 ? "var(--tr-rec)" : "var(--tr-warn)");

/**
 * The header's figures. The average pass rate is the mean of each run's own
 * rate, so a single 200-test pass cannot drown out twenty small red ones.
 */
function countRuns(executions) {
  const rates = executions.map(rateOf).filter((r) => r != null);
  const timed = executions.filter((e) => e.durationMs);
  return {
    all: executions.length,
    passed: executions.filter((e) => e.status === "passed").length,
    failed: executions.filter((e) => e.status === "failed").length,
    local: executions.filter(isLocal).length,
    remote: executions.filter(isRemote).length,
    avgRate: rates.length ? Math.round(rates.reduce((a, b) => a + b, 0) / rates.length) : null,
    avgMs: timed.length ? Math.round(timed.reduce((n, e) => n + e.durationMs, 0) / timed.length) : 0,
    healed: executions.reduce((n, e) => n + (e.healed || 0), 0),
  };
}

const DAY_MS = 86_400_000;
const startOfDay = (ts) => new Date(ts).setHours(0, 0, 0, 0);

/** Runs grouped under "TODAY", "YESTERDAY" or "MON 30 NOV", in the order given. */
function byDay(runs, now) {
  const today = startOfDay(now);
  const groups = [];
  runs.forEach((e) => {
    const key = startOfDay(e.startedAt);
    let g = groups[groups.length - 1];
    if (!g || g.key !== key) {
      const label =
        key === today
          ? "TODAY"
          : key === today - DAY_MS
            ? "YESTERDAY"
            : new Date(key).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" }).replace(/,/g, "").toUpperCase();
      g = { key, label, runs: [] };
      groups.push(g);
    }
    g.runs.push(e);
  });
  return groups;
}

/** "27 Nov · 17:08 · 5d ago". */
function stamp(ts, now) {
  const d = new Date(ts);
  const date = d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
  const time = d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  const diff = now - ts;
  const rel =
    diff < 60_000 ? "just now" : diff < 3_600_000 ? `${Math.floor(diff / 60_000)}m ago` : diff < DAY_MS ? `${Math.floor(diff / 3_600_000)}h ago` : `${Math.floor(diff / DAY_MS)}d ago`;
  return `${date} · ${time} · ${rel}`;
}

const STATUS = {
  passed: { label: "✓ Passed", color: "var(--tr-pass)" },
  failed: { label: "✕ Failed", color: "var(--tr-rec)" },
  stopped: { label: "■ Stopped", color: "var(--tr-warn)" },
  running: { label: "● Running", color: "var(--tr-info)" },
};

const engineName = (b) => (b === LOCAL ? "In-page" : { chromium: "Chromium", firefox: "Firefox", webkit: "WebKit" }[b] || b);

/** The tags under a run's name: where it ran, on what, and why it ran. */
function RunTags({ run }) {
  const tag = (children, color, title) => (
    <Pill color={color} title={title}>
      {children}
    </Pill>
  );
  return (
    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
      {isLocal(run) ? tag("▷ Local", undefined, "Played in this browser") : tag("☁ Remote", undefined, "Played by Playwright on the backend")}
      {run.browsers.filter((b) => b !== LOCAL).map((b) => tag(engineName(b), "var(--tr-info)"))}
      {run.engines.map((e) => tag(`⚙ ${e}`, undefined, "The Skills engine and version that ran it"))}
      {run.source && tag(run.source === "Scheduled" ? "⏲ Scheduled" : run.source, run.source === "Scheduled" ? "var(--tr-warn)" : undefined)}
      {run.healed > 0 && tag(`✦ Healed ${run.healed}`, "var(--tr-nav)", "Locators repaired during this run")}
    </div>
  );
}

/** The run's pass rate as a ring; a dash when nothing reported. */
function RunRing({ run, size = 44 }) {
  const rate = rateOf(run);
  const r = size / 2 - 3;
  const c = 2 * Math.PI * r;
  const color = rate == null ? "var(--tr-border-strong)" : run.failed ? "var(--tr-rec)" : "var(--tr-pass)";
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={rate == null ? "No results" : `${Math.round(rate)}% passed`} style={{ flexShrink: 0 }}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--tr-track)" strokeWidth="3" />
      {rate != null && (
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray={`${(c * rate) / 100} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      )}
      <text x="50%" y="50%" dy="0.35em" textAnchor="middle" fontSize={size / 4} fontWeight="800" fill={color}>
        {rate == null ? "–" : `${Math.round(rate)}%`}
      </text>
    </svg>
  );
}

/** Passed and failed as one bar, so the share that failed reads at a glance. */
function RunBar({ run }) {
  const ran = run.passed + run.failed;
  return (
    <div style={{ flex: 1, minWidth: 60, height: 4, borderRadius: 2, background: "var(--tr-track)", overflow: "hidden", display: "flex" }}>
      {ran > 0 && (
        <>
          <div style={{ flex: run.passed, background: "var(--tr-pass)" }} />
          <div style={{ flex: run.failed, background: "var(--tr-rec)" }} />
          <div style={{ flex: run.skipped, background: "transparent" }} />
        </>
      )}
    </div>
  );
}

/** "✓ 4  ✕ 1  · 5 total  ⏱ 33.3s". */
function RunCounts({ run }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 12, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
      <span style={{ color: "var(--tr-pass)", fontWeight: 700 }}>✓ {run.passed}</span>
      {run.failed > 0 && <span style={{ color: "var(--tr-rec)", fontWeight: 700 }}>✕ {run.failed}</span>}
      {run.skipped > 0 && <span style={muted}>{run.skipped} skipped</span>}
      <span style={muted}>· {run.total} total</span>
      <span style={{ fontWeight: 700, color: "var(--tr-text-2)" }}>⏱ {fmtDuration(run.durationMs)}</span>
    </span>
  );
}

const rowButton = {
  ...card,
  display: "flex",
  alignItems: "center",
  gap: 14,
  width: "100%",
  textAlign: "left",
  cursor: "pointer",
  font: "inherit",
  color: "inherit",
};

/** A run as a card: ring, name, when, what ran, the bar and its tags. */
function RunCard({ run, now, onOpen }) {
  const st = STATUS[run.status];
  return (
    <button type="button" style={rowButton} onClick={onOpen} title="Open this run's test">
      <RunRing run={run} />
      <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 6 }}>
        <span style={{ display: "flex", alignItems: "baseline", gap: 8, minWidth: 0 }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: "var(--tr-text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{run.label}</span>
          <span style={{ ...muted, whiteSpace: "nowrap" }}>{stamp(run.startedAt, now)}</span>
          <span style={{ flex: 1 }} />
          <Pill color={st.color}>{st.label}</Pill>
        </span>
        <span style={{ ...muted, fontFamily: "ui-monospace, Menlo, Consolas, monospace" }}>
          › {run.source === "Single test" ? "Single test run" : `${run.source || "Run"}: ${run.label}`}
        </span>
        <span style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <RunBar run={run} />
          <RunCounts run={run} />
        </span>
        <RunTags run={run} />
      </span>
      <span aria-hidden="true" style={{ ...muted, fontSize: 14 }}>›</span>
    </button>
  );
}

/** A run on one line, for scanning many at once. */
function RunRow({ run, now, onOpen }) {
  const st = STATUS[run.status];
  return (
    <button type="button" style={{ ...rowButton, padding: "8px 14px", gap: 12 }} onClick={onOpen} title="Open this run's test">
      <RunRing run={run} size={30} />
      <span style={{ flex: "1 1 200px", minWidth: 0, fontSize: 13, fontWeight: 700, color: "var(--tr-text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{run.label}</span>
      <span style={{ ...muted, whiteSpace: "nowrap" }}>{stamp(run.startedAt, now)}</span>
      <RunCounts run={run} />
      <Pill color={st.color}>{st.label}</Pill>
    </button>
  );
}

/** One headline figure in a bordered chip. */
function Stat({ value, label, color }) {
  return (
    <span style={{ ...card, padding: "6px 12px", display: "inline-flex", alignItems: "baseline", gap: 6 }}>
      <span style={{ fontSize: 14, fontWeight: 800, color: color || "var(--tr-text)" }}>{value}</span>
      <span style={muted}>{label}</span>
    </span>
  );
}

/** A row of toggle chips, one pressed. */
function ChipGroup({ value, onChange, options }) {
  return (
    <span style={{ display: "inline-flex", gap: 4, flexWrap: "wrap" }}>
      {options.map((o) => {
        const on = value === o.id;
        return (
          <button
            key={o.id}
            type="button"
            title={o.title}
            aria-pressed={on}
            onClick={() => onChange(o.id)}
            style={{
              fontSize: 12,
              fontWeight: on ? 700 : 500,
              padding: "4px 10px",
              borderRadius: 999,
              cursor: "pointer",
              border: `1px solid ${on ? "var(--tr-border-strong)" : "transparent"}`,
              background: on ? "var(--tr-panel)" : "transparent",
              color: on ? "var(--tr-text)" : o.color || "var(--tr-dim)",
            }}
          >
            {o.label}
          </button>
        );
      })}
    </span>
  );
}

const PAGE_SIZES = [10, 20, 50, 100];

/** Rows per page on the left; where you are and Prev/Next on the right. */
function Pager({ page, pages, perPage, total, onPage, onPerPage }) {
  const navBtn = (label, to, disabled) => (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onPage(to)}
      style={{ background: "none", border: "none", font: "inherit", fontSize: 12, cursor: disabled ? "default" : "pointer", color: disabled ? "var(--tr-border-strong)" : "var(--tr-text-2)" }}
    >
      {label}
    </button>
  );
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", padding: "4px 2px" }}>
      <label style={{ ...muted, display: "inline-flex", alignItems: "center", gap: 6 }}>
        Rows per page
        <select style={{ ...input, padding: "3px 6px", fontSize: 12 }} value={perPage} onChange={(e) => onPerPage(Number(e.target.value))}>
          {PAGE_SIZES.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </label>
      <span style={{ flex: 1 }} />
      <span style={muted}>
        Showing {page * perPage + 1}–{Math.min(total, (page + 1) * perPage)} of {total} runs
      </span>
      {navBtn("«", 0, page === 0)}
      {navBtn("‹ Prev", page - 1, page === 0)}
      <span style={{ fontSize: 12, color: "var(--tr-text-2)" }}>
        Page <b>{page + 1}</b> of {pages}
      </span>
      {navBtn("Next ›", page + 1, page >= pages - 1)}
      {navBtn("»", pages - 1, page >= pages - 1)}
    </div>
  );
}

function ChartGlyph() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M3 3v18h18" />
      <path d="M8 17V11M13 17V7M18 17v-4" />
    </svg>
  );
}
