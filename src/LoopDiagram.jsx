import React, { useEffect, useRef, useState } from "react";
import {
  LuMessageSquare,
  LuCompass,
  LuCodeXml,
  LuPlay,
  LuSparkle,
} from "react-icons/lu";

/**
 * The stages of the loop, clockwise from the top. `side` is where the label
 * sits relative to its node, chosen so no label points into the ring.
 */
const STAGES = [
  { label: "Describe", Icon: LuMessageSquare, color: "#0284c7", side: "above" },
  { label: "Explore", Icon: LuCompass, color: "#0284c7", side: "right" },
  { label: "Write", Icon: LuCodeXml, color: "#6d28d9", side: "below" },
  { label: "Run", Icon: LuPlay, color: "#6d28d9", side: "below" },
  { label: "Heal", Icon: LuSparkle, color: "#059669", side: "left" },
];

/**
 * The drawing's own size, at scale 1. Width is the binding limit: the side
 * labels ("Heal", "Explore") reach furthest out, so BOX_W is the ring plus a
 * node and a label either side. The ring sits below the box's middle because
 * the label above it reaches further than those below.
 */
const BOX_W = 456;
const BOX_H = 366;
const CX = BOX_W / 2;
const CY = 196;
const R = 135;
const NODE = 58;
const CENTRE = 150;
/**
 * One lap of the travelling dot. Each node's arrival pulse is timed from this,
 * so they stay in step with the dot by construction rather than by tuning.
 */
const LAP_S = 10;

/**
 * A font size that keeps the name on one line inside the centre circle.
 *
 * The name is whatever branding says, any length and often in capitals, and
 * wrapping it splits words mid-way ("TESTEXPRE / SS"). 0.7em is a generous
 * width for a bold capital, so the estimate errs towards fitting.
 */
function nameFontSize(name) {
  const usable = CENTRE - 24;
  return Math.max(
    9,
    Math.min(18, usable / (Math.max(1, String(name).length) * 0.7)),
  );
}

/** Where the label goes for each side, relative to the node's centre. */
const LABEL_OFFSET = {
  above: { transform: "translate(-50%, -100%)", dx: 0, dy: -(NODE / 2 + 8) },
  below: { transform: "translate(-50%, 0)", dx: 0, dy: NODE / 2 + 8 },
  right: { transform: "translate(0, -50%)", dx: NODE / 2 + 8, dy: 0 },
  left: { transform: "translate(-100%, -50%)", dx: -(NODE / 2 + 8), dy: 0 },
};

/**
 * The Describe → Explore → Write → Run → Heal loop, drawn as a ring of
 * stages with a dot travelling round it, and the app's name at the centre.
 *
 * Pure decoration on the sign-in page, so it is one image to assistive
 * technology (a single label naming the stages) rather than five unlabelled
 * icons and a moving dot.
 *
 * @param {{name: string}} props the app's name, shown in the centre circle.
 *   Taken from branding rather than fixed, so a renamed install does not
 *   advertise the old name on its own sign-in page.
 */
export default function LoopDiagram({ name }) {
  // Drawn at a fixed size and scaled down as a whole to fit its container, so
  // a narrower card shrinks the diagram instead of clipping its side labels.
  // Never scaled up past 1: the geometry above is the intended size.
  const holder = useRef(null);
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const el = holder.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const fit = () => setScale(Math.min(1, el.clientWidth / BOX_W));
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={holder}
      role="img"
      aria-label={`The ${name} loop: ${STAGES.map((s) => s.label).join(", ")}, and round again`}
      style={{ position: "relative", width: "100%", height: BOX_H * scale }}
    >
      <div
        style={{
          position: "absolute",
          left: "50%",
          top: 0,
          width: BOX_W,
          height: BOX_H,
          transform: `translateX(-50%) scale(${scale})`,
          transformOrigin: "top center",
        }}
      >
        <style>{`
        @keyframes loopOrbit { to { transform: rotate(360deg); } }
        @keyframes loopArrive {
          0%   { opacity: 0.85; transform: scale(1); }
          14%  { opacity: 0;    transform: scale(1.7); }
          100% { opacity: 0;    transform: scale(1.7); }
        }
        .loop-orbit { animation: loopOrbit ${LAP_S}s linear infinite; }
        /* No fill-mode: before its first arrival a halo stays at its resting
           opacity 0, rather than showing the keyframe's first frame. */
        .loop-halo { opacity: 0; animation: loopArrive ${LAP_S}s ease-out infinite; }
        @media (prefers-reduced-motion: reduce) {
          .loop-orbit, .loop-halo { animation: none; }
        }
      `}</style>

        <svg
          width={BOX_W}
          height={BOX_H}
          style={{ position: "absolute", inset: 0 }}
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="loopRing" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#2dd4bf" />
              <stop offset="50%" stopColor="#60a5fa" />
              <stop offset="100%" stopColor="#a78bfa" />
            </linearGradient>
          </defs>
          <circle
            cx={CX}
            cy={CY}
            r={R}
            fill="none"
            stroke="url(#loopRing)"
            strokeWidth="1.5"
          />
        </svg>

        {/* The dot rides the top of a ring-sized box that turns, which keeps it
          exactly on the circle without computing a path. */}
        <div
          className="loop-orbit"
          aria-hidden="true"
          style={{
            position: "absolute",
            left: CX - R,
            top: CY - R,
            width: R * 2,
            height: R * 2,
          }}
        >
          <span
            style={{
              position: "absolute",
              left: "50%",
              top: 0,
              width: 12,
              height: 12,
              borderRadius: "50%",
              transform: "translate(-50%, -50%)",
              background: "#38bdf8",
              boxShadow:
                "0 0 0 6px rgba(56,189,248,0.25), 0 0 14px rgba(56,189,248,0.7)",
            }}
          />
        </div>

        {/* Centre */}
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            left: CX - CENTRE / 2,
            top: CY - CENTRE / 2,
            width: CENTRE,
            height: CENTRE,
            borderRadius: "50%",
            background: "#fff",
            boxShadow:
              "0 12px 32px rgba(124,58,237,0.18), 0 0 0 1px rgba(167,139,250,0.2)",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            textAlign: "center",
            padding: 8,
          }}
        >
          <span
            style={{
              fontSize: nameFontSize(name),
              fontWeight: 700,
              lineHeight: 1.1,
              letterSpacing: "-0.3px",
              whiteSpace: "nowrap",
              background: "linear-gradient(135deg, var(--theme-500), #7C3AED)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
            }}
          >
            {name}
          </span>
          <span
            style={{
              marginTop: 6,
              fontFamily:
                "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
              fontSize: 9,
              letterSpacing: 2,
              color: "#64748b",
            }}
          >
            ONE LOOP
          </span>
        </div>

        {STAGES.map(({ label, Icon, color, side }, i) => {
          const angle = ((-90 + i * (360 / STAGES.length)) * Math.PI) / 180;
          const x = CX + R * Math.cos(angle);
          const y = CY + R * Math.sin(angle);
          const offset = LABEL_OFFSET[side];
          return (
            <React.Fragment key={label}>
              <div
                aria-hidden="true"
                style={{
                  position: "absolute",
                  left: x - NODE / 2,
                  top: y - NODE / 2,
                  width: NODE,
                  height: NODE,
                }}
              >
                <span
                  className="loop-halo"
                  style={{
                    position: "absolute",
                    inset: 0,
                    borderRadius: "50%",
                    background: "rgba(139,92,246,0.22)",
                    // The dot starts at the top and reaches stage i a fifth of a
                    // lap per stage later.
                    animationDelay: `${(i * LAP_S) / STAGES.length}s`,
                  }}
                />
                <span
                  style={{
                    position: "absolute",
                    inset: 0,
                    borderRadius: "50%",
                    background: "#fff",
                    border: "1px solid rgba(167,139,250,0.3)",
                    boxShadow: "0 6px 16px rgba(15,23,42,0.08)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color,
                  }}
                >
                  <Icon size={24} />
                </span>
              </div>
              <span
                aria-hidden="true"
                style={{
                  position: "absolute",
                  left: x + offset.dx,
                  top: y + offset.dy,
                  transform: offset.transform,
                  fontSize: 15,
                  fontWeight: 600,
                  color: "#0f172a",
                  whiteSpace: "nowrap",
                }}
              >
                {label}
              </span>
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
}
