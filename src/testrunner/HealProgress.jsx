import { useEffect, useState } from "react";

// Keyframes live beside the component, as Healer.jsx does, so the dialog
// carries its own animation wherever it is opened.
const KEYFRAMES = `
@keyframes hpSpin { to { transform: rotate(360deg); } }
@keyframes hpPulse { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.15); } }
@keyframes hpSweep { from { transform: translateX(-100%); } to { transform: translateX(260%); } }
@keyframes hpDots { 0%, 20% { opacity: 0.2; } 50% { opacity: 1; } 100% { opacity: 0.2; } }
@media (prefers-reduced-motion: reduce) {
  .hp-anim, .hp-anim * { animation: none !important; }
}
`;

const ring = {
  position: "absolute",
  inset: 0,
  borderRadius: "50%",
  border: "3px solid color-mix(in srgb, var(--tr-accent) 18%, transparent)",
  borderTopColor: "var(--tr-accent)",
  animation: "hpSpin 1s linear infinite",
};

const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/**
 * The healer's in-progress state: a spinning ring around a pulsing bandage,
 * an indeterminate progress bar and the time spent so far.
 *
 * Indeterminate on purpose: the healer reports nothing until it answers, so a
 * bar that filled up would be inventing progress. Elapsed time is the one
 * honest number, and against the "up to 2 minutes" in the footer it tells
 * the person whether to keep waiting.
 */
export default function HealProgress() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, []);

  return (
    <div
      className="hp-anim"
      role="status"
      aria-live="polite"
      style={{ display: "flex", alignItems: "center", gap: 16, padding: "14px 16px", borderRadius: 12, border: "1px solid var(--tr-border)", background: "var(--tr-panel)" }}
    >
      <style>{KEYFRAMES}</style>
      <div style={{ position: "relative", width: 48, height: 48, flex: "0 0 auto" }}>
        <div style={ring} />
        <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", fontSize: 22, animation: "hpPulse 1.6s ease-in-out infinite" }}>🩹</div>
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
          <span style={{ fontSize: 13.5, fontWeight: 800, color: "var(--tr-text)" }}>
            Fix in progress
            {[0, 1, 2].map((i) => (
              <span key={i} style={{ animation: `hpDots 1.2s ${i * 0.2}s infinite` }}>.</span>
            ))}
          </span>
          <span style={{ marginLeft: "auto", fontSize: 12, fontVariantNumeric: "tabular-nums", color: "var(--tr-dim)" }}>{mmss(seconds)}</span>
        </div>
        <div style={{ fontSize: 12, color: "var(--tr-text-2)", margin: "2px 0 8px" }}>Replaying up to the failed step, reading the page and asking the AI for a fix</div>
        <div style={{ position: "relative", height: 6, borderRadius: 999, overflow: "hidden", background: "color-mix(in srgb, var(--tr-accent) 14%, transparent)" }}>
          <div style={{ position: "absolute", top: 0, bottom: 0, width: "40%", borderRadius: 999, background: "linear-gradient(90deg, transparent, var(--tr-accent), transparent)", animation: "hpSweep 1.4s ease-in-out infinite" }} />
        </div>
      </div>
    </div>
  );
}
