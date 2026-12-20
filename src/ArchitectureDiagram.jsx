import React from "react";
import {
  LuMousePointerClick,
  LuListChecks,
  LuDatabase,
  LuPlay,
  LuWrench,
  LuWandSparkles,
  LuGlobe,
  LuSmartphone,
  LuGauge,
  LuWebhook,
  LuSparkles,
  LuCpu,
  LuFileChartColumn,
  LuFileCode,
  LuWorkflow,
  LuGitBranch,
} from "react-icons/lu";

// The product's architecture as a visitor needs it: where work starts, what
// drives it, what it runs on and what comes back. Deliberately no hosting,
// database or vendor names for the infrastructure: a public page that maps the
// deployment is a map for an attacker too, and a visitor deciding whether to
// try the product gains nothing from it.
//
// Every row is a shipped capability (the recorder, the AI story and heal
// routes, the engine pickers, the export, pipeline and Git views). Keep it that
// way: this sits on the landing page, where a claim the product cannot back up
// costs more than the space it fills.

const STUDIO = {
  kicker: "1 · You",
  title: "Studio, in your browser",
  items: [
    { Icon: LuMousePointerClick, name: "Record", note: "Clicks and typing become steps" },
    { Icon: LuListChecks, name: "Cases & plans", note: "Projects, suites and tags" },
    { Icon: LuDatabase, name: "Data sets", note: "{{email}} instead of literals" },
  ],
};

const PLATFORM_ITEMS = [
  { Icon: LuPlay, name: "Replay", note: "In parallel or one at a time" },
  { Icon: LuWrench, name: "Self-healing", note: "Repairs a moved locator, and says so" },
  { Icon: LuWandSparkles, name: "AI test writer", note: "A user story becomes steps" },
];

const ENGINES = {
  kicker: "3 · Engines",
  title: "Where tests run",
  items: [
    { Icon: LuGlobe, name: "Playwright", note: "Chromium, Firefox, WebKit" },
    { Icon: LuSmartphone, name: "Mobilewright", note: "Android & iOS devices" },
    { Icon: LuGauge, name: "k6", note: "Load and performance" },
    { Icon: LuWebhook, name: "API & database", note: "Requests, responses, queries" },
  ],
};

const MODELS = {
  kicker: "AI models",
  title: "Your choice of model",
  items: [
    { Icon: LuSparkles, name: "Cloud", note: "Claude, OpenAI, Gemini" },
    { Icon: LuCpu, name: "Local", note: "Ollama or LM Studio, self-hosted" },
  ],
};

const RESULTS = {
  kicker: "4 · Results",
  title: "What you take away",
  items: [
    { Icon: LuFileChartColumn, name: "Run reports", note: "Timings and a shot of the failing step" },
    { Icon: LuFileCode, name: "Code export", note: "Playwright & Mobilewright specs" },
    { Icon: LuWorkflow, name: "CI pipelines", note: "GitHub, GitLab, Azure, Jenkins" },
    { Icon: LuGitBranch, name: "Git push", note: "Specs straight to a branch" },
  ],
};

/** Seconds for one packet to cross a link. Every link shares it, so the flow reads as one rhythm. */
const TRAVEL_S = 2.4;

// Stacked on narrow screens and side by side from 1024px. The links flip with
// the layout: vertical between stacked tiers, horizontal between columns. One
// set of markup for both, so the two layouts cannot drift apart in content.
const CSS = `
  .arch { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0; }
  .arch-col { display: flex; flex-direction: column; gap: 16px; }
  .arch-link { position: relative; height: 56px; }
  .arch-track { position: absolute; top: 0; bottom: 0; width: 2px; left: calc(50% - 6px);
    background: repeating-linear-gradient(to bottom, var(--theme-200) 0 6px, transparent 6px 11px); }
  .arch-track.back { left: calc(50% + 4px); }
  .arch-dot { position: absolute; width: 8px; height: 8px; border-radius: 999px; left: -3px; top: 0;
    opacity: 0; animation: archDown ${TRAVEL_S}s linear infinite; }
  .arch-track.back .arch-dot { animation-name: archUp; }
  .arch-label { position: absolute; top: 50%; left: calc(50% + 16px); transform: translateY(-50%); white-space: nowrap; }
  @keyframes archDown { 0% { top: 0; opacity: 0; } 12% { opacity: 1; } 88% { opacity: 1; } 100% { top: calc(100% - 8px); opacity: 0; } }
  @keyframes archUp   { 0% { top: calc(100% - 8px); opacity: 0; } 12% { opacity: 1; } 88% { opacity: 1; } 100% { top: 0; opacity: 0; } }
  @keyframes archRight { 0% { left: 0; opacity: 0; } 12% { opacity: 1; } 88% { opacity: 1; } 100% { left: calc(100% - 8px); opacity: 0; } }
  @keyframes archLeft  { 0% { left: calc(100% - 8px); opacity: 0; } 12% { opacity: 1; } 88% { opacity: 1; } 100% { left: 0; opacity: 0; } }
  @keyframes archGlow { 0%, 100% { box-shadow: 0 18px 50px rgb(var(--theme-navy-rgb) / 0.28), 0 0 0 0 color-mix(in srgb, var(--theme-500) 45%, transparent); }
                        50% { box-shadow: 0 18px 50px rgb(var(--theme-navy-rgb) / 0.28), 0 0 0 10px color-mix(in srgb, var(--theme-500) 0%, transparent); } }
  .arch-hub { animation: archGlow 3.2s ease-in-out infinite; }

  @media (min-width: 1024px) {
    .arch { grid-template-columns: minmax(0, 1fr) 72px minmax(0, 1.05fr) 72px minmax(0, 1fr) 72px minmax(0, 1fr); align-items: center; }
    .arch-link { height: 100%; min-height: 120px; }
    .arch-track { top: calc(50% - 6px); bottom: auto; left: 0; right: 0; width: auto; height: 2px;
      background: repeating-linear-gradient(to right, var(--theme-200) 0 6px, transparent 6px 11px); }
    .arch-track.back { top: calc(50% + 4px); left: 0; }
    .arch-dot { top: -3px; left: 0; animation-name: archRight; }
    .arch-track.back .arch-dot { animation-name: archLeft; }
    /* Two short lines: one line of the longest label is wider than the gap. */
    .arch-label { top: auto; bottom: calc(50% + 14px); left: 50%; transform: translateX(-50%); width: 64px; white-space: normal; text-align: center; line-height: 1.25; }
  }

  @media (prefers-reduced-motion: reduce) {
    .arch-dot { display: none; }
    .arch-hub { animation: none; }
  }
`;

/** One capability row: icon, name and a short note. */
function Row({ Icon, name, note, dark }) {
  return (
    <li className="flex items-start gap-3">
      <span
        className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
        style={
          dark
            ? { background: "rgb(255 255 255 / 0.12)", color: "#fff" }
            : { background: "var(--theme-50)", color: "var(--theme-600)" }
        }
      >
        <Icon size={16} aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-black" style={{ color: dark ? "#fff" : "var(--theme-navy)" }}>
          {name}
        </span>
        <span className={`block text-xs leading-snug ${dark ? "text-white/70" : "text-[#475569]"}`}>{note}</span>
      </span>
    </li>
  );
}

/** A tier's card: a small kicker, a title and its rows. */
function Tier({ kicker, title, items, reveal }) {
  return (
    <div className={`sr ${reveal} rounded-[22px] border bg-white p-5 shadow-[0_6px_24px_rgba(15,23,42,0.06)] border-[color:var(--theme-100)]`}>
      <div className="text-[10px] font-black uppercase tracking-[0.14em]" style={{ color: "var(--theme-500)" }}>
        {kicker}
      </div>
      <h3 className="mt-1 text-base font-black" style={{ color: "var(--theme-navy)" }}>
        {title}
      </h3>
      <ul className="mt-4 flex flex-col gap-3">
        {items.map((item) => (
          <Row key={item.name} {...item} />
        ))}
      </ul>
    </div>
  );
}

/**
 * A link between tiers, with packets moving along it. `back` adds a second
 * lane flowing the other way, for the one link where answers return (results
 * from the engines, completions from the models). `delay` staggers the links
 * so the flow reads left to right rather than all at once.
 */
function Link({ label, back, delay }) {
  const lane = (reverse, colour) => (
    <span className={`arch-track${reverse ? " back" : ""}`}>
      {[0, TRAVEL_S / 2].map((offset) => (
        <span
          key={offset}
          className="arch-dot"
          style={{
            background: colour,
            boxShadow: `0 0 0 3px color-mix(in srgb, ${colour} 22%, transparent)`,
            animationDelay: `${delay + offset + (reverse ? TRAVEL_S / 4 : 0)}s`,
          }}
        />
      ))}
    </span>
  );
  return (
    <div className="arch-link" aria-hidden="true">
      {lane(false, "var(--theme-500)")}
      {back && lane(true, "#10b981")}
      <span
        className="arch-label rounded-lg bg-white px-2 py-0.5 text-[10px] font-bold border border-[color:var(--theme-100)]"
        style={{ color: "var(--theme-600)" }}
      >
        {label}
      </span>
    </div>
  );
}

/**
 * The landing page's architecture section body: the studio in the visitor's
 * browser, the platform at the centre, the engines and AI models it drives,
 * and what comes back. Packets travel along the links to show the direction
 * of the work; they stop under prefers-reduced-motion and the drawing still
 * reads, since the direction is also in the order and the link labels.
 *
 * Built from HTML rather than one scaled SVG so the text stays real, readable
 * text at phone width, where a scaled drawing would shrink it to nothing.
 * The cards carry the page's `sr` reveal class, so the page's own observer
 * fades them in.
 *
 * @param {{name: string}} props the app's name, from branding, for the centre tier.
 */
export default function ArchitectureDiagram({ name }) {
  return (
    <div>
      <style>{CSS}</style>
      <div className="arch">
        <div className="arch-col">
          <Tier {...STUDIO} reveal="d1" />
        </div>

        <Link label="tests & data" delay={0} />

        <div className="arch-col">
          <div
            className="arch-hub sr d2 rounded-[24px] p-6 text-white"
            style={{ background: "linear-gradient(150deg, var(--theme-navy), var(--theme-600))" }}
          >
            <div className="text-[10px] font-black uppercase tracking-[0.14em] text-white/70">2 · Platform</div>
            <h3 className="mt-1 text-lg font-black tracking-tight">{name}</h3>
            <p className="mt-1 text-xs text-white/70">Drives the engines, asks the models, keeps the record.</p>
            <ul className="mt-5 flex flex-col gap-3">
              {PLATFORM_ITEMS.map((item) => (
                <Row key={item.name} {...item} dark />
              ))}
            </ul>
          </div>
        </div>

        <Link label="steps · results" back delay={TRAVEL_S / 3} />

        <div className="arch-col">
          <Tier {...ENGINES} reveal="d3" />
          <Tier {...MODELS} reveal="d4" />
        </div>

        <Link label="reports & code" delay={(2 * TRAVEL_S) / 3} />

        <div className="arch-col">
          <Tier {...RESULTS} reveal="d5" />
        </div>
      </div>
    </div>
  );
}
