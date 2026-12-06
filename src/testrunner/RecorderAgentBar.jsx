import { useState } from "react";
import { generateTestFromStory } from "../api/storyTest";
import { planTestCases } from "../api/testAgents";
import HealDialog from "./HealDialog";
import PipelineStrip from "./PipelineStrip";
import { pageFrom } from "./caseAgents";
import { storyOfCase } from "./caseAutomation";
import { STAGES } from "./casePipeline";
import { input, muted, primaryButton } from "./viewKit";

/**
 * The AI pipeline inside the recorder's side panel. Record mode plans and
 * generates the steps from a goal (the recorder's own Save keeps them).
 * Replay mode executes them and, when a step fails, opens the healer on it.
 *
 * @param {object} props
 * @param {"record"|"replay"} props.mode the recorder's mode.
 * @param {object[]} props.steps the recorder's steps.
 * @param {Object<string, string>} props.status the recorder's per-step status (`i` → state, `e<i>` → error).
 * @param {string} props.name the test's name.
 * @param {string} props.startUrl where the test starts, as stored.
 * @param {boolean} props.playing
 * @param {() => void} props.onPlay
 * @param {(steps: object[]) => void} props.onSetSteps replaces the recorder's steps.
 * @param {(steps: object[], note: string) => void} props.onHealed saves healed steps to the stored test.
 * @param {(step: object) => string} props.describeStep
 */
export default function RecorderAgentBar({ mode, steps, status, name, startUrl, playing, onPlay, onSetSteps, onHealed, describeStep }) {
  const [goal, setGoal] = useState("");
  const [open, setOpen] = useState(false); // the goal box
  const [planned, setPlanned] = useState(null); // the planner's case for the goal
  const [busy, setBusy] = useState(null); // stage id
  const [err, setErr] = useState(null);
  const [healing, setHealing] = useState(false);
  // The story the current steps were generated from; a new plan or goal makes Generate due again.
  const [generatedFrom, setGeneratedFrom] = useState(null);

  const failedAt = steps.findIndex((_, i) => status[i] === "failed");
  const failure = failedAt >= 0 ? { index: failedAt, error: status[`e${failedAt}`] || "" } : null;
  const ran = steps.length > 0 && steps.every((_, i) => status[i] === "passed");
  const page = pageFrom(startUrl);
  const story = planned ? storyOfCase({ key: "Goal", title: planned.title, steps: planned.steps }) : goal.trim();
  const recording = mode === "record";

  const state = {
    plan: planned ? ["done", `${planned.steps.length} steps planned`] : recording ? ["todo", "Describe the goal"] : ["blocked", "Plan in record mode"],
    generate: !recording ? ["blocked", "Generate in record mode"] : story && story !== generatedFrom ? ["todo", steps.length ? "Replaces the steps" : "Write the steps"] : steps.length ? ["done", `${steps.length} steps`] : ["blocked", "Plan first"],
    execute: recording ? ["blocked", "Save, then Run to play"] : failure ? ["failed", `Step ${failedAt + 1} failed`] : ran ? ["done", "Passed"] : ["todo", "Not run"],
    heal: failure ? ["todo", `Fix step ${failedAt + 1}`] : ["blocked", "Nothing to heal"],
  };
  const stages = STAGES.map((s) => {
    const [st, note] = busy === s.id || (s.id === "execute" && playing) ? ["busy", "Working…"] : state[s.id];
    return { ...s, state: st, note };
  });

  const work = async (stage, fn) => {
    setBusy(stage);
    setErr(null);
    try {
      await fn();
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(null);
    }
  };
  const plan = () =>
    work("plan", async () => {
      const r = await planTestCases({ story: goal.trim() || name, ...(page ? { url: page.startUrl } : {}), single: true });
      if (!r.cases[0]) throw new Error("The planner returned nothing. Describe the goal in more detail.");
      setPlanned(r.cases[0]);
    });
  const generate = () =>
    work("generate", async () => {
      if (steps.length && !window.confirm(`Replace the ${steps.length} recorded steps with generated ones?`)) return;
      const draft = await generateTestFromStory("web", { story, ...(page || {}) });
      if (!draft.steps || !draft.steps.length) throw new Error("No runnable steps came back. Say what is done and what is expected.");
      onSetSteps(draft.steps);
      setGeneratedFrom(story);
    });
  const onStage = (id) => {
    if (id === "plan") return goal.trim() ? plan() : setOpen(true);
    if (id === "generate") return generate();
    if (id === "execute") return onPlay();
    return setHealing(true);
  };

  return (
    <div style={{ padding: "6px 10px", borderBottom: "1px solid var(--tr-border)", display: "flex", flexDirection: "column", gap: 6 }}>
      <PipelineStrip stages={stages} onStage={onStage} disabled={playing || !!busy} />
      {recording && (open || planned) && (
        <div style={{ display: "flex", gap: 6 }}>
          <input style={{ ...input, flex: 1, minWidth: 0, fontSize: 12 }} value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="Goal, e.g. sign in and see the dashboard" aria-label="Goal for the AI planner" />
          <button type="button" style={{ ...primaryButton, padding: "4px 10px", fontSize: 12, opacity: goal.trim() && !busy ? 1 : 0.5 }} disabled={!goal.trim() || !!busy} onClick={plan}>
            Plan
          </button>
        </div>
      )}
      {planned && (
        <ol style={{ margin: 0, paddingLeft: 18, fontSize: 11.5, color: "var(--tr-text-2)", maxHeight: 120, overflowY: "auto" }}>
          {planned.steps.map((s, i) => (
            <li key={i}>
              {s.action}
              {s.expected && <span style={muted}> → {s.expected}</span>}
            </li>
          ))}
        </ol>
      )}
      {err && <div style={{ fontSize: 11.5, color: "var(--tr-rec)" }}>{err}</div>}
      {healing && failure && (
        <HealDialog
          test={{ name: name || "this test", steps, startUrl }}
          failure={failure}
          describeStep={describeStep}
          onApply={(healed, note) => {
            onSetSteps(healed);
            onHealed(healed, note);
            setHealing(false);
          }}
          onClose={() => setHealing(false)}
        />
      )}
    </div>
  );
}
