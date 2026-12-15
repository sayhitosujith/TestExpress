import { useCallback, useMemo, useRef, useState } from "react";
import {
  latestPerTest,
  lifecycleStats,
  recentExecutions,
  suitePassRates,
  verdictStats,
} from "./dashboardStats";
import { card, cardTitle, fmtDuration, linkBtn, muted, pct } from "./viewKit";
import { executionEngines } from "./engines";

/**
 * The Test Runner's landing view: the workspace at a glance before you pick a
 * test.
 *
 * Its own file, like PerformanceModal, and styled from the --tr-* custom
 * properties rather than TestRunner's `S` object, so it follows both themes
 * and the Super Admin's theme colour without importing the whole style sheet.
 * Every figure comes from ./dashboardStats, so it can be checked without rendering.
 */

/** How many executions the trend plots, oldest on the left. */
const TREND_LIMIT = 20;
const RECENT_LIMIT = 5;



const fmtAgo = (ts, now) => {
  const diff = now - ts;
  if (diff < 60_000) return "just now";
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} min ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  return new Date(ts).toLocaleDateString();
};

/**
 * A tile that opens the tests behind its number. A button rather than a div
 * with onClick so it is reachable by keyboard; the reset strips the browser's
 * button chrome so the card keeps its look.
 */
function DrillTile({ style, onOpen, hint, children }) {
  return (
    <button
      type="button"
      className="tr-drill"
      onClick={onOpen}
      title={hint}
      style={{ ...style, font: "inherit", textAlign: "left", cursor: "pointer", width: "100%" }}
    >
      {children}
    </button>
  );
}

/** One headline number with a caption under it; opens the tests it counts. */
function StatTile({ label, value, caption, color, onOpen }) {
  return (
    <DrillTile style={card} onOpen={onOpen} hint={`Show the ${label.toLowerCase()} in Results`}>
      <div style={muted}>{label}</div>
      <div style={{ fontSize: 26, fontWeight: 800, color: color || "var(--tr-text)", margin: "4px 0 2px" }}>
        {value}
      </div>
      <div style={muted}>{caption}</div>
    </DrillTile>
  );
}

/**
 * The lifecycle bar and its four counts. Each segment's label sits in the tile
 * below it, so the bar's colours are never the only way to tell them apart.
 */
function TestStatus({ stats, total, onOpen }) {
  return (
    <section style={card} aria-label="Test status">
      <div style={cardTitle}>Test Status</div>
      <div style={{ ...muted, marginBottom: 12 }}>Authoring status across {total} tests</div>
      <div
        role="img"
        aria-label={stats.map((s) => `${s.label} ${s.count}`).join(", ")}
        style={{ display: "flex", gap: 2, height: 8, borderRadius: 4, overflow: "hidden", background: "var(--tr-track)" }}
      >
        {stats
          .filter((s) => s.count)
          .map((s) => (
            <div key={s.value} style={{ flex: s.count, background: s.color }} title={`${s.label}: ${s.count}`} />
          ))}
      </div>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))",
          gap: 10,
          marginTop: 12,
        }}
      >
        {stats.map((s) => (
          <DrillTile
            key={s.value}
            style={{ background: "transparent", border: "1px solid var(--tr-border)", borderRadius: 8, padding: "8px 12px" }}
            onOpen={() => onOpen(s.value)}
            hint={`Show the ${s.label.toLowerCase()} tests in Results`}
          >
            <div style={{ ...muted, display: "flex", alignItems: "center", gap: 6 }}>
              <span style={{ width: 8, height: 8, borderRadius: 4, background: s.color }} />
              {s.label}
            </div>
            <div style={{ fontSize: 18, fontWeight: 800, color: "var(--tr-text)" }}>
              {s.count} <span style={{ ...muted, fontWeight: 400 }}>{pct(s.count, total)}%</span>
            </div>
          </DrillTile>
        ))}
      </div>
    </section>
  );
}

/**
 * A smooth SVG path through `pts`, by monotone cubic interpolation
 * (Fritsch–Carlson).
 *
 * Monotone rather than a plain spline because a plain spline overshoots: between
 * a run of 10 and a run of 1 it dips below 1, and between two zero runs next to
 * a busy one it dips below zero, drawing results that never happened. This
 * curve never leaves the range of the two points it joins.
 *
 * @param {{x: number, y: number}[]} pts at least two points, x ascending.
 * @returns {string} an SVG path `d`, starting with M.
 */
function monotonePath(pts) {
  const n = pts.length;
  const dx = [];
  const m = [];
  for (let i = 0; i < n - 1; i += 1) {
    dx.push(pts[i + 1].x - pts[i].x);
    m.push((pts[i + 1].y - pts[i].y) / dx[i]);
  }
  const t = pts.map((_, i) => {
    if (i === 0) return m[0];
    if (i === n - 1) return m[n - 2];
    return m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2;
  });
  for (let i = 0; i < n - 1; i += 1) {
    if (m[i] === 0) {
      t[i] = 0;
      t[i + 1] = 0;
    } else {
      const a = t[i] / m[i];
      const b = t[i + 1] / m[i];
      const h = a * a + b * b;
      if (h > 9) {
        const k = 3 / Math.sqrt(h);
        t[i] = k * a * m[i];
        t[i + 1] = k * b * m[i];
      }
    }
  }
  let d = `M${pts[0].x},${pts[0].y}`;
  for (let i = 0; i < n - 1; i += 1) {
    const h = dx[i] / 3;
    d += ` C${pts[i].x + h},${pts[i].y + t[i] * h} ${pts[i + 1].x - h},${pts[i + 1].y - t[i + 1] * h} ${pts[i + 1].x},${pts[i + 1].y}`;
  }
  return d;
}

// Fixed hues rather than --tr-pass, which follows the theme colour: in this
// chart green, red and violet must stay apart whatever the Super Admin picks.
const TREND = { pass: "#22c55e", fail: "#ef4444", skip: "#64748b", rate: "#a78bfa" };

/**
 * A ref for an element and its current pixel width, kept live with a
 * ResizeObserver.
 *
 * The trend draws at its real width rather than scaling a fixed viewBox: in a
 * half-width card a scaled chart either shrinks its 10px labels to unreadable or
 * grows its height with the screen.
 *
 * @param {number} fallback the width used before the first measurement.
 * @returns {[(el: HTMLElement|null) => void, number]}
 */
function useWidth(fallback) {
  const [width, setWidth] = useState(fallback);
  const observer = useRef(null);
  const ref = useCallback((el) => {
    if (observer.current) observer.current.disconnect();
    observer.current = null;
    if (!el || typeof ResizeObserver === "undefined") return;
    observer.current = new ResizeObserver(([entry]) => {
      const w = Math.floor(entry.contentRect.width);
      if (w > 0) setWidth(w);
    });
    observer.current.observe(el);
  }, []);
  return [ref, width];
}

/** Pass rate in percent to one decimal, as the tooltip shows it; 0 when nothing ran. */
const passRate = (e) => (e.passed + e.failed ? Math.round((e.passed / (e.passed + e.failed)) * 1000) / 10 : 0);

/**
 * Passed and failed counts across the last executions as stacked smooth areas,
 * with the pass rate as a line on its own 0–100 axis at the right.
 *
 * One execution per point (#1 is the oldest shown), the same executions the
 * Recent Executions table lists. The red area is the execution's total and the
 * green area its passes painted over it, so the red band showing above green is
 * the failures. Hovering a column opens a readout with every figure, so the two
 * axes never have to be read against each other.
 */
function ExecutionTrend({ executions }) {
  const [hover, setHover] = useState(null);
  const [box, W] = useWidth(520);
  const H = 190;
  const pad = { l: 34, r: 34, t: 10, b: 24 };
  const n = executions.length;
  const step = Math.max(1, Math.ceil(Math.max(1, ...executions.map((e) => e.passed + e.failed)) / 4));
  const top = step * 4;
  const x = (i) => (n === 1 ? (pad.l + W - pad.r) / 2 : pad.l + (i * (W - pad.l - pad.r)) / (n - 1));
  const yAt = (v, max) => pad.t + (H - pad.t - pad.b) * (1 - v / max);
  const y = (v) => yAt(v, top);
  const yRate = (v) => yAt(v, 100);
  const base = y(0);
  const totals = executions.map((e, i) => ({ x: x(i), y: y(e.passed + e.failed) }));
  const passes = executions.map((e, i) => ({ x: x(i), y: y(e.passed) }));
  const rates = executions.map((e, i) => ({ x: x(i), y: yRate(passRate(e)) }));
  const area = (pts) => `${monotonePath(pts)} L${pts[n - 1].x},${base} L${pts[0].x},${base} Z`;
  // Label every run when there is room, else every 2nd or 3rd: "#20" needs ~28px.
  const every = n > 1 ? Math.max(1, Math.ceil(28 / ((W - pad.l - pad.r) / (n - 1)))) : 1;
  const grid = { stroke: "var(--tr-border)", strokeWidth: 1, strokeDasharray: "3 3" };
  const axisText = { fontSize: 10, fill: "var(--tr-dim)" };

  return (
    <section style={{ ...card, minWidth: 0 }} aria-label="Execution trend">
      <div style={{ ...cardTitle, marginBottom: 8 }}>Execution Trend</div>
      {!n ? (
        <div style={muted}>Nothing has run yet.</div>
      ) : (
        <div ref={box} style={{ position: "relative", minWidth: 0, overflow: "hidden" }}>
          <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} style={{ display: "block" }} role="img" aria-label={`Passed, failed and pass rate across the last ${n} executions`}>
            {[0, 1, 2, 3, 4].map((k) => (
              <g key={k}>
                <line x1={pad.l} x2={W - pad.r} y1={y(k * step)} y2={y(k * step)} {...grid} strokeDasharray={k ? grid.strokeDasharray : undefined} />
                <text x={pad.l - 6} y={y(k * step) + 3} textAnchor="end" {...axisText}>{k * step}</text>
                <text x={W - pad.r + 6} y={y(k * step) + 3} textAnchor="start" {...axisText}>{k * 25}</text>
              </g>
            ))}
            {executions.map((e, i) => (
              <line key={e.id} x1={x(i)} x2={x(i)} y1={pad.t} y2={base} {...grid} />
            ))}
            <line x1={pad.l} x2={pad.l} y1={pad.t} y2={base} stroke="var(--tr-border-strong)" strokeWidth="1" />
            <line x1={W - pad.r} x2={W - pad.r} y1={pad.t} y2={base} stroke="var(--tr-border-strong)" strokeWidth="1" />
            {n > 1 && (
              <>
                <path d={area(totals)} fill={TREND.fail} fillOpacity="0.3" />
                <path d={monotonePath(totals)} fill="none" stroke={TREND.fail} strokeOpacity="0.8" strokeWidth="1.5" />
                {/* Panel first, so the red underneath does not tint the green. */}
                <path d={area(passes)} fill="var(--tr-panel)" />
                <path d={area(passes)} fill={TREND.pass} fillOpacity="0.35" />
                <path d={monotonePath(passes)} fill="none" stroke={TREND.pass} strokeWidth="1.5" />
                <path d={monotonePath(rates)} fill="none" stroke={TREND.rate} strokeWidth="2" />
              </>
            )}
            {executions.map((e, i) =>
              i % every === (n - 1) % every ? (
                <text key={e.id} x={x(i)} y={H - 6} textAnchor="middle" {...axisText}>#{i + 1}</text>
              ) : null,
            )}
            {(hover != null || n === 1) &&
              (() => {
                const i = hover == null ? 0 : hover;
                const dot = (cy, fill) => <circle cx={x(i)} cy={cy} r="4" fill={fill} stroke="var(--tr-panel)" strokeWidth="2" />;
                return (
                  <g pointerEvents="none">
                    <line x1={x(i)} x2={x(i)} y1={pad.t} y2={base} stroke="var(--tr-border-strong)" strokeWidth="1" />
                    {dot(totals[i].y, TREND.fail)}
                    {dot(passes[i].y, TREND.pass)}
                    {dot(rates[i].y, TREND.rate)}
                  </g>
                );
              })()}
            {/* Hit targets: a full-height column per execution, wider than the point. */}
            {executions.map((e, i) => {
              const half = n === 1 ? (W - pad.l - pad.r) / 2 : (W - pad.l - pad.r) / (n - 1) / 2;
              return (
                <rect
                  key={e.id}
                  x={x(i) - half}
                  y={pad.t}
                  width={half * 2}
                  height={base - pad.t}
                  fill="transparent"
                  onMouseEnter={() => setHover(i)}
                  onMouseLeave={() => setHover(null)}
                />
              );
            })}
          </svg>
          {hover != null && <TrendTooltip index={hover} execution={executions[hover]} left={x(hover) / W} />}
        </div>
      )}
    </section>
  );
}

/**
 * The hover readout beside the hovered column. Placed in percent of the chart's
 * width because the SVG scales with its card; it flips to the column's left in
 * the right third so it never runs off the card.
 */
function TrendTooltip({ index, execution: e, left }) {
  const flip = left > 0.66;
  const row = (label, value, color) => (
    <div style={{ color }}>
      {label} : {value}
    </div>
  );
  return (
    <div
      role="status"
      style={{
        position: "absolute",
        top: 4,
        left: `calc(${left * 100}% ${flip ? "- 12px" : "+ 12px"})`,
        transform: flip ? "translateX(-100%)" : undefined,
        pointerEvents: "none",
        background: "var(--tr-panel)",
        border: "1px solid var(--tr-border)",
        borderRadius: 6,
        boxShadow: "0 4px 14px rgba(15,23,42,0.12)",
        padding: "8px 12px",
        fontSize: 12,
        lineHeight: "20px",
        whiteSpace: "nowrap",
      }}
    >
      <div style={{ color: "var(--tr-text-2)", fontWeight: 600 }} title={e.label}>#{index + 1}</div>
      {row("passed", e.passed, TREND.pass)}
      {row("failed", e.failed, TREND.fail)}
      {row("skipped", e.skipped || 0, TREND.skip)}
      {row("passRate", passRate(e), TREND.rate)}
    </div>
  );
}

/** Each suite's latest-run pass rate, worst first: the release checklist order. */
function SuitePassRates({ rows, onViewAll }) {
  return (
    <section style={card} aria-label="Pass rate by suite">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
        <div style={cardTitle}>Pass rate by suite</div>
        <button type="button" style={linkBtn} onClick={onViewAll}>View all →</button>
      </div>
      <div style={{ ...muted, marginBottom: 12 }}>Latest run · lowest first</div>
      {!rows.length && <div style={muted}>No suite has run yet.</div>}
      {rows.slice(0, 6).map((r) => (
        <div key={r.suite} style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 2fr auto", gap: 12, alignItems: "center", marginBottom: 10 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: "var(--tr-text-2)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={r.suite}>
              {r.suite}
            </div>
            <div style={muted}>{r.ran} of {r.total} run</div>
          </div>
          <div style={{ height: 6, borderRadius: 3, background: "var(--tr-track)", overflow: "hidden" }}>
            <div style={{ width: `${pct(r.passed, r.ran)}%`, height: "100%", background: r.rate < 1 ? "var(--tr-rec)" : "var(--tr-pass)" }} />
          </div>
          <div style={{ textAlign: "right" }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: "var(--tr-text)" }}>{pct(r.passed, r.ran)}%</div>
            <div style={muted}>{r.passed} / {r.ran}</div>
          </div>
        </div>
      ))}
    </section>
  );
}

const STATUS_STYLE = {
  passed: { label: "✓ Passed", color: "var(--tr-pass)" },
  failed: { label: "✕ Failed", color: "var(--tr-rec)" },
  stopped: { label: "■ Stopped", color: "var(--tr-warn)" },
  running: { label: "● Running", color: "var(--tr-info)" },
};

/** Each test's latest execution, a batch per row, as a table. */
function RecentExecutions({ rows, now, onViewAll }) {
  const th = { ...muted, textAlign: "left", fontWeight: 600, padding: "6px 8px", textTransform: "uppercase", letterSpacing: 0.3 };
  const td = { fontSize: 12, color: "var(--tr-text-2)", padding: "8px", borderTop: "1px solid var(--tr-border)", whiteSpace: "nowrap" };
  return (
    <section style={card} aria-label="Recent executions">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
        <div style={cardTitle}>Recent Executions</div>
        <button type="button" style={linkBtn} onClick={onViewAll}>View all →</button>
      </div>
      <div style={{ ...muted, marginBottom: 8 }}>Latest run of each test · full history under View all</div>
      {!rows.length ? (
        <div style={muted}>Nothing has run yet.</div>
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr>
                {["Run", "Passed", "Failed", "Skipped", "Total", "Pass rate", "Duration", "When", "Engine", "Source", "Status"].map((h) => (
                  <th key={h} style={th}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const st = STATUS_STYLE[r.status];
                return (
                  <tr key={r.id}>
                    <td style={{ ...td, fontWeight: 600, maxWidth: 220, overflow: "hidden", textOverflow: "ellipsis" }} title={r.label}>{r.label}</td>
                    <td style={td}>{r.passed}</td>
                    <td style={{ ...td, color: r.failed ? "var(--tr-rec)" : td.color }}>{r.failed}</td>
                    <td style={td}>{r.skipped}</td>
                    <td style={td}>{r.total}</td>
                    <td style={td}>{pct(r.passed, r.passed + r.failed)}%</td>
                    <td style={td}>{fmtDuration(r.durationMs)}</td>
                    <td style={td} title={new Date(r.startedAt).toLocaleString()}>{fmtAgo(r.startedAt, now)}</td>
                    <td style={td}>{executionEngines(r)}</td>
                    <td style={td}>{r.source}</td>
                    <td style={{ ...td, color: st.color, fontWeight: 700 }}>{st.label}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/**
 * The dashboard itself.
 *
 * @param {object} props
 * @param {object[]} props.tests the recorded tests.
 * @param {Object<string, object[]>} props.runs run history per test id.
 * @param {(suiteId: string) => string} props.suiteNameOf a suite's display name.
 * @param {number} props.projectCount how many projects the workspace has.
 * @param {number} props.suiteCount how many suites the workspace has.
 * @param {string|null} props.activeBatchId the batch run in progress, if any.
 * @param {(preset?: {filter?: string, lifecycle?: string}) => void} props.onOpenResults
 *   opens the Results view, optionally pre-filtered to what a tile counts.
 */
export default function Dashboard({ tests, runs, suiteNameOf, projectCount, suiteCount, activeBatchId, onOpenResults }) {
  // Read once per render rather than ticking: the figures only change when a
  // run lands, and that re-renders this anyway.
  const now = Date.now();
  const verdict = useMemo(() => verdictStats(tests, runs), [tests, runs]);
  const lifecycle = useMemo(() => lifecycleStats(tests), [tests]);
  const suites = useMemo(() => suitePassRates(tests, runs, suiteNameOf), [tests, runs, suiteNameOf]);
  // One list for both the trend and the table, so they always agree.
  const executions = useMemo(
    () => recentExecutions(runs, tests, activeBatchId, TREND_LIMIT),
    [runs, tests, activeBatchId],
  );
  const trend = useMemo(() => [...executions].reverse(), [executions]);
  // The trend is history by design; the table answers "where does each test
  // stand now", so it keeps only each test's latest run.
  const recent = latestPerTest(executions).slice(0, RECENT_LIMIT);
  const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

  const openAll = () => onOpenResults();

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {/* Hover and focus for the drill-down tiles: inline styles cannot
          express either. */}
      <style>{`.tr-drill { transition: border-color .15s, box-shadow .15s; }
        .tr-drill:hover { border-color: var(--tr-accent) !important; box-shadow: 0 2px 8px rgba(0,0,0,.06); }
        .tr-drill:focus-visible { outline: 2px solid var(--tr-accent); outline-offset: 2px; }`}</style>
      <div>
        <div style={{ fontSize: 20, fontWeight: 800, color: "var(--tr-text)" }}>Automation Dashboard</div>
        <div style={{ fontSize: 13, color: "var(--tr-dim)", marginTop: 2 }}>
          {plural(verdict.total, "test")} · {plural(suiteCount, "suite")} · {plural(projectCount, "project")}
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 12 }}>
        <StatTile label="Total Tests" value={verdict.total} caption={`${verdict.never} never run`} onOpen={() => onOpenResults({ filter: "all" })} />
        <StatTile label="Passing" value={verdict.passing} caption={`${pct(verdict.passing, verdict.total)}% of catalog`} color="var(--tr-pass)" onOpen={() => onOpenResults({ filter: "passing" })} />
        <StatTile
          label="Failing"
          value={verdict.failing}
          caption={verdict.failing ? `${pct(verdict.failing, verdict.total)}% of catalog` : "No failing tests"}
          color={verdict.failing ? "var(--tr-rec)" : undefined}
          onOpen={() => onOpenResults({ filter: "failing" })}
        />
        <StatTile label="No Run" value={verdict.never} caption={`${pct(verdict.never, verdict.total)}% of catalog`} color="var(--tr-warn)" onOpen={() => onOpenResults({ filter: "never" })} />
      </div>

      <TestStatus stats={lifecycle} total={verdict.total} onOpen={(value) => onOpenResults({ lifecycle: value })} />

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 12 }}>
        <ExecutionTrend executions={trend} />
        <SuitePassRates rows={suites} onViewAll={openAll} />
      </div>

      <RecentExecutions rows={recent} now={now} onViewAll={openAll} />
    </div>
  );
}
