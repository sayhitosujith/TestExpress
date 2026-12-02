import { useMemo } from "react";
import { coverage } from "./dashboardStats";
import { tagsOf } from "./spec";
import { PageHeader, card, cardTitle, muted, pct, plural, td, th } from "./viewKit";

/**
 * Test Management → Coverage: how much of each suite and each tag has been
 * run, and how much of that passes. Least-covered first, because the gap is
 * what this view is opened to find.
 *
 * @param {object} props
 * @param {object[]} props.tests the recorded tests.
 * @param {Object<string, object[]>} props.runs run history per test id.
 * @param {(suiteId: string) => string} props.suiteNameOf a suite's display name.
 */
export default function CoverageView({ tests, runs, suiteNameOf }) {
  const c = useMemo(() => coverage(tests, runs, suiteNameOf, tagsOf), [tests, runs, suiteNameOf]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <PageHeader
        title="Coverage"
        subtitle={`${c.ran} of ${plural(c.total, "test")} have run at least once (${pct(c.ran, c.total)}%). By each test's latest run.`}
      />
      <CoverageTable title="By suite" rows={c.bySuite} />
      <CoverageTable title="By tag" rows={c.byTag} />
    </div>
  );
}

/** One coverage table: a row per group, with run and pass bars. */
function CoverageTable({ title, rows }) {
  return (
    <section style={{ ...card, padding: 0 }} aria-label={`Coverage ${title.toLowerCase()}`}>
      <div style={{ ...cardTitle, padding: "14px 16px 6px" }}>{title}</div>
      {!rows.length ? (
        <div style={{ ...muted, padding: "0 16px 16px" }}>No tests yet.</div>
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr>
                {["Name", "Tests", "Run", "Never run", "Passing", "Failing", "Pass rate"].map((h) => (
                  <th key={h} style={th}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.name}>
                  <td style={{ ...td, fontWeight: 700, color: "var(--tr-text)" }}>{r.name}</td>
                  <td style={td}>{r.total}</td>
                  <td style={{ ...td, minWidth: 140 }}>
                    <Bar value={r.ran} of={r.total} color="var(--tr-info)" />
                  </td>
                  <td style={{ ...td, color: r.never ? "var(--tr-warn)" : td.color, fontWeight: r.never ? 700 : 400 }}>{r.never}</td>
                  <td style={td}>{r.passed}</td>
                  <td style={{ ...td, color: r.failed ? "var(--tr-rec)" : td.color, fontWeight: r.failed ? 700 : 400 }}>{r.failed}</td>
                  <td style={{ ...td, minWidth: 140 }}>
                    {r.rate == null ? <span style={muted}>nothing run</span> : <Bar value={r.passed} of={r.ran} color={r.rate < 1 ? "var(--tr-rec)" : "var(--tr-pass)"} />}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/** A thin bar with its percentage beside it. */
function Bar({ value, of, color }) {
  return (
    <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <span style={{ flex: 1, height: 6, borderRadius: 3, background: "var(--tr-track)", overflow: "hidden" }}>
        <span style={{ display: "block", width: `${pct(value, of)}%`, height: "100%", background: color }} />
      </span>
      <span style={{ fontSize: 11.5, fontVariantNumeric: "tabular-nums", minWidth: 34, textAlign: "right" }}>{pct(value, of)}%</span>
    </span>
  );
}
