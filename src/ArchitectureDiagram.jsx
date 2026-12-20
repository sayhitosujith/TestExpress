import React from "react";
import {
  LuMousePointerClick,
  LuListChecks,
  LuDatabase,
  LuPlay,
  LuWrench,
  LuWandSparkles,
  LuListTodo,
  LuGlobe,
  LuSmartphone,
  LuGauge,
  LuWebhook,
  LuCloud,
  LuCpu,
  LuFileChartColumn,
  LuFileCode,
  LuWorkflow,
  LuGitBranch,
  LuShieldCheck,
  LuLock,
  LuTimer,
} from "react-icons/lu";

// The product's architecture as a system diagram: three layers left to right
// (client, platform, execution), the outputs the platform produces beneath it,
// and the concerns that cut across all of them along the bottom.
//
// Deliberately no hosting, database or infrastructure vendor names: a public
// page that maps the deployment is a map for an attacker too, and a visitor
// deciding whether to try the product gains nothing from it.
//
// Every component is shipped code (the recorder, replay and self-healing, the
// AI story and heal routes behind the async job queue, the engine pickers, the
// export, pipeline and Git views, the private-address guard). Keep it that
// way: a claim on the landing page that the product cannot back up costs more
// than the space it fills.

const CLIENT = {
  layer: "Client",
  tech: "Browser · React",
  groups: [
    {
      items: [
        { Icon: LuMousePointerClick, name: "Recorder", note: "Clicks and typing become steps" },
        { Icon: LuListChecks, name: "Test management", note: "Cases, plans, suites, tags" },
        { Icon: LuDatabase, name: "Data sets", note: "Variables bound per run" },
      ],
    },
  ],
};

const PLATFORM = {
  layer: "Platform",
  tech: "API · Node.js",
  groups: [
    {
      items: [
        { Icon: LuPlay, name: "Replay engine", note: "Parallel or sequential runs" },
        { Icon: LuWrench, name: "Self-healing", note: "Exactly-one-match repairs" },
        { Icon: LuWandSparkles, name: "AI test generation", note: "User story to steps" },
        { Icon: LuListTodo, name: "Job queue", note: "Async work, polled by the client" },
      ],
    },
  ],
};

const EXECUTION = {
  layer: "Execution",
  tech: "Engines · Models",
  groups: [
    {
      title: "Engines",
      items: [
        { Icon: LuGlobe, name: "Playwright", note: "Chromium, Firefox, WebKit" },
        { Icon: LuSmartphone, name: "Mobilewright", note: "Android, iOS" },
        { Icon: LuGauge, name: "k6", note: "Load and performance" },
        { Icon: LuWebhook, name: "API & DB checks", note: "Requests, queries" },
      ],
    },
    {
      title: "AI providers",
      items: [
        { Icon: LuCloud, name: "Cloud", note: "Claude, OpenAI, Gemini" },
        { Icon: LuCpu, name: "Local", note: "Ollama, LM Studio" },
      ],
    },
  ],
};

const OUTPUTS = {
  layer: "Outputs & integrations",
  items: [
    { Icon: LuFileChartColumn, name: "Run reports", note: "Timings, failure screenshots" },
    { Icon: LuFileCode, name: "Spec export", note: "Playwright, Mobilewright" },
    { Icon: LuWorkflow, name: "CI pipelines", note: "GitHub, GitLab, Azure, Jenkins" },
    { Icon: LuGitBranch, name: "Git", note: "Push specs to a branch" },
  ],
};

const CROSS_CUTTING = [
  { Icon: LuLock, name: "Authentication & plan limits" },
  { Icon: LuShieldCheck, name: "Outbound address checks" },
  { Icon: LuTimer, name: "Async jobs for long-running work" },
];

// Stacked in DOM order on narrow screens; from 1024px each piece is placed on
// a grid (client | platform | execution across the top, outputs and the
// cross-cutting band beneath). One set of markup for both, so the two layouts
// cannot drift apart in content.
//
// The flow is a dash pattern marching along each connector: it says which way
// work moves without competing with the components for attention, and it stops
// under prefers-reduced-motion, where the arrowheads still give the direction.
const CSS = `
  .ad { display: grid; grid-template-columns: minmax(0, 1fr); color: #0f172a; }
  .ad-zone { border: 1px solid #e2e8f0; border-radius: 12px; background: #fff; padding: 16px; }
  .ad-zone.core { border: 1.5px solid var(--theme-500); background: color-mix(in srgb, var(--theme-500) 4%, #fff); }
  .ad-head { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; padding-bottom: 12px; margin-bottom: 12px; border-bottom: 1px solid #eef2f6; }
  .ad-layer { font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #0f172a; }
  .ad-zone.core .ad-layer { color: var(--theme-600); }
  .ad-tech { font-size: 11px; color: #64748b; white-space: nowrap; }
  .ad-group + .ad-group { margin-top: 14px; }
  .ad-group-title { font-size: 10.5px; font-weight: 600; color: #64748b; margin-bottom: 8px; }
  .ad-items { display: grid; gap: 8px; }
  .ad-card { display: flex; align-items: center; gap: 10px; padding: 9px 10px; border: 1px solid #e2e8f0; border-radius: 8px; background: #fff; }
  .ad-icon { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 28px; height: 28px; border-radius: 6px;
    background: #f1f5f9; color: #334155; }
  .ad-zone.core .ad-icon { background: color-mix(in srgb, var(--theme-500) 12%, #fff); color: var(--theme-600); }
  .ad-name { font-size: 13px; font-weight: 600; line-height: 1.25; color: #0f172a; }
  .ad-note { font-size: 11.5px; line-height: 1.3; color: #64748b; }

  .ad-link { position: relative; height: 52px; }
  /* Narrow screens stack the layers, so the artifacts connector follows the
     execution zone; wide ones draw it under the platform instead. */
  .ad-mid { display: contents; }
  .ad-mid .ad-l3, .ad-mid .ad-spacer { display: none; }
  @media (min-width: 1024px) { .ad-mid .ad-l3 { display: block; } .ad-mid .ad-spacer { display: block; } }
  .ad-line { position: absolute; left: calc(50% - 1px); top: 0; bottom: 8px; width: 2px;
    background: repeating-linear-gradient(to bottom, var(--theme-500) 0 6px, transparent 6px 10px);
    background-size: 2px 10px; animation: adDown 0.9s linear infinite; }
  .ad-line::after { content: ""; position: absolute; left: -4px; bottom: -8px; border: 5px solid transparent; border-top: 8px solid var(--theme-500); border-bottom: 0; }
  .ad-link.both .ad-line { left: calc(50% - 6px); }
  .ad-link.both .ad-line.back { left: calc(50% + 4px); top: 8px; bottom: 0; animation-name: adUp;
    background-image: repeating-linear-gradient(to bottom, #94a3b8 0 6px, transparent 6px 10px); }
  .ad-link.both .ad-line.back::after { top: -8px; bottom: auto; border-top: 0; border-bottom: 8px solid #94a3b8; }
  .ad-label { position: absolute; top: 50%; left: calc(50% + 16px); transform: translateY(-50%); white-space: nowrap;
    font-size: 10.5px; font-weight: 600; color: #475569; background: #fff; padding: 1px 6px; border-radius: 4px; border: 1px solid #e2e8f0; }
  @keyframes adDown { to { background-position: 0 10px; } }
  @keyframes adUp   { to { background-position: 0 -10px; } }
  @keyframes adRight { to { background-position: 10px 0; } }
  @keyframes adLeft  { to { background-position: -10px 0; } }

  .ad-band { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 20px; margin-top: 16px; padding: 12px 16px;
    border: 1px dashed #cbd5e1; border-radius: 12px; background: #f8fafc; }
  .ad-band-title { font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #0f172a; margin-right: 4px; }
  .ad-band-item { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: #475569; }
  .ad-band-item svg { color: #64748b; }

  .ad-legend { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px 20px; margin-top: 14px; font-size: 11px; color: #64748b; }
  .ad-key { display: inline-flex; align-items: center; gap: 6px; }
  .ad-key i { display: inline-block; width: 22px; height: 2px; background: repeating-linear-gradient(to right, var(--theme-500) 0 6px, transparent 6px 10px); }
  .ad-key i.back { background: repeating-linear-gradient(to right, #94a3b8 0 6px, transparent 6px 10px); }

  @media (min-width: 640px) {
    .ad-out .ad-items { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }

  @media (min-width: 1024px) {
    .ad { grid-template-columns: minmax(0, 1fr) 100px minmax(0, 1.08fr) 100px minmax(0, 1.12fr); align-items: center; }
    .ad-client { grid-column: 1; grid-row: 1; }
    .ad-l1 { grid-column: 2; grid-row: 1; }
    .ad-l2 { grid-column: 4; grid-row: 1; }
    .ad-exec { grid-column: 5; grid-row: 1; }
    .ad-out { grid-column: 1 / -1; grid-row: 2; margin-top: 18px; }
    .ad-band { grid-column: 1 / -1; grid-row: 3; }
    /* The platform's column: centred like its neighbours, so the side
       connectors meet its middle, with the artifacts connector filling the
       rest of the row below it and reaching the outputs zone. */
    .ad-mid { grid-column: 3; grid-row: 1; align-self: stretch; display: grid; grid-template-rows: 1fr auto 1fr; }
    .ad-mid .ad-l3 { height: auto; margin-bottom: -18px; }
    .ad-l3.solo { display: none; }
    .ad-out .ad-items { grid-template-columns: repeat(4, minmax(0, 1fr)); }

    .ad-link.h { height: 100%; min-height: 60px; }
    .ad-link.h .ad-line { top: calc(50% - 1px); bottom: auto; left: 0; right: 8px; width: auto; height: 2px;
      background-image: repeating-linear-gradient(to right, var(--theme-500) 0 6px, transparent 6px 10px);
      background-size: 10px 2px; animation-name: adRight; }
    .ad-link.h .ad-line::after { left: auto; right: -8px; top: -4px; bottom: auto; border: 5px solid transparent; border-left: 8px solid var(--theme-500); border-right: 0; }
    .ad-link.h.both .ad-line { top: calc(50% - 6px); left: 0; }
    .ad-link.h.both .ad-line.back { top: calc(50% + 4px); left: 8px; right: 0; bottom: auto; animation-name: adLeft;
      background-image: repeating-linear-gradient(to right, #94a3b8 0 6px, transparent 6px 10px); }
    .ad-link.h.both .ad-line.back::after { left: -8px; right: auto; top: -4px; border: 5px solid transparent; border-right: 8px solid #94a3b8; border-left: 0; }
    .ad-link.h .ad-label { top: auto; bottom: calc(50% + 14px); left: 50%; transform: translateX(-50%); }
  }

  @media (prefers-reduced-motion: reduce) {
    .ad-line { animation: none !important; }
  }
`;

/** One component: an icon, its name and a short note. */
function Component({ Icon, name, note }) {
  return (
    <li className="ad-card">
      <span className="ad-icon">
        <Icon size={15} aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <span className="ad-name block">{name}</span>
        <span className="ad-note block">{note}</span>
      </span>
    </li>
  );
}

/** A layer's zone: its name and technology, then its components, optionally in titled groups. */
function Zone({ layer, tech, groups, className, core, reveal }) {
  return (
    <section className={`sr ${reveal} ad-zone ${core ? "core" : ""} ${className}`} aria-label={`${layer} layer`}>
      <header className="ad-head">
        <h3 className="ad-layer">{layer}</h3>
        {tech && <span className="ad-tech">{tech}</span>}
      </header>
      {groups.map((group, i) => (
        <div key={group.title || i} className="ad-group">
          {group.title && <div className="ad-group-title">{group.title}</div>}
          <ul className="ad-items">
            {group.items.map((item) => (
              <Component key={item.name} {...item} />
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

/**
 * A connector between layers. `horizontal` turns it sideways from 1024px,
 * where its layers sit side by side; `both` adds a return lane, for the one
 * link where answers come back (results from the engines, completions from
 * the models).
 */
function Connector({ label, className, horizontal, both }) {
  return (
    <div className={`ad-link ${horizontal ? "h" : ""} ${both ? "both" : ""} ${className}`} aria-hidden="true">
      <span className="ad-line" />
      {both && <span className="ad-line back" />}
      <span className="ad-label">{label}</span>
    </div>
  );
}

/**
 * The landing page's architecture section body.
 *
 * Built from HTML rather than one scaled SVG so the text stays real, readable
 * text at phone width, where a scaled drawing would shrink it to nothing. The
 * zones carry the page's `sr` reveal class, so the page's own observer fades
 * them in.
 *
 * @param {{name: string}} props the app's name, from branding, naming the platform layer.
 */
export default function ArchitectureDiagram({ name }) {
  return (
    <figure className="m-0">
      <style>{CSS}</style>
      <div className="ad">
        <Zone {...CLIENT} className="ad-client" reveal="d1" />
        <Connector label="HTTPS / REST" className="ad-l1" horizontal />
        <div className="ad-mid">
          <span className="ad-spacer" />
          <Zone {...PLATFORM} layer={`${name} platform`} className="ad-platform" core reveal="d2" />
          <Connector label="Artifacts" className="ad-l3" />
        </div>
        <Connector label="Runs · Results" className="ad-l2" horizontal both />
        <Zone {...EXECUTION} className="ad-exec" reveal="d3" />
        <Connector label="Artifacts" className="ad-l3 solo" />
        <Zone layer={OUTPUTS.layer} groups={[{ items: OUTPUTS.items }]} className="ad-out" reveal="d4" />
        <div className="sr d5 ad-band">
          <span className="ad-band-title">Cross-cutting</span>
          {CROSS_CUTTING.map(({ Icon, name: label }) => (
            <span key={label} className="ad-band-item">
              <Icon size={14} aria-hidden="true" />
              {label}
            </span>
          ))}
        </div>
      </div>
      <figcaption className="ad-legend">
        <span className="ad-key">
          <i /> Request
        </span>
        <span className="ad-key">
          <i className="back" /> Response
        </span>
      </figcaption>
    </figure>
  );
}
