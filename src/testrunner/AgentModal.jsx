import { useEffect, useRef } from "react";
import { button, muted } from "./viewKit";

/**
 * The frame the AI agent dialogs share (Automate, Plan, Heal): a titled card
 * over a backdrop, a scrolling body and a footer for the actions.
 *
 * `busy` locks the backdrop click and Escape, because those dialogs wait on a
 * paid AI call and closing by accident throws its answer away.
 *
 * @param {object} props
 * @param {string} props.title
 * @param {import("react").ReactNode} props.subtitle
 * @param {boolean} [props.busy]
 * @param {() => void} props.onClose
 * @param {import("react").ReactNode} props.footer
 * @param {import("react").ReactNode} props.children the body.
 */
export default function AgentModal({ title, subtitle, busy = false, onClose, footer, children }) {
  const busyRef = useRef(busy);
  busyRef.current = busy;
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && !busyRef.current && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div
      onClick={(e) => e.target === e.currentTarget && !busy && onClose()}
      // 130: the heal dialog also opens from the recorder (100) and must clear its palette (120).
      style={{ position: "fixed", inset: 0, zIndex: 130, background: "rgba(2,6,23,0.55)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        style={{ width: 720, maxWidth: "96vw", maxHeight: "90vh", display: "flex", flexDirection: "column", background: "var(--tr-bg)", border: "1px solid var(--tr-border-strong)", borderRadius: 14, overflow: "hidden", boxShadow: "0 30px 80px rgba(0,0,0,0.45)" }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "14px 20px", background: "var(--tr-panel)", borderBottom: "1px solid var(--tr-border)" }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 15, fontWeight: 800, color: "var(--tr-text)" }}>{title}</div>
            <div style={muted}>{subtitle}</div>
          </div>
          <button type="button" style={button} onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
        <div style={{ padding: "14px 20px", display: "flex", flexDirection: "column", gap: 12, overflowY: "auto" }}>{children}</div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", padding: "12px 20px", background: "var(--tr-panel)", borderTop: "1px solid var(--tr-border)" }}>{footer}</div>
      </div>
    </div>
  );
}
