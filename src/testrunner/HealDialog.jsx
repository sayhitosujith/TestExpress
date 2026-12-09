import { useEffect, useRef, useState } from "react";
import AgentModal from "./AgentModal";
import { healTest } from "./caseAgents";
import { applyHeal, environmentFailure } from "./casePipeline";
import { button, muted, primaryButton } from "./viewKit";

const KIND_TEXT = {
  replace: "Replace the step",
  wait_before: "Wait before the step",
  remove: "Remove the step",
  app_bug: "No fix: the app looks wrong, not the test",
};

/**
 * Heal with AI: asks the healer for a fix to the step a run failed on, and
 * shows it as before → after for a person to accept or reject.
 *
 * Never applied without that click: a healer that rewrites assertions on its
 * own makes a regression pass, and the test stops guarding anything.
 *
 * @param {object} props
 * @param {object} props.test the recorded test that failed.
 * @param {{index: number, error: string}} props.failure from failureOf.
 * @param {string} [props.runFrom] where that run started.
 * @param {(step: object) => string} props.describeStep one line for a step.
 * @param {(steps: object[], note: string) => void} props.onApply saves the healed steps.
 * @param {() => void} props.onClose
 * @param {{proposal?: object, error?: string, note?: string}} [props.initial] what
 *   auto-heal already got from the healer, so opening the dialog does not pay
 *   for a second replay and AI call; `note` says why it was not applied.
 */
export default function HealDialog({ test, failure, runFrom, describeStep, onApply, onClose, initial }) {
  const [proposal, setProposal] = useState((initial && initial.proposal) || null);
  const [err, setErr] = useState((initial && initial.error) || null);
  const started = useRef(!!initial);
  const notTheTest = environmentFailure(failure.error);
  useEffect(() => {
    // Once per dialog: StrictMode mounts effects twice, and each call costs a browser replay and an AI call.
    if (started.current || notTheTest) return;
    started.current = true;
    healTest(test, failure, runFrom).then(setProposal, (e) => setErr(e.message));
  }, [test, failure, runFrom, notTheTest]);

  const busy = !proposal && !err && !notTheTest;
  const old = test.steps[failure.index];
  const fixable = proposal && proposal.kind !== "app_bug";
  const accept = () => onApply(applyHeal(test.steps, failure.index, proposal), `AI heal on step ${failure.index + 1}: ${KIND_TEXT[proposal.kind].toLowerCase()}`);

  const footer = (
    <>
      <span style={{ ...muted, flex: 1 }}>{busy ? "Replaying up to the failed step and reading the page… (up to 2 minutes)" : notTheTest ? "Close this and press Run on the case." : "Accepting saves the change to the test. Run it again to confirm."}</span>
      <button type="button" style={button} onClick={onClose}>
        {fixable ? "Reject" : "Close"}
      </button>
      {fixable && (
        <button type="button" style={primaryButton} onClick={accept}>
          ✓ Accept fix
        </button>
      )}
    </>
  );

  return (
    <AgentModal title="🩹 Heal with AI" subtitle={`Healer: step ${failure.index + 1} of “${test.name}” failed.`} busy={busy} onClose={onClose} footer={footer}>
      <Box title="Failed step">
        <div style={code}>{old ? describeStep(old) : `step ${failure.index + 1}`}</div>
        {failure.error && <div style={{ ...muted, color: "var(--tr-rec)", whiteSpace: "pre-wrap", marginTop: 4 }}>{failure.error}</div>}
      </Box>
      {notTheTest && (
        <Box title="Nothing to heal: the test is not at fault" tone="var(--tr-warn)">
          <div style={{ fontSize: 12.5, color: "var(--tr-text-2)" }}>{notTheTest}</div>
        </Box>
      )}
      {initial && initial.note && <div style={{ ...muted, color: "var(--tr-warn)" }}>{initial.note}</div>}
      {err && <div style={{ fontSize: 12.5, color: "var(--tr-rec)", fontWeight: 600 }}>{err}</div>}
      {busy && <div style={muted}>Working…</div>}
      {proposal && (
        <>
          <Box title={KIND_TEXT[proposal.kind]} tone={fixable ? "var(--tr-pass)" : "var(--tr-warn)"}>
            <div style={{ fontSize: 12.5, color: "var(--tr-text-2)" }}>{proposal.diagnosis}</div>
          </Box>
          {proposal.kind === "replace" && proposal.step && (
            <Box title="Before → after">
              <div style={{ ...code, textDecoration: "line-through", opacity: 0.7 }}>{describeStep(old)}</div>
              <div style={code}>{describeStep(proposal.step)}</div>
              <div style={muted}>{proposal.step.pw || proposal.step.selector}</div>
            </Box>
          )}
          {proposal.kind === "wait_before" && <Box title="Inserted">{`Wait ${proposal.ms} ms, then ${old ? describeStep(old) : "the step"}`}</Box>}
          {!proposal.grounded && proposal.groundNote && <div style={muted}>⚠ {proposal.groundNote}.</div>}
          {proposal.grounded && proposal.groundNote && <div style={muted}>Note: {proposal.groundNote}.</div>}
        </>
      )}
    </AgentModal>
  );
}

/** A titled, bordered section of the dialog. */
function Box({ title, tone = "var(--tr-border-strong)", children }) {
  return (
    <div style={{ border: `1px solid ${tone}`, borderRadius: 10, padding: "8px 12px", background: "var(--tr-panel)" }}>
      <div style={{ fontSize: 11, fontWeight: 800, textTransform: "uppercase", letterSpacing: 0.4, color: "var(--tr-dim)", marginBottom: 4 }}>{title}</div>
      {children}
    </div>
  );
}

const code = { fontFamily: "ui-monospace, Menlo, Consolas, monospace", fontSize: 12, color: "var(--tr-text)" };
