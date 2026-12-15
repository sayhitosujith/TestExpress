const COLOR = {
  done: "#16a34a",
  failed: "var(--tr-rec)",
  todo: "var(--tr-accent)",
  busy: "var(--tr-info)",
  blocked: "var(--tr-muted)",
};
const MARK = { done: "✓", failed: "✕", todo: "○", busy: "…", blocked: "·" };

/**
 * The Plan → Generate → Execute → Heal strip. Each stage that can act now is a
 * button; done and blocked stages only say where the case stands.
 *
 * @param {object} props
 * @param {{id: string, label: string, hint: string, state: string, note: string}[]} props.stages from stagesOf.
 * @param {(id: string) => void} props.onStage runs one stage.
 * @param {(() => void)|null} [props.onEdit] opens the automated test in the step editor; omitted to hide the button.
 * @param {string|null} [props.editBlocked] why Edit is unavailable (no automated test yet), shown as its tooltip.
 * @param {boolean} [props.disabled] while something else is running.
 */
export default function PipelineStrip({ stages, onStage, onEdit = null, editBlocked = null, disabled = false }) {
  const anyBusy = stages.some((s) => s.state === "busy");
  return (
    // One line: wrapped, the chevrons dangle at line starts and the order stops reading as a sequence.
    <div role="group" aria-label="AI pipeline" style={{ display: "flex", alignItems: "center", gap: 2, flexWrap: "nowrap", whiteSpace: "nowrap", marginTop: 4 }}>
      {stages.map((s, i) => {
        // Execute and Heal re-run on a finished stage too: a passed run can be run again.
        const actionable = !disabled && !anyBusy && s.state !== "blocked" && (s.state !== "done" || s.id === "execute");
        return (
          <span key={s.id} style={{ display: "inline-flex", alignItems: "center", gap: 2 }}>
            {i > 0 && <span style={{ color: "var(--tr-muted)", fontSize: 10 }}>›</span>}
            <button
              type="button"
              disabled={!actionable}
              onClick={() => onStage(s.id)}
              title={`${s.label}: ${s.note}. ${s.hint}.`}
              aria-label={`${s.label}: ${s.note}`}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 3,
                padding: "1px 7px",
                borderRadius: 999,
                fontSize: 10.5,
                fontWeight: 700,
                fontFamily: "inherit",
                color: COLOR[s.state],
                background: `color-mix(in srgb, ${COLOR[s.state]} 10%, transparent)`,
                border: `1px solid color-mix(in srgb, ${COLOR[s.state]} 35%, transparent)`,
                cursor: actionable ? "pointer" : "default",
                opacity: s.state === "blocked" ? 0.6 : 1,
              }}
            >
              <span aria-hidden="true">{MARK[s.state]}</span>
              {s.label}
            </button>
          </span>
        );
      })}
      {onEdit && (
        <button
          type="button"
          disabled={disabled || anyBusy || !!editBlocked}
          onClick={onEdit}
          title={editBlocked || "Edit the automated test: rename, reorder, delete or retype its steps"}
          style={{ marginLeft: 6, padding: "1px 8px", borderRadius: 6, fontSize: 10.5, fontWeight: 700, fontFamily: "inherit", color: "var(--tr-accent)", background: "transparent", border: "1px dashed var(--tr-accent-line)", cursor: disabled || anyBusy || editBlocked ? "not-allowed" : "pointer", opacity: disabled || anyBusy || editBlocked ? 0.5 : 1 }}
        >
          ✎ Edit
        </button>
      )}
    </div>
  );
}
