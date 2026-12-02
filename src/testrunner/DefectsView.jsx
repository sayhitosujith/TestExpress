import { useMemo, useState } from "react";
import { defectsOf } from "./dashboardStats";
import { EmptyNote, PageHeader, Pill, ago, button, card, muted, plural } from "./viewKit";

/**
 * A plain-text bug report for one defect, ready to paste into a tracker:
 * what fails, where, the steps that lead there, and the error.
 *
 * @param {object} d a defect from defectsOf.
 * @returns {string}
 */
export function bugReport(d) {
  const lines = [`[Test failure] ${d.test.name}`, "", `Suite: ${d.suite}`];
  if (d.latest.browser) lines.push(`Browser: ${d.latest.browser}`);
  lines.push(`Last run: ${new Date(d.latest.startedAt).toLocaleString()}`, `Failing for: ${plural(d.streak, "run")} in a row`);
  if (d.step) {
    if (d.step.iteration) lines.push(`Data row: ${d.step.iteration}`);
    lines.push("", "Steps to reproduce:");
    d.step.steps.slice(0, d.step.index + 1).forEach((st, i) => {
      lines.push(`${i + 1}. ${[st.verb, st.label].filter(Boolean).join(" ")}${i === d.step.index ? "   <-- fails here" : ""}`);
    });
    lines.push("", "Error:", d.step.error || "(no message)");
  }
  return lines.join("\n");
}

/**
 * Test Management → Defects: every test whose latest run failed, with the step
 * it stops on and the error, longest-failing first.
 *
 * @param {object} props
 * @param {object[]} props.tests the recorded tests.
 * @param {Object<string, object[]>} props.runs run history per test id.
 * @param {(suiteId: string) => string} props.suiteNameOf a suite's display name.
 * @param {(test: object) => void} props.onOpen opens a test in Test Explorer, where its screenshot is.
 */
export default function DefectsView({ tests, runs, suiteNameOf, onOpen }) {
  const defects = useMemo(() => defectsOf(tests, runs, suiteNameOf), [tests, runs, suiteNameOf]);
  const [copied, setCopied] = useState(null);

  const copy = async (d) => {
    try {
      await navigator.clipboard.writeText(bugReport(d));
      setCopied(d.test.id);
      setTimeout(() => setCopied((c) => (c === d.test.id ? null : c)), 2000);
    } catch {
      setCopied("error");
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <PageHeader
        title="Defects"
        subtitle={defects.length ? `${plural(defects.length, "test")} failing on their latest run` : "Tests failing on their latest run"}
      />
      {copied === "error" && (
        <div style={{ ...muted, color: "var(--tr-rec)" }}>This browser blocked the clipboard. Open the test and copy from its report instead.</div>
      )}
      {!defects.length ? (
        <EmptyNote>No failing tests. Every test that has run passed on its latest run.</EmptyNote>
      ) : (
        defects.map((d) => (
          <section key={d.test.id} style={card} aria-label={`Defect: ${d.test.name}`}>
            <div style={{ display: "flex", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
              <div style={{ flex: "1 1 320px", minWidth: 0 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <span style={{ fontSize: 14, fontWeight: 800, color: "var(--tr-text)" }}>{d.test.name}</span>
                  <Pill color="var(--tr-rec)">{d.streak > 1 ? `Failing ${d.streak} runs in a row` : "Failed last run"}</Pill>
                </div>
                <div style={{ ...muted, marginTop: 3 }}>
                  {d.suite} · last run {ago(d.latest.startedAt)}
                  {d.latest.browser ? ` · ${d.latest.browser}` : ""}
                  {d.streak > 1 ? ` · failing since ${ago(d.since)}` : ""}
                </div>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button type="button" style={button} onClick={() => copy(d)}>
                  {copied === d.test.id ? "Copied ✓" : "Copy bug report"}
                </button>
                <button type="button" style={button} onClick={() => onOpen(d.test)} title="Open the test, with its run report and screenshot">
                  Open test
                </button>
              </div>
            </div>
            {d.step ? (
              <div style={{ marginTop: 12, borderLeft: "3px solid var(--tr-rec)", paddingLeft: 12 }}>
                <div style={{ fontSize: 12.5, color: "var(--tr-text-2)" }}>
                  Fails at step {d.step.index + 1}
                  {d.step.iteration ? ` (data row ${d.step.iteration})` : ""}:{" "}
                  <b>{[d.step.verb, d.step.label].filter(Boolean).join(" ")}</b>
                </div>
                {d.step.error && (
                  <pre
                    style={{
                      margin: "6px 0 0",
                      fontSize: 11.5,
                      whiteSpace: "pre-wrap",
                      wordBreak: "break-word",
                      color: "var(--tr-rec)",
                      background: "var(--tr-rec-bg)",
                      borderRadius: 6,
                      padding: "6px 8px",
                    }}
                  >
                    {d.step.error}
                  </pre>
                )}
              </div>
            ) : (
              <div style={{ ...muted, marginTop: 10 }}>The report does not say which step failed. Open the test for details.</div>
            )}
          </section>
        ))
      )}
    </div>
  );
}
