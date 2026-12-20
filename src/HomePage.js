import "./App.css";
import { useState, useEffect, useRef } from "react";
import { FaChevronUp, FaChevronLeft, FaChevronRight, FaLinkedin } from "react-icons/fa";
import { FaXTwitter, FaInstagram } from "react-icons/fa6";
import { MdMenu, MdClose } from "react-icons/md";
import { useNavigate } from "react-router-dom";
import TestExpressMark from "./TestExpressMark";
import { useBranding } from "./appBranding";
import PageLoader from "./PageLoader";
import {
  trackHomePageCta,
  trackHomePageSection,
  trackHomePageView,
} from "./homePageTracking";
import { PLANS, addedBy, capabilitiesOf, planKind, priceLabel } from "./plans";
import { VscArrowRight } from "react-icons/vsc";
import backendPackageJson from "./Backend/package.json";
import ConnectorIcon from "./ConnectorIcon";
import ArchitectureDiagram from "./ArchitectureDiagram";
import PlanComparison from "./PlanComparison";
import { getConnectorCatalog } from "./api/connectors";

const Icon = ({ size = 22, children, ...rest }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    {...rest}
  >
    {children}
  </svg>
);

const IconRecord = (p) => (
  <Icon {...p}><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="4" fill="currentColor" stroke="none" /></Icon>
);
const IconPlay = (p) => (
  <Icon {...p}><circle cx="12" cy="12" r="9" /><path d="M10 8.5l6 3.5-6 3.5z" fill="currentColor" stroke="none" /></Icon>
);
const IconHeal = (p) => (
  <Icon {...p}><path d="M12 21s-7-4.6-7-9.6A4.4 4.4 0 0 1 12 8a4.4 4.4 0 0 1 7 3.4c0 5-7 9.6-7 9.6z" /><path d="M8.5 12h2l1-2 1.5 4 1-2h2" /></Icon>
);
const IconBrowser = (p) => (
  <Icon {...p}><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 9h18" /><circle cx="6.5" cy="6.5" r=".6" fill="currentColor" /><circle cx="9" cy="6.5" r=".6" fill="currentColor" /></Icon>
);
const IconMobile = (p) => (
  <Icon {...p}><rect x="7" y="2" width="10" height="20" rx="2.5" /><path d="M11 18.5h2" /></Icon>
);
const IconData = (p) => (
  <Icon {...p}><ellipse cx="12" cy="6" rx="7" ry="3" /><path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6" /><path d="M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6" /></Icon>
);
const IconClock = (p) => (
  <Icon {...p}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3.5 2" /></Icon>
);
const IconCode = (p) => (
  <Icon {...p}><path d="M9 17l-5-5 5-5" /><path d="M15 7l5 5-5 5" /></Icon>
);
const IconImport = (p) => (
  <Icon {...p}><path d="M12 3v11" /><path d="M8 10l4 4 4-4" /><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" /></Icon>
);
const IconTree = (p) => (
  <Icon {...p}><rect x="3" y="3" width="7" height="5" rx="1" /><rect x="14" y="10" width="7" height="5" rx="1" /><rect x="14" y="17" width="7" height="4" rx="1" /><path d="M6.5 8v10h7.5M6.5 12.5H14" /></Icon>
);
const IconShot = (p) => (
  <Icon {...p}><rect x="3" y="6" width="18" height="14" rx="2" /><circle cx="12" cy="13" r="3.5" /><path d="M8 6l1.5-2h5L16 6" /></Icon>
);
const IconCheck = (p) => (
  <Icon {...p}><circle cx="12" cy="12" r="9" /><path d="M8 12.5l2.5 2.5 5-5.5" /></Icon>
);
const IconTag = (p) => (
  <Icon {...p}><path d="M3 12V4h8l9 9-8 8-9-9z" /><circle cx="7.5" cy="7.5" r="1.2" /></Icon>
);
const IconLayers = (p) => (
  <Icon {...p}><path d="M12 3l9 5-9 5-9-5 9-5z" /><path d="M3 13l9 5 9-5" /></Icon>
);
const IconPointer = (p) => (
  <Icon {...p}><path d="M5 3l14 8-6 1.6L10 20z" /></Icon>
);
// Two nodes feeding a third: the shape every CI product uses for a pipeline.
// Deliberately the same figure the recorder draws for its CI/CD entry, so the
// tile here and the control it promises read as one thing.
const IconPipeline = (p) => (
  <Icon {...p}>
    <circle cx="5" cy="6" r="2" />
    <circle cx="5" cy="18" r="2" />
    <circle cx="19" cy="12" r="2" />
    <path d="M7 6h4a2 2 0 0 1 2 2v2M7 18h4a2 2 0 0 0 2-2v-2M13 12h4" />
  </Icon>
);
const IconShield = (p) => (
  <Icon {...p}><path d="M12 3l7 3v6c0 4.2-2.9 7.6-7 9-4.1-1.4-7-4.8-7-9V6l7-3z" /><path d="M9 12.5l2 2 4-4.5" /></Icon>
);
const IconChart = (p) => (
  <Icon {...p}><path d="M5 20v-7" /><path d="M12 20V4" /><path d="M19 20v-5" /></Icon>
);

// The four claims the hero leads with, held as data so the strip above the CTA
// is one block of markup instead of four near-identical copies. Each maps to
// something the recorder does today, same constraint as the rest of the page.
const HERO_HIGHLIGHTS = [
  { icon: IconPointer, title: "No Code", detail: "Test Creation" },
  { icon: IconCode, title: "Low Code", detail: "Flexibility" },
  { icon: IconPlay, title: "Faster", detail: "Execution" },
  { icon: IconChart, title: "Better", detail: "Results" },
];

/* Animated count-up for stat numbers — animates from 0 to the target
   the first time it scrolls into view. Falls back to static text for
   non-numeric values. */
function CountUp({ value }) {
  const ref = useRef(null);
  const match = String(value).match(/^([\d,]+(?:\.\d+)?)([+%★]?)$/);
  const [display, setDisplay] = useState(match ? "0" + (match[2] || "") : value);

  useEffect(() => {
    if (!match) { setDisplay(value); return; }
    // The rest of the page stops moving under prefers-reduced-motion (see the
    // media query in the style block); a number counting itself up is the same
    // kind of decoration, so it lands on its value rather than climbing to it.
    const still =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (still) { setDisplay(value); return; }
    const suffix   = match[2] || "";
    const target   = parseFloat(match[1].replace(/,/g, ""));
    const decimals = (match[1].split(".")[1] || "").length;
    const el = ref.current;
    if (!el) return;

    let done = false;
    const run = () => {
      const duration = 1600;
      const t0 = performance.now();
      const tick = (now) => {
        const p = Math.min(1, (now - t0) / duration);
        const eased = 1 - Math.pow(1 - p, 3); // ease-out cubic
        const cur = target * eased;
        setDisplay((decimals ? cur.toFixed(decimals) : Math.round(cur).toLocaleString("en-US")) + suffix);
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    };

    const io = new IntersectionObserver((entries) => {
      entries.forEach(e => {
        if (e.isIntersecting && !done) { done = true; run(); io.disconnect(); }
      });
    }, { threshold: 0.4 });
    io.observe(el);
    return () => io.disconnect();
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps

  return <span ref={ref}>{display}</span>;
}

// The page's palette: a bright shade for actions and accents, a deep one for
// headings and the dark band. Light only, by decision -- the toggle no longer
// applies here. CSS variables rather than hex, so the colour theme a Super Admin
// picks (./themeColors, set on the page root) recolours everything at once.
const SKY = "var(--theme-500)";
const SKY_DEEP = "var(--theme-600)";
const NAVY = "var(--theme-navy)";

// Pastel card colours for the plan carousel, cycled by position. Each dot under
// the carousel takes its card's colour, so a dot says which card it stands for.
const PLAN_TONES = [
  { from: "#e0f2fe", to: "#7dd3fc", border: "#38bdf8", dot: "#38bdf8" },
  { from: "#f1f5f9", to: "#cbd5e1", border: "#94a3b8", dot: "#cbd5e1" },
  { from: "#ede9fe", to: "#c4b5fd", border: "#a78bfa", dot: "#b4a7ea" },
  { from: "#ccfbf1", to: "#99f6e4", border: "#2dd4bf", dot: "#a5e7ee" },
  { from: "#fef3c7", to: "#e7d3a8", border: "#d6b46a", dot: "#e2d3a8" },
];

const IconGem = (p) => (
  <Icon {...p}><path d="M6 3h12l3 6-9 12L3 9l3-6z" /><path d="M3 9h18M9 3l-1.5 6L12 21M15 3l1.5 6L12 21" /></Icon>
);

/** A centred section title in the page's style: navy heading, italic sky tagline, muted lead. */
function SectionHeading({ title, tagline, children }) {
  return (
    <div className="sr text-center mb-12 max-w-2xl mx-auto">
      <h2
        className="font-black tracking-tight leading-tight"
        style={{ color: NAVY, fontSize: "clamp(1.9rem, 4.5vw, 2.8rem)", textShadow: "0 6px 18px rgb(var(--theme-navy-rgb) / 0.16)" }}
      >
        {title}
      </h2>
      {tagline && <p className="mt-2 text-lg italic font-semibold" style={{ color: SKY }}>{tagline}</p>}
      {children && <p className="mt-4 text-[15px] leading-relaxed text-[#475569]">{children}</p>}
    </div>
  );
}

/**
 * The three engines as a stacked deck: the front card in full, the next two
 * fanned behind it. Swipe (or use the arrows / dots) to bring the next one
 * forward. Built by hand rather than with a carousel library because the
 * stacked look is the point, and three cards need no virtualisation.
 */
function EngineDeck({ engines, onTry }) {
  const [active, setActive] = useState(0);
  const touchX = useRef(null);
  const count = engines.length;
  const go = (step) => setActive((current) => (current + step + count) % count);

  return (
    <div className="max-w-md mx-auto">
      <div
        className="relative"
        onTouchStart={(e) => { touchX.current = e.touches[0].clientX; }}
        onTouchEnd={(e) => {
          if (touchX.current === null) return;
          const dx = e.changedTouches[0].clientX - touchX.current;
          touchX.current = null;
          if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
        }}
      >
        {/* The two cards behind, drawn first so the front one covers them. */}
        {[2, 1].map((depth) => {
          const engine = engines[(active + depth) % count];
          return (
            <div
              key={`back-${depth}`}
              aria-hidden="true"
              className="absolute inset-0 rounded-[28px] bg-white shadow-lg overflow-hidden transition-transform duration-500"
              style={{
                transform: `rotate(${depth === 1 ? -5 : 5}deg) translateY(${depth * 6}px) scale(${1 - depth * 0.03})`,
                zIndex: 3 - depth,
              }}
            >
              <div className="h-40" style={{ background: `linear-gradient(135deg, ${SKY} 0%, ${NAVY} 100%)`, opacity: 0.85 }} />
              <div className="p-6 text-sm font-black uppercase" style={{ color: NAVY }}>{engine.name}</div>
            </div>
          );
        })}

        {(() => {
          const { name, tag, Icon: EngineIcon, blurb, limit } = engines[active];
          return (
            <div key={name} className="relative z-10 rounded-[28px] bg-white shadow-2xl overflow-hidden" style={{ animation: "deckIn .45s ease both" }}>
              <div className="h-40 flex items-center justify-center text-white" style={{ background: `linear-gradient(135deg, ${SKY} 0%, ${NAVY} 100%)` }}>
                <EngineIcon size={64} />
              </div>
              <div className="p-6">
                <h3 className="text-2xl font-black uppercase tracking-tight" style={{ color: NAVY }}>{name}</h3>
                <div className="mt-1 flex items-center justify-between">
                  <span className="text-sm font-semibold uppercase tracking-wide text-[#64748b]">{tag}</span>
                  <span className="text-sm font-semibold" style={{ color: SKY }}>&larr; Swipe</span>
                </div>
                <p className="mt-4 text-sm leading-relaxed text-[#475569]">{blurb}</p>
                <p className="mt-3 flex items-start gap-2 text-xs leading-snug text-[#64748b]">
                  <span className="mt-0.5" style={{ color: SKY }}><IconShield size={14} /></span>
                  {limit}
                </p>
                <button
                  onClick={() => onTry(name)}
                  className="mt-5 w-full rounded-full border-2 border-[#e2e8f0] py-3 text-sm font-semibold text-[#0f172a] hover:border-[color:var(--theme-500)] hover:text-[color:var(--theme-600)] transition-colors"
                >
                  Try the {name.toLowerCase()} engine
                </button>
              </div>
            </div>
          );
        })()}
      </div>

      <div className="mt-8 flex items-center justify-center gap-4">
        <button onClick={() => go(-1)} aria-label="Previous engine" className="w-10 h-10 rounded-full flex items-center justify-center bg-white shadow border border-[#e2e8f0] text-[color:var(--theme-navy)] hover:text-[color:var(--theme-600)]">
          <FaChevronLeft size={13} />
        </button>
        {engines.map((engine, i) => (
          <button
            key={engine.name}
            onClick={() => setActive(i)}
            aria-label={`Show the ${engine.name} engine`}
            className="w-3 h-3 rounded-full transition-all"
            style={{ background: i === active ? SKY : "#cbd5e1", transform: i === active ? "scale(1.3)" : "none" }}
          />
        ))}
        <button onClick={() => go(1)} aria-label="Next engine" className="w-10 h-10 rounded-full flex items-center justify-center bg-white shadow border border-[#e2e8f0] text-[color:var(--theme-navy)] hover:text-[color:var(--theme-600)]">
          <FaChevronRight size={13} />
        </button>
      </div>
    </div>
  );
}

/**
 * The plans as a swipeable row of cards (native scroll-snap, so touch, trackpad
 * and keyboard scrolling all work without a library), with arrows and one
 * coloured dot per card. Every figure still comes from the catalogue.
 */
function PlanCarousel({ onChoose }) {
  const track = useRef(null);
  const [active, setActive] = useState(0);

  const cardStep = () => {
    const first = track.current?.firstElementChild;
    return first ? first.getBoundingClientRect().width + 20 : 1;
  };
  const scrollToCard = (i) => track.current?.scrollTo({ left: i * cardStep(), behavior: "smooth" });

  return (
    <div className="relative">
      <div
        ref={track}
        onScroll={() => setActive(Math.round((track.current?.scrollLeft || 0) / cardStep()))}
        className="plan-track flex gap-5 overflow-x-auto snap-x snap-mandatory pb-6 px-[7%] sm:px-2"
      >
        {PLANS.map((plan, i) => {
          const tone = PLAN_TONES[i % PLAN_TONES.length];
          const featured = PLANS.length > 2 && i === 1;
          const added = addedBy(plan.value);
          return (
            <div
              key={plan.value}
              className="snap-center shrink-0 w-[86%] sm:w-[46%] lg:w-[31.5%] rounded-[28px] border-2 p-7 flex flex-col text-center shadow-lg"
              style={{ background: `linear-gradient(150deg, ${tone.from} 0%, ${tone.to} 100%)`, borderColor: tone.border }}
            >
              <div className="mx-auto w-16 h-16 rounded-full bg-white/90 shadow flex items-center justify-center" style={{ color: tone.border }}>
                <IconGem size={30} />
              </div>
              <h3 className="mt-4 text-2xl font-black uppercase tracking-wide" style={{ color: NAVY }}>{plan.label || plan.value}</h3>
              <p className="mt-1 text-xs font-bold uppercase tracking-[0.2em] text-[#64748b]">
                {planKind(plan) === "corporate" ? "Team edition" : "Personal edition"}
                {featured ? " · Most used" : ""}
              </p>

              <div className="mt-5 flex items-end justify-center gap-8">
                <div>
                  <div className="text-3xl font-black leading-none" style={{ color: NAVY }}>{capabilitiesOf(plan.value).length}</div>
                  <div className="mt-1 text-xs text-[#475569]">Capabilities</div>
                </div>
                <div>
                  <div className="text-2xl font-black leading-none" style={{ color: NAVY }}>{priceLabel(plan)}</div>
                  <div className="mt-1 text-xs text-[#475569]">Price</div>
                </div>
              </div>

              <div className="my-5 h-px bg-white/70" />
              {plan.blurb && <p className="text-sm font-semibold uppercase leading-snug text-[#334155]">{plan.blurb}</p>}

              <button
                onClick={() => onChoose(plan.value)}
                className="mt-5 rounded-full py-3 text-sm font-black uppercase tracking-wide text-white shadow-md hover:shadow-lg transition-shadow"
                style={{ background: `linear-gradient(90deg, ${SKY} 0%, var(--theme-400) 100%)` }}
              >
                Get started
              </button>

              <ul className="mt-5 space-y-1.5 text-left text-xs text-[#334155]">
                {i > 0 && <li className="italic text-[#475569]">Everything in {PLANS[i - 1].label || PLANS[i - 1].value}, plus:</li>}
                {added.map((c) => (
                  <li key={c.id} className="flex items-start gap-2">
                    <span className="mt-0.5" style={{ color: NAVY }}><IconCheck size={13} /></span>
                    <span className="leading-relaxed">{c.label}</span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>

      {PLANS.length > 1 && (
        <>
          {/* Arrows from sm only: at phone width they sat on top of the card
              text, and swipe plus the dots below already cover navigation. */}
          <button onClick={() => scrollToCard(Math.max(0, active - 1))} aria-label="Previous plan" className="absolute left-0 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 shadow hidden sm:flex items-center justify-center" style={{ color: SKY_DEEP }}>
            <FaChevronLeft size={15} />
          </button>
          <button onClick={() => scrollToCard(Math.min(PLANS.length - 1, active + 1))} aria-label="Next plan" className="absolute right-0 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 shadow hidden sm:flex items-center justify-center" style={{ color: SKY_DEEP }}>
            <FaChevronRight size={15} />
          </button>
          <div className="mt-2 flex items-center justify-center gap-3">
            {PLANS.map((plan, i) => (
              <button
                key={plan.value}
                onClick={() => scrollToCard(i)}
                aria-label={`Show the ${plan.label || plan.value} plan`}
                className="rounded-full transition-all"
                style={{ width: 14, height: 14, background: i === active ? SKY : PLAN_TONES[i % PLAN_TONES.length].dot, boxShadow: i === active ? "0 0 0 4px #fff, 0 2px 8px rgb(var(--theme-500-rgb) / .45)" : "none" }}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/**
 * Opens the Studio in a new tab so the marketing page stays open behind it.
 * noopener keeps the Studio tab from holding a window.opener handle back to
 * this page. Sign-in lives in localStorage, so the new tab is already signed in.
 */
function openStudio(track, detail) {
  trackHomePageCta(track, detail);
  window.open("/TestRunner", "_blank", "noopener");
}

function Welcome() {
  const navigate = useNavigate();
  const branding = useBranding();

  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showFloatingCTA, setShowFloatingCTA] = useState(false);
  const [comparing, setComparing] = useState(false);

  // One handler for both the carousel and the comparison grid, so a plan
  // chosen from either is tracked and pre-selected on the form the same way.
  const choosePlan = (value) => {
    trackHomePageCta("plan_choose", { label: value });
    navigate("/NewRegistration?plan=" + encodeURIComponent(value));
  };
  // The apps a workspace can connect, from the server's catalog so this list
  // cannot drift from Settings → Connectors. Empty (section hidden) until it
  // loads, or if the backend cannot be reached.
  const [connectors, setConnectors] = useState([]);
  useEffect(() => {
    let live = true;
    getConnectorCatalog()
      .then((list) => live && setConnectors(list))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 72);
      setShowFloatingCTA(y > 480);
    };
    window.addEventListener("scroll", onScroll);
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    document.body.style.overflow = mobileMenuOpen ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [mobileMenuOpen]);

  // Scroll-triggered reveal using IntersectionObserver. Re-run when the
  // connector catalog arrives: its section mounts after the fetch, and an
  // element never observed would stay hidden. Already revealed ones keep "sv".
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => e.isIntersecting && e.target.classList.add("sv")),
      { threshold: 0.1 }
    );
    document.querySelectorAll(".sr, .sr-l, .sr-r").forEach((el) =>
      observer.observe(el)
    );
    return () => observer.disconnect();
  }, [connectors.length]);

  // The visit, and how far down it got.
  //
  // A second observer rather than a branch inside the reveal one above: that
  // one paints and this one measures, they want different geometry, and folding
  // them together would mean a change to an animation could silently change
  // what is being counted.
  //
  // The geometry is a band rather than a ratio of each section: a threshold is
  // a fraction of the element, so 0.35 of a section three screens tall can
  // never be met and that section would report as never reached. This fires
  // when a section enters the middle 70% of the viewport, which means the same
  // thing whatever its height.
  useEffect(() => {
    trackHomePageView();
    const observer = new IntersectionObserver(
      (entries) =>
        entries.forEach(
          (e) => e.isIntersecting && trackHomePageSection(e.target.dataset.section)
        ),
      { threshold: 0, rootMargin: "-15% 0px -15% 0px" }
    );
    document
      .querySelectorAll("[data-section]")
      .forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  // Only routes the router actually serves. See the note at the top of the file.
  const menuItems = [
    { name: "Contact", path: "/Contact" },
  ];

  // What the recorder can do today. Each of these is a real capability — the
  // engine picker, the data-set editor, the export button — not a plan.
  const features = [
    { Icon: IconRecord,  label: "Record & Replay",     note: "Clicks and typing become steps" },
    { Icon: IconHeal,    label: "Self-Healing",        note: "Repairs a moved locator" },
    { Icon: IconBrowser, label: "Real Browsers",       note: "Chromium, Firefox, WebKit" },
    { Icon: IconMobile,  label: "Mobile Apps",         note: "Android & iOS, over Mobilewright" },
    { Icon: IconChart,   label: "Load Testing",        note: "Virtual users and ramp-up, on k6" },
    { Icon: IconData,    label: "Data Sets",           note: "{{email}} instead of literals" },
    { Icon: IconClock,   label: "Scheduled Runs",      note: "Every 15m, hourly or daily" },
    { Icon: IconCode,    label: "Playwright Export",   note: "A spec you can commit" },
    { Icon: IconPipeline, label: "CI Pipelines",       note: "Parallel or sequential runs" },
    { Icon: IconImport,  label: "Qase Import",         note: "Bring existing cases in" },
    { Icon: IconTree,    label: "Projects & Suites",   note: "Organise what you record" },
    { Icon: IconShot,    label: "Failure Evidence",    note: "A shot of the failing step" },
    { Icon: IconLayers,  label: "Device Emulation",    note: "iPhone, Pixel, iPad viewports" },
    { Icon: IconCheck,   label: "Assertions",          note: "Check text and values" },
    { Icon: IconTag,     label: "Tags",                note: "Filter a run with --grep" },
    { Icon: IconPlay,    label: "Headless Runs",       note: "Replay without watching" },
    { Icon: IconClock,   label: "Waits",               note: "Explicit and implicit" },
    { Icon: IconPointer, label: "Hover & Scroll",      note: "Steps a click can't record" },
  ];

  // Capability claims, not invented metrics. Every number here is one a reader
  // can verify in the engine and device pickers.
  const facts = [
    { Icon: IconBrowser, number: "3",   label: "Browser Engines", sub: "Blink, Gecko, WebKit", color: "#34d399", bg: "rgba(16,185,129,0.14)" },
    { Icon: IconMobile,  number: "2",   label: "Mobile Platforms", sub: "Android & iOS",      color: "#60a5fa", bg: "rgba(59,130,246,0.16)" },
    { Icon: IconCode,    number: null,  label: "Code Export",     sub: "Playwright & Mobilewright specs",color: "#fbbf24", bg: "rgba(245,158,11,0.16)" },
    { Icon: IconShield,  number: null,  label: "No Code Needed",  sub: "Record, don't write",  color: "#a78bfa", bg: "rgba(139,92,246,0.18)" },
  ];

  // The three engines, described honestly — including what each cannot do. A
  // tester picks one of these on their first recording, and picking wrong costs
  // an afternoon, so the trade-offs belong on the page rather than in a doc.
  const engines = [
    {
      // Named, not blank: this card rendered with an empty heading, so the
      // engine a first-time visitor is most likely to use was the one the page
      // did not name.
      name: "In-page",
      tag: "Zero setup",
      Icon: IconPointer,
      blurb:
        "Drives the app inside this tab, in a same-origin iframe. Nothing to install and nothing to start — open the recorder and press record.",
      limit: "Confined to this origin: an external site cannot be read from a frame.",
    },
    {
      name: "Real browser",
      tag: "Any URL",
      Icon: IconBrowser,
      blurb:
        "Drives a real Playwright browser on the backend and streams the live view back. Chromium, Firefox or WebKit, so \"does this work in Safari\" is a question you can answer.",
      limit: "Needs the backend running with Playwright browsers installed.",
    },
    {
      name: "Mobile",
      tag: "Android & iOS",
      Icon: IconMobile,
      blurb:
        "Records a native app on a real device, emulator or simulator through Mobilewright. Taps, typing and swipes become the same step list, which replays there and exports as a Mobilewright spec.",
      limit: "Android needs adb and a device or emulator; iOS needs the backend on a Mac.",
    },
  ];

  // Record → organise → replay → report, which is the actual loop the product
  // is built around rather than a generic four-step marketing funnel.
  const workflow = [
    { n: "01", title: "Record", body: "Open a page and use it. Every click, keystroke and navigation becomes a step you can read and reorder." },
    { n: "02", title: "Organise", body: "File the recording under a project and suite, tag it, and point its values at a data set so it is not pinned to one login." },
    { n: "03", title: "Replay", body: "Run it in the browser you are sitting in, in a real Chromium, Firefox or WebKit, or on an Android or iOS device through Mobilewright — same steps, your choice of engine." },
    { n: "04", title: "Report", body: "Read the run: which step failed, how long it took, a screenshot of the moment it broke, and whether a locator had to heal itself." },
  ];

  // Versions are read from the backend's package.json rather than typed in here,
  // so a dependency bump is reflected on the page without anyone remembering to
  // update this list by hand.
  const versionOf = (pkg) => {
    const range = backendPackageJson.dependencies?.[pkg];
    return range ? `v${range.replace(/^[^\d]*/, "")}` : undefined;
  };

  // k6 is a downloaded binary (see the Dockerfile's K6_VERSION build arg), not
  // an npm dependency, so versionOf can't read it -- this constant is the one
  // other place that number has to be kept in step by hand.
  const K6_VERSION = "v2.4.0";

  // Named because they are what the product is genuinely built on, and each is
  // visible in the UI. No logos: hotlinking third-party marks from image search
  // is how a landing page ends up showing the wrong company's logo.
  //
  // A version is shown only where the label and the number genuinely refer to
  // the same thing. Mobilewright and k6 are the engines themselves; DB Testing shows the
  // client library actually driving it (pg) rather than a server version this
  // codebase has no way to know. API Automation and Security Testing have no
  // pinned dependency of their own at all, so they carry the "New" flag
  // instead of a fabricated number.
  const builtOn = [
    { name: "Playwright",           role: "Real-browser engine and export format", version: versionOf("playwright") },
    { name: "Mobilewright",         role: "Android & iOS device automation",        version: versionOf("mobilewright") },
    { name: "API Automation",       role: "Request, response and contract checks", isNew: true },
    { name: "k6",                   role: "Performance and load testing",          version: K6_VERSION, isNew: true },
    { name: "Security Testing",     role: "Vulnerability and penetration checks",  isNew: true },
    { name: "DB Testing",           role: "Data integrity and query validation",   version: versionOf("pg"), isNew: true },
  ];

  // What a tester actually asks before trying this, with the limits left in.
  // An FAQ that only answers the flattering questions is an advert; the two
  // below about storage and about what the scheduler cannot do are the ones
  // worth the space, because finding either out afterwards costs trust.
  const faqs = [
    {
      q: "Do I have to write any code?",
      a: "No. You record by using the app, and the steps are editable as a list — retype a value, reorder, delete. Code is something you can export when you want it, never something you have to write to get started.",
    },
    {
      q: "Where are my recorded tests stored?",
      a: "In your browser, against the origin you recorded them on — there is no account-wide cloud copy. Export writes the projects, suites, tests and data sets to a JSON file, and Import reads it back, which is also how you move a suite to another machine or share it with a colleague.",
    },
    {
      q: "Can it test a site that is not mine to embed?",
      a: "Yes, on the real-browser engine: it drives Playwright on the backend and streams the view back, so any URL on any origin works. The zero-setup in-page engine is confined to this origin — the same-origin policy stops it reading a frame it does not own.",
    },
    {
      q: "What does mobile testing need?",
      a: "For Android, adb and a device or emulator; Mobilewright, the engine, ships with TestExpress and needs no server of its own. If no device is attached, the recorder says so and offers to boot an emulator for you rather than handing you the commands, and it installs an APK you pick straight onto the device. iOS devices and simulators need the backend running on a Mac.",
    },
    {
      q: "Can it load-test my site or API?",
      a: "Yes, on Pro and above, with k6 on the backend. Give it up to 10 URLs, the virtual users, a ramp-up and the iterations, and every URL is put under load at once; the result is response times, error rates and throughput per URL, plus k6's full HTML report. It is capped on purpose — 50 virtual users, 200 iterations and five minutes a run — and it refuses private and loopback addresses. A test bigger than that belongs on a dedicated load-testing setup.",
    },
    {
      q: "What happens when the app's markup changes?",
      a: "A step records several locators, not one. If they all go stale, self-healing looks for the element a looser way, and acts only if exactly one answers. The repair is saved back to the test, shown on the step and counted in the run — and it can be switched off where a locator rewriting itself is a change somebody has to review.",
    },
    {
      q: "Can these run in CI?",
      a: "Export the spec and generate the pipeline file for your provider — it declares the browsers, the trigger, whether the suite runs on every core or one at a time, and the exact secret names your data set needs. The built-in schedule is the other option, but it is honest about its limit: it only fires while the recorder is open in a tab.",
    },
  ];

  // Icon colours for the About card's rows, alternating gold and sky like the
  // design this page follows.
  const aboutTones = ["#eab308", SKY, SKY, "#eab308"];

  const scrollToSection = (name) =>
    document.querySelector(`[data-section="${name}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    // pb-28 reserves room for the fixed mobile CTA bar at the bottom of the
    // page (see "Floating CTA" below); md:pb-0 because that bar is md:hidden.
    <div className="hp min-h-screen bg-[#f5f8fb] pb-28 md:pb-0">

      {/* ── Full-page loader ─────────────────────────────────── */}
      <PageLoader />

      {/* ── Animations ───────────────────────────────────────── */}
      <style>{`
        @keyframes heroFadeUp { from { opacity: 0; transform: translateY(32px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes floatUD  { 0%, 100% { transform: translateY(0px); } 50% { transform: translateY(-12px); } }
        @keyframes pulseDot { 0%, 100% { box-shadow: 0 0 0 0 rgba(16,185,129,0.55); } 60% { box-shadow: 0 0 0 7px rgba(16,185,129,0); } }
        @keyframes stepIn { from { opacity: 0; transform: translateX(-10px); } to { opacity: 1; transform: translateX(0); } }
        @keyframes deckIn { from { opacity: 0; transform: translateX(40px) rotate(3deg); } to { opacity: 1; transform: none; } }
        @keyframes cueBob { 50% { transform: translateY(6px); } }
        .ha1 { animation: heroFadeUp 0.65s ease both; }
        .ha2 { animation: heroFadeUp 0.65s 0.12s ease both; }
        .ha3 { animation: heroFadeUp 0.65s 0.24s ease both; }
        .ha4 { animation: heroFadeUp 0.65s 0.36s ease both; }
        .ha5 { animation: heroFadeUp 0.65s 0.48s ease both; }
        .fc1 { animation: floatUD 3.6s ease-in-out infinite; }
        .fc2 { animation: floatUD 3.6s 1.2s ease-in-out infinite; }
        .pulse-badge { animation: pulseDot 2s ease-in-out infinite; }
        .cue { animation: cueBob 1.8s ease-in-out infinite; }
        .st1 { animation: stepIn 0.5s 0.60s ease both; }
        .st2 { animation: stepIn 0.5s 0.78s ease both; }
        .st3 { animation: stepIn 0.5s 0.96s ease both; }
        .st4 { animation: stepIn 0.5s 1.14s ease both; }
        .st5 { animation: stepIn 0.5s 1.32s ease both; }
        .sr   { opacity: 0; transform: translateY(38px); transition: opacity 0.7s ease, transform 0.7s ease; }
        .sr.sv { opacity: 1; transform: none; }
        .d1 { transition-delay: 0.08s; } .d2 { transition-delay: 0.16s; } .d3 { transition-delay: 0.24s; }
        .d4 { transition-delay: 0.32s; } .d5 { transition-delay: 0.40s; } .d6 { transition-delay: 0.48s; }
        .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
        /* The plan carousel scrolls sideways; its scrollbar is replaced by the dots. */
        .plan-track { scrollbar-width: none; }
        .plan-track::-webkit-scrollbar { display: none; }
        /* Where the keyboard is: :focus-visible, so a mouse click leaves no ring. */
        .hp button:focus-visible, .hp a:focus-visible, .hp summary:focus-visible {
          outline: 2px solid ${SKY}; outline-offset: 3px; border-radius: 14px;
        }
        .hp .faq summary { list-style: none; cursor: pointer; }
        .hp .faq summary::-webkit-details-marker { display: none; }
        .hp .faq summary .chev { transition: transform 0.2s ease; }
        .hp .faq[open] summary .chev { transform: rotate(180deg); }
        @media (prefers-reduced-motion: reduce) {
          .ha1,.ha2,.ha3,.ha4,.ha5,.fc1,.fc2,.pulse-badge,.cue,.st1,.st2,.st3,.st4,.st5 { animation: none !important; }
          .sr { opacity: 1 !important; transform: none !important; transition: none !important; }
          .hp .faq summary .chev { transition: none !important; }
        }
      `}</style>

      {/* ── Header ───────────────────────────────────────────── */}
      <nav className={`fixed top-0 inset-x-0 z-50 bg-white transition-shadow duration-300 ${scrolled ? "shadow-md" : "border-b border-[#e2e8f0]"}`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-5 md:px-9 h-20 flex items-center justify-between gap-2">
          <button
            onClick={() => {
              trackHomePageCta("nav_brand");
              navigate("/HomePage");
            }}
            className="flex min-w-0 items-center gap-2.5 sm:gap-3"
            aria-label={`${branding.name} home`}
          >
            <TestExpressMark size={40} />
            {/* The wordmark an administrator set in Super Admin's User Settings;
                the drawer and footer read the same field. Two lines like the
                design: the name in navy, the tagline letter-spaced in sky. */}
            {/* min-w-0 + truncate: on the narrowest phones the tagline gives
                way instead of pushing the menu button off the screen. */}
            <span className="min-w-0 text-left leading-none">
              <span className="block truncate font-black text-xl tracking-wide" style={{ color: NAVY }}>{branding.name}</span>
              <span className="block mt-1.5 truncate text-[9px] sm:text-[10px] font-bold uppercase tracking-[0.04em] min-[360px]:tracking-[0.12em] sm:tracking-[0.32em] whitespace-nowrap" style={{ color: SKY }}>
                {branding.tagline}
              </span>
            </span>
          </button>

          {/* The full row (Studio button + socials) needs ~1000px beside the
              wordmark; below lg it wrapped onto two lines, so tablets get the
              drawer like phones do. */}
          <div className="flex flex-shrink-0 items-center gap-2 sm:gap-3">
            {/* For returning users: /TestRunner sends anyone not signed in to
                sign in first, so a first-time visitor is still steered to the
                hero's "Contact us". */}
            <button
              onClick={() => openStudio("nav_studio")}
              className="hidden lg:inline-flex items-center gap-1.5 whitespace-nowrap px-5 py-2.5 rounded-full uppercase tracking-wide border-2 text-sm font-bold transition-colors hover:text-white"
              style={{ borderColor: SKY, color: SKY_DEEP }}
              onMouseEnter={(e) => { e.currentTarget.style.background = SKY; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
            >
              {branding.name} Studio
              <VscArrowRight size={15} aria-hidden="true" />
            </button>
            {/* Hidden below lg: they move into the drawer rather than disappearing. */}
            {[
              { href: "https://www.linkedin.com/in/test-express-b365b2438", label: "LinkedIn", track: "nav_linkedin", Glyph: FaLinkedin },
              // Sample URL — swap for the real profile once it exists.
              { href: "https://twitter.com/testexpress", label: "Twitter", track: "nav_twitter", Glyph: FaXTwitter },
              { href: "https://www.instagram.com/wetestexpress/", label: "Instagram", track: "nav_instagram", Glyph: FaInstagram },
            ].map(({ href, label, track, Glyph }) => (
              <a
                key={label}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => trackHomePageCta(track)}
                aria-label={`${branding.name} on ${label}`}
                className="hidden lg:inline-flex p-2 rounded-lg text-[#475569] hover:bg-[color:var(--theme-100)] hover:text-[color:var(--theme-600)] transition-colors"
              >
                <Glyph size={20} />
              </a>
            ))}
            <button
              onClick={() => {
                trackHomePageCta("mobile_menu");
                setMobileMenuOpen(true);
              }}
              aria-label="Open menu"
              className="lg:hidden p-1.5 sm:p-2 rounded-lg text-[#475569] hover:bg-[color:var(--theme-100)] transition-colors"
            >
              <MdMenu size={28} />
            </button>
          </div>
        </div>
      </nav>

      {/* ── Mobile Drawer ────────────────────────────────────── */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-[60] lg:hidden">
          <div className="absolute inset-0 bg-black/50" onClick={() => setMobileMenuOpen(false)} />
          <div className="absolute top-0 right-0 h-full w-72 bg-white shadow-2xl flex flex-col">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#e2e8f0]">
              <div className="flex items-center gap-2">
                <TestExpressMark size={28} />
                <span className="font-black tracking-wide" style={{ color: NAVY }}>{branding.name}</span>
              </div>
              <button onClick={() => setMobileMenuOpen(false)} aria-label="Close menu" className="p-2 rounded-lg text-[#475569] hover:bg-[#f1f5f9] transition-colors">
                <MdClose size={22} />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto py-4 px-4 space-y-1">
              {menuItems.map((item) => (
                <button
                  key={item.name}
                  onClick={() => {
                    trackHomePageCta("nav_menu", { label: item.name });
                    setMobileMenuOpen(false);
                    navigate(item.path);
                  }}
                  className="w-full text-left px-4 py-3 rounded-xl text-[#475569] hover:bg-[color:var(--theme-100)] hover:text-[color:var(--theme-600)] font-medium text-sm transition-colors"
                >
                  {item.name}
                </button>
              ))}
            </nav>
            <div className="p-4 border-t border-[#e2e8f0] space-y-2">
              <button
                onClick={() => {
                  trackHomePageCta("drawer_create_account");
                  setMobileMenuOpen(false);
                  navigate("/NewRegistration");
                }}
                className="w-full py-3 rounded-full border-2 font-semibold text-sm transition-colors hover:bg-[color:var(--theme-100)]"
                style={{ borderColor: SKY, color: SKY_DEEP }}
              >
                Create account
              </button>
              <button
                onClick={() => {
                  setMobileMenuOpen(false);
                  openStudio("drawer_open_recorder");
                }}
                className="w-full py-3 rounded-full uppercase tracking-wide text-white font-semibold text-sm hover:opacity-90 transition-opacity"
                style={{ background: SKY }}
              >
                {branding.name} Studio
              </button>
              {/* The social icons hidden from the header row land here on a phone. */}
              <div className="flex items-center justify-center gap-2 pt-2">
                <a href="https://www.linkedin.com/in/test-express-b365b2438" target="_blank" rel="noopener noreferrer" onClick={() => trackHomePageCta("nav_linkedin")} aria-label={`${branding.name} on LinkedIn`} className="p-2 rounded-lg text-[#475569] hover:bg-[color:var(--theme-100)] hover:text-[color:var(--theme-600)] transition-colors"><FaLinkedin size={20} /></a>
                <a href="https://twitter.com/testexpress" target="_blank" rel="noopener noreferrer" onClick={() => trackHomePageCta("nav_twitter")} aria-label={`${branding.name} on Twitter`} className="p-2 rounded-lg text-[#475569] hover:bg-[color:var(--theme-100)] hover:text-[color:var(--theme-600)] transition-colors"><FaXTwitter size={20} /></a>
                <a href="https://www.instagram.com/wetestexpress/" target="_blank" rel="noopener noreferrer" onClick={() => trackHomePageCta("nav_instagram")} aria-label={`${branding.name} on Instagram`} className="p-2 rounded-lg text-[#475569] hover:bg-[color:var(--theme-100)] hover:text-[color:var(--theme-600)] transition-colors"><FaInstagram size={20} /></a>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Hero ─────────────────────────────────────────────── */}
      {/* A soft sky gradient (no photo to license) with everything centred,
          fading to white at the foot like the design. */}
      <section
        data-section="hero"
        className="relative overflow-hidden text-center"
        style={{ paddingTop: "80px", background: "linear-gradient(180deg, var(--theme-200) 0%, var(--theme-100) 38%, var(--theme-50) 70%, #f5f8fb 100%)" }}
      >
        <div className="absolute -top-32 -right-32 w-[460px] h-[460px] rounded-full pointer-events-none" style={{ background: "radial-gradient(circle, rgba(255,255,255,0.75) 0%, transparent 70%)" }} />
        <div className="absolute top-40 -left-32 w-[380px] h-[380px] rounded-full pointer-events-none" style={{ background: "radial-gradient(circle, rgb(var(--theme-500-rgb) / 0.18) 0%, transparent 70%)" }} />

        <div className="relative max-w-4xl mx-auto px-6 pt-16 md:pt-24">
          <div className="ha1 inline-flex items-center gap-2.5 bg-white/70 border border-white text-xs font-bold px-4 py-2.5 rounded-full mb-7 shadow-sm" style={{ color: SKY_DEEP }}>
            <span className="pulse-badge w-2 h-2 rounded-full inline-block" style={{ background: "var(--theme-500)" }} />
            Test Smarter &middot; Deliver Faster
          </div>

          <h1
            className="ha2 font-black leading-[1.05] tracking-tight"
            style={{ color: NAVY, fontSize: "clamp(2.4rem, 6.4vw, 4.4rem)", textShadow: "0 8px 24px rgb(var(--theme-navy-rgb) / 0.15)" }}
          >
            Less Code.
            <br />
            <span style={{ color: SKY }}>Better Automation</span>
          </h1>

          <p className="ha3 mt-6 text-[#334155] text-lg md:text-xl leading-relaxed max-w-2xl mx-auto">
            Build, run and scale automated tests with ease, empowering QA teams to achieve more with {branding.name}.
          </p>

          {/* The four claims, as a compact row under the lead. */}
          <div className="ha3 mt-7 flex flex-wrap items-center justify-center gap-x-6 gap-y-3">
            {HERO_HIGHLIGHTS.map(({ icon: HighlightIcon, title, detail }) => (
              <span key={title} className="inline-flex items-center gap-2 text-left">
                <span className="flex items-center justify-center w-9 h-9 rounded-full bg-white shadow-sm" style={{ color: SKY_DEEP }}>
                  <HighlightIcon size={17} />
                </span>
                <span className="text-xs font-bold leading-tight" style={{ color: NAVY }}>
                  {title}
                  <br />
                  <span className="font-semibold text-[#64748b]">{detail}</span>
                </span>
              </span>
            ))}
          </div>

          {/* A frosted card like the design's "upcoming stay": here a sample
              run, the same one the recorder preview below shows. */}
          <div className="ha4 mt-10 mx-auto max-w-xl rounded-[26px] border border-white/80 bg-white/45 backdrop-blur-md shadow-lg px-6 py-5">
            {/* The dot is inline so it wraps with the text on a phone instead of
                being stranded beside a two-line paragraph. */}
            <p className="text-[15px] leading-relaxed text-[#334155]">
              <span className="pulse-badge inline-block align-middle mr-2.5 w-2.5 h-2.5 rounded-full" style={{ background: "var(--theme-500)" }} />
              Sample run: <strong style={{ color: NAVY }}>checkout.spec</strong> &middot; 5 steps passed in 4.2s
            </p>
            <button
              onClick={() => openStudio("hero_status_open")}
              className="mt-3 inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-white px-5 py-2 text-sm font-black shadow-sm hover:shadow transition-shadow"
              style={{ color: NAVY }}
            >
              {/* The long label wrapped to three lines in a phone-width card. */}
              <span className="sm:hidden">Open in Studio</span>
              <span className="hidden sm:inline">View in {branding.name} Studio</span>
              <VscArrowRight />
            </button>
          </div>

          <div className="ha5 mt-9 flex flex-col sm:flex-row items-center justify-center gap-4">
            <button
              onClick={() => {
                trackHomePageCta("hero_register");
                navigate("/Contact");
              }}
              className="w-full sm:w-auto min-w-[220px] inline-flex items-center justify-center gap-2 px-8 py-4 rounded-2xl text-lg font-bold text-white shadow-lg hover:shadow-xl transition-all"
              style={{ background: SKY }}
            >
              Contact us Today <VscArrowRight />
            </button>
            <button
              onClick={() => {
                trackHomePageCta("hero_register_free");
                navigate("/NewRegistration");
              }}
              className="w-full sm:w-auto min-w-[220px] px-8 py-4 rounded-2xl text-lg font-bold border-[3px] bg-white/80 hover:bg-white transition-colors"
              style={{ borderColor: SKY, color: SKY }}
            >
              Register for free
            </button>
          </div>

          {/* A mock of the recorder, drawn rather than screenshotted so it
              cannot go stale against the product or cost a request. */}
          <div className="relative mx-auto mt-14 mb-12 max-w-[600px] text-left">
            <div className="relative rounded-2xl overflow-hidden border border-white bg-[#0f172a] shadow-2xl">
              <div className="flex items-center gap-2 px-4 py-3 border-b border-white/10" style={{ background: "#0b1220" }}>
                <span className="w-2.5 h-2.5 rounded-full" style={{ background: "#ef4444" }} />
                <span className="w-2.5 h-2.5 rounded-full" style={{ background: "#f59e0b" }} />
                <span className="w-2.5 h-2.5 rounded-full" style={{ background: "var(--theme-500)" }} />
                <span className="mono ml-3 text-[11px] px-2 py-1 rounded-md text-[color:var(--theme-300)] truncate" style={{ background: "rgba(255,255,255,0.06)" }}>
                  https://your-app.example/checkout
                </span>
                <span className="ml-auto inline-flex items-center gap-1.5 text-[10px] font-bold text-red-400">
                  <span className="w-2 h-2 rounded-full bg-red-500 inline-block" />
                  REC
                </span>
              </div>
              <div className="p-4 space-y-2" style={{ background: "#0f172a" }}>
                {[
                  { c: "var(--theme-300)", k: "navigate", v: "/checkout",          cls: "st1" },
                  { c: "var(--theme-300)", k: "click",    v: 'button "Continue"',  cls: "st2" },
                  { c: "var(--theme-200)", k: "fill",     v: "#email → {{email}}", cls: "st3" },
                  { c: "var(--theme-300)", k: "click",    v: 'button "Pay now"',   cls: "st4" },
                  { c: "var(--theme-300)", k: "assert",   v: '"Order confirmed"',  cls: "st5" },
                ].map((s, i) => (
                  <div key={s.k + i} className={`${s.cls} flex items-center gap-3 rounded-lg px-3 py-2`} style={{ background: "rgba(255,255,255,0.04)" }}>
                    <span className="mono text-[10px] w-5 text-right" style={{ color: "#475569" }}>{i + 1}</span>
                    <span className="mono text-[11px] font-bold w-16" style={{ color: s.c }}>{s.k}</span>
                    <span className="mono text-[11px] truncate" style={{ color: "#cbd5e1" }}>{s.v}</span>
                  </div>
                ))}
                <div className="flex items-center justify-between pt-2 mt-1 border-t border-white/5">
                  <span className="mono text-[10px]" style={{ color: "#64748b" }}>5 steps</span>
                  <span className="mono text-[10px] font-bold" style={{ color: "#34d399" }}>passed in 4.2s</span>
                </div>
              </div>
            </div>
            {/* The badges used to sit on the mock and hid its URL bar and result
                line. From xl the gutters beside it are wide enough (at lg the
                right one clipped "Self-healing"), so they float there; below xl
                they sit under it: a row from sm, full-width cards on a phone. */}
            <div className="mt-6 flex flex-col sm:flex-row justify-center gap-3 xl:mt-0 xl:block">
              <div className="fc1 xl:absolute xl:top-10 xl:right-full xl:mr-6 whitespace-nowrap bg-white rounded-2xl px-4 py-3 shadow-lg border border-[#e2e8f0] flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: "var(--theme-100)", color: SKY_DEEP }}>
                  <IconBrowser size={20} />
                </div>
                <div>
                  <div className="text-xl font-black leading-none" style={{ color: NAVY }}><CountUp value="3" /></div>
                  <div className="text-xs text-[#64748b] mt-0.5">Browser engines</div>
                </div>
              </div>
              <div className="fc2 xl:absolute xl:bottom-10 xl:left-full xl:ml-6 whitespace-nowrap bg-white rounded-2xl px-4 py-3 shadow-lg border border-[#e2e8f0] flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center text-amber-600" style={{ background: "rgba(245,158,11,0.16)" }}>
                  <IconHeal size={20} />
                </div>
                <div>
                  <div className="text-sm font-black leading-none" style={{ color: NAVY }}>Self-healing</div>
                  <div className="text-xs text-[#64748b] mt-0.5">Locators repair themselves</div>
                </div>
              </div>
            </div>
          </div>

          <button onClick={() => scrollToSection("facts")} className="cue inline-flex flex-col items-center gap-1 pb-10 text-sm text-[#64748b]">
            Scroll to explore
            <Icon size={20}><path d="M6 9l6 6 6-6" /></Icon>
          </button>
        </div>
      </section>

      {/* ── About ────────────────────────────────────────────── */}
      {/* One raised white card: the name, a tagline, the four capability facts
          as icon rows (claims a reader can check in the pickers, not invented
          metrics), and what the product is in a paragraph. */}
      <section data-section="facts" className="px-4 pt-6 pb-20">
        <div className="sr max-w-3xl mx-auto rounded-[32px] bg-white shadow-[0_20px_60px_rgba(15,23,42,0.08)] px-7 py-12 md:px-14">
          <h2 className="text-center font-black tracking-tight leading-tight" style={{ color: NAVY, fontSize: "clamp(2rem, 5vw, 3rem)", textShadow: "0 6px 18px rgb(var(--theme-navy-rgb) / 0.16)" }}>
            About {branding.name}
          </h2>
          <p className="mt-3 text-center text-lg italic font-semibold" style={{ color: SKY }}>Test automation without the code</p>

          <ul className="mt-10 space-y-8 max-w-xl mx-auto">
            {facts.map(({ Icon: FactIcon, number, label, sub }, i) => (
              <li key={label} className="flex items-start gap-5">
                <span className="mt-1 shrink-0" style={{ color: aboutTones[i % aboutTones.length] }}><FactIcon size={28} /></span>
                <div>
                  <h3 className="text-xl md:text-2xl font-bold" style={{ color: NAVY }}>
                    {number && <><CountUp value={number} /> </>}{label}
                  </h3>
                  <p className="mt-1 text-[15px] leading-relaxed text-[#475569]">{sub}</p>
                </div>
              </li>
            ))}
          </ul>

          {/* Justified only from sm: in a phone-width column it opens wide
              gaps between words. */}
          <p className="mt-10 max-w-xl mx-auto text-left sm:text-justify text-[16px] leading-relaxed text-[#334155]">
            {branding.name} records a test while you use your app, replays it in a real browser or on a real
            Android or iOS device through Mobilewright, and exports it as a Playwright or Mobilewright spec
            whenever you want the code. When the question is how it holds up under load, k6 answers it. Our
            focus is on tests that a whole QA team can build, read and keep running.
          </p>

          <div className="mt-9 text-center">
            <button
              onClick={() => {
                trackHomePageCta("about_learn_more");
                scrollToSection("features");
              }}
              className="px-12 py-4 rounded-full text-lg font-bold text-white shadow-lg hover:shadow-xl transition-shadow"
              style={{ background: SKY }}
            >
              Learn More
            </button>
          </div>
        </div>
      </section>

      {/* ── Features ─────────────────────────────────────────── */}
      <section data-section="features" className="py-20 px-4 bg-white">
        <div className="max-w-6xl mx-auto">
          <SectionHeading title="Everything in the Recorder" tagline="What it does">
            Not a roadmap. Every tile below is a control that exists in the recorder today — open one and you land on it.
          </SectionHeading>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 md:gap-5">
            {features.map(({ Icon: I, label, note }, index) => (
              <button
                key={label}
                onClick={() => openStudio("feature_tile", { label })}
                className={`sr d${(index % 6) + 1} group text-left p-5 rounded-[22px] bg-[#f5f8fb] border border-[#e2e8f0] hover:bg-white hover:border-[color:var(--theme-300)] hover:-translate-y-1.5 hover:shadow-xl transition-all duration-300`}
              >
                <div className="w-11 h-11 rounded-xl flex items-center justify-center mb-3 bg-white shadow-sm group-hover:scale-110 transition-transform duration-300" style={{ color: SKY_DEEP }}>
                  <I size={22} />
                </div>
                <p className="text-sm font-bold leading-tight group-hover:text-[color:var(--theme-600)] transition-colors" style={{ color: NAVY }}>{label}</p>
                <p className="mt-1 text-xs text-[#64748b] leading-relaxed">{note}</p>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* ── Export banner ────────────────────────────────────── */}
      <div data-section="export" className="sr px-4 md:px-12 py-14 bg-[#f5f8fb]">
        <div className="max-w-6xl mx-auto rounded-[32px] overflow-hidden shadow-2xl" style={{ background: `linear-gradient(135deg, ${NAVY} 0%, var(--theme-900) 60%, ${SKY_DEEP} 100%)` }}>
          {/* Side by side only from lg: at tablet width the code sample ran
              past its box and the heading broke a word per line. */}
          <div className="grid lg:grid-cols-2 gap-8 p-6 sm:p-8 md:p-12 items-center">
            <div className="min-w-0">
              <p className="text-xs md:text-sm font-bold uppercase tracking-[0.25em] text-[color:var(--theme-300)] mb-3">No lock-in</p>
              <h2 className="text-3xl md:text-4xl font-black text-white leading-tight mb-4">
                Your recording is<br className="hidden sm:block" /> just Playwright
              </h2>
              <p className="text-white/75 text-[15px] leading-relaxed mb-7 max-w-sm">
                Every web recording exports as a Playwright spec you can read, review and commit.
                If you ever stop using {branding.name}, the tests keep running.
              </p>
              <button
                onClick={() => openStudio("export_try")}
                className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full text-sm font-bold bg-white hover:bg-[color:var(--theme-100)] transition-colors"
                style={{ color: NAVY }}
              >
                <IconCode size={16} />
                Try the export
              </button>
            </div>
            <div className="min-w-0 rounded-2xl overflow-hidden border border-white/15" style={{ background: "rgba(2,6,23,0.55)" }}>
              <div className="px-4 py-2.5 border-b border-white/10 mono text-[11px] text-[#94a3b8]">checkout.spec.ts</div>
              <pre className="mono text-[11px] leading-relaxed p-4 overflow-x-auto" style={{ color: "#cbd5e1" }}>
{`test('checkout', async ({ page }) => {
  await page.goto(BASE_URL + '/checkout');
  await page.getByRole('button',
    { name: 'Continue' }).click();
  await page.fill('#email', DATA.email);
  await page.getByRole('button',
    { name: 'Pay now' }).click();
  await expect(page.getByText(
    'Order confirmed')).toBeVisible();
});`}
              </pre>
            </div>
          </div>
        </div>
      </div>

      {/* ── Engines ──────────────────────────────────────────── */}
      <section data-section="engines" className="py-20 px-4 bg-[#f5f8fb]">
        <div className="max-w-6xl mx-auto">
          <SectionHeading title="Same Steps, Your Choice of Engine" tagline="Three engines">
            One recording runs on all three. Each has a trade-off, so here they are — picking the wrong one costs an afternoon.
          </SectionHeading>
          <EngineDeck
            engines={engines}
            onTry={(name) => openStudio("engine_try", { label: name })}
          />
        </div>
      </section>

      {/* ── Workflow ─────────────────────────────────────────── */}
      <section data-section="workflow" className="py-20 px-4 bg-white">
        <div className="max-w-6xl mx-auto">
          <SectionHeading title="From Click to Report" tagline="How it works">
            Four steps, and none of them is writing code.
          </SectionHeading>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {workflow.map(({ n, title, body }, index) => (
              <div key={n} className={`sr d${(index % 4) + 1} rounded-[24px] bg-[#f5f8fb] p-7 border border-[#e2e8f0] hover:shadow-lg hover:-translate-y-1 transition-all duration-300`}>
                <span className="text-5xl font-black leading-none" style={{ color: "var(--theme-200)" }}>{n}</span>
                <h3 className="mt-3 text-xl font-black" style={{ color: NAVY }}>{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#475569]">{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Built on ─────────────────────────────────────────── */}
      <section data-section="built_on" className="py-20 px-4 bg-[#f5f8fb]">
        <div className="max-w-6xl mx-auto">
          <SectionHeading title="Standards, Not a Black Box" tagline="Built on">
            {branding.name} drives tools your team already trusts, and hands the work back in their formats.
          </SectionHeading>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            {builtOn.map(({ name, role, version, isNew }, i) => (
              <div key={name} className={`sr d${(i % 6) + 1} rounded-[22px] bg-white px-6 py-5 shadow-[0_6px_24px_rgba(15,23,42,0.06)] border border-[color:var(--theme-100)]`}>
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                  <div className="font-black" style={{ color: NAVY }}>{name}</div>
                  {version && <span className="mono text-[10px] font-bold" style={{ color: SKY_DEEP }}>{version}</span>}
                  {isNew && <span className="text-[9px] font-black uppercase tracking-[0.08em] text-white px-1.5 py-0.5 rounded-full" style={{ background: SKY }}>New</span>}
                </div>
                <div className="text-xs text-[#475569] mt-1 leading-relaxed">{role}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Architecture ───────────────────────────────────────── */}
      <section data-section="architecture" className="py-20 px-4 bg-white overflow-hidden">
        <div className="max-w-6xl mx-auto">
          <SectionHeading title="Platform Architecture" tagline="How it fits together">
            A browser client, an API that orchestrates every run, and pluggable engines and AI models behind it, with reports, code and pipelines as the output.
          </SectionHeading>
          <ArchitectureDiagram name={branding.name} />
        </div>
      </section>

      {/* ── Connectors ───────────────────────────────────────── */}
      {/* Mounts once the catalog has loaded; the reveal effect re-observes then. */}
      {connectors.length > 0 && (
        <section data-section="connectors" className="py-20 px-4 bg-white">
          <div className="max-w-6xl mx-auto">
            <SectionHeading title="Connect the Tools You Already Use" tagline={`${connectors.length} MCP servers`}>
              Bring your own AI, push cases to your test manager, file defects and send results where your team already works.
            </SectionHeading>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {connectors.map((c, i) => (
                <div key={c.id} className={`sr d${(i % 6) + 1} flex items-start gap-4 rounded-[22px] bg-[#f5f8fb] px-5 py-4 border border-[#e2e8f0] hover:shadow-lg hover:-translate-y-0.5 transition-all duration-300`}>
                  <ConnectorIcon id={c.id} name={c.name} size={40} />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                      <span className="font-black" style={{ color: NAVY }}>{c.name}</span>
                      <span className="text-[10px] font-bold uppercase tracking-[0.06em]" style={{ color: SKY_DEEP }}>{c.category}</span>
                    </div>
                    <p className="text-xs text-[#475569] mt-1 leading-relaxed">{c.description}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ── Plans ────────────────────────────────────────────── */}
      {/* Every figure comes from the catalogue in the database — nothing here
          is typed into the page, so it cannot drift from what the registration
          form and Super Admin say. */}
      <section data-section="plans" className="py-20 px-4 bg-white">
        <div className="max-w-6xl mx-auto">
          <SectionHeading title="Plans" tagline="Start free, add engines later">
            Every tier records, replays and exports. What the paid ones add is where the test runs — a real
            browser, a real device — and the automation around a suite.
          </SectionHeading>
          <PlanCarousel onChoose={choosePlan} />
          {/* This used to navigate to the registration form, which compares
              nothing; it now opens the capability grid in place. */}
          <div className="mt-12 text-center">
            <button
              onClick={() => {
                if (!comparing) trackHomePageCta("plans_compare");
                setComparing((open) => !open);
              }}
              aria-expanded={comparing}
              aria-controls="plan-comparison"
              className="inline-flex items-center gap-3 px-10 py-4 rounded-full text-lg font-bold text-white shadow-lg hover:shadow-xl transition-shadow"
              style={{ background: `linear-gradient(90deg, ${SKY} 0%, ${NAVY} 100%)` }}
            >
              {comparing ? "Hide comparison" : "Compare plans"}
              <span className="inline-flex w-7 h-7 rounded-full border-2 border-white items-center justify-center text-sm font-black">{comparing ? "×" : "i"}</span>
            </button>
          </div>
          {comparing && (
            <div id="plan-comparison" className="mt-8">
              <PlanComparison onChoose={choosePlan} />
            </div>
          )}
          {/* What a plan is and is not, stated where somebody is deciding. */}
          <p className="sr mt-8 text-center text-[11px] leading-relaxed text-[#64748b] max-w-2xl mx-auto">
            A plan decides which capabilities the recorder offers your account — a tier without the real-browser
            engine shows it disabled rather than hiding it. Signing up does not take a payment: there is no
            checkout here, and an account starts on whichever plan you pick.
          </p>
        </div>
      </section>

      {/* ── Questions ────────────────────────────────────────── */}
      {/* The design's dark navy band. It holds the questions rather than
          testimonials: there are no customer quotes to show, and inventing
          some is the one thing this page must not do. */}
      <section data-section="faq" className="py-20 px-4" style={{ background: NAVY }}>
        <div className="max-w-5xl mx-auto">
          <div className="sr text-center mb-12">
            <h2 className="font-black text-white tracking-tight" style={{ fontSize: "clamp(1.9rem, 4.5vw, 2.8rem)" }}>Before You Record Anything</h2>
            <p className="mt-3 text-white/70 text-[15px] max-w-lg mx-auto leading-relaxed">
              Including the parts that are limits rather than features — they are cheaper to read here than to discover on your third test.
            </p>
          </div>
          <div className="grid md:grid-cols-2 gap-4">
            {faqs.map(({ q, a }, i) => (
              <details
                key={q}
                className={`faq sr d${(i % 6) + 1} rounded-[24px] bg-white/10 border border-white/10 hover:bg-white/[0.14] transition-colors duration-300`}
                onToggle={(e) => e.currentTarget.open && trackHomePageCta("faq_open", { label: q })}
              >
                <summary className="flex items-start gap-3 p-6">
                  <span className="flex-1 text-[15px] font-bold text-white leading-snug">{q}</span>
                  <span className="chev text-[color:var(--theme-300)] mt-0.5 flex-shrink-0" aria-hidden="true">
                    <Icon size={18}><path d="M6 9l6 6 6-6" /></Icon>
                  </span>
                </summary>
                <p className="px-6 pb-6 -mt-1 text-sm text-white/75 leading-relaxed italic">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ── Closing call to action ───────────────────────────── */}
      {/* The page ends on the same two doors the header offers: by here the
          header has scrolled away and the mobile bar is not on desktop. */}
      <section data-section="cta" className="px-4 md:px-12 py-16 bg-[#f5f8fb]">
        <div className="sr max-w-5xl mx-auto rounded-[32px] bg-white shadow-[0_20px_60px_rgba(15,23,42,0.08)] px-8 py-12 md:px-14 md:py-14 text-center">
          <h2 className="font-black tracking-tight leading-tight" style={{ color: NAVY, fontSize: "clamp(1.7rem, 4vw, 2.5rem)" }}>
            Your first test is a recording,
            <br className="hidden sm:block" /> not a file to write
          </h2>
          <p className="mt-4 text-[#475569] text-[15px] leading-relaxed max-w-xl mx-auto">
            Open a page, use it once, and press save. Everything else on this page — the real browsers, the Android
            and iOS devices, the Playwright and Mobilewright export — is something you reach for afterwards,
            from the same recording.
          </p>
          <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-4">
            <button
              onClick={() => {
                trackHomePageCta("cta_register");
                navigate("/NewRegistration");
              }}
              className="w-full sm:w-auto px-10 py-4 rounded-full text-base font-bold text-white shadow-lg hover:shadow-xl transition-shadow"
              style={{ background: SKY }}
            >
              Register for free
            </button>
            <button
              onClick={() => {
                trackHomePageCta("cta_sign_in");
                navigate("/my-app");
              }}
              className="w-full sm:w-auto px-10 py-4 rounded-full text-base font-bold border-2 bg-white hover:bg-[color:var(--theme-100)] transition-colors"
              style={{ borderColor: SKY, color: SKY_DEEP }}
            >
              Sign in
            </button>
          </div>
        </div>
      </section>

      {/* ── Footer ───────────────────────────────────────────── */}
      {/* No bottom padding of its own: the page wrapper's pb-28 already
          clears the fixed mobile CTA bar, and both together left a blank band. */}
      <footer data-section="footer" className="bg-white border-t border-[#e2e8f0] text-[#475569]">
        <div className="max-w-7xl mx-auto px-8 py-14 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-10">
          <div>
            <div className="flex items-center gap-3 mb-4">
              <TestExpressMark size={32} />
              <span className="font-black tracking-wide" style={{ color: NAVY }}>{branding.name}</span>
            </div>
            <p className="text-sm leading-relaxed">
              Record a test by using your app. Replay it in a real browser or on a real device.
              Export it as Playwright whenever you want the code.
            </p>
          </div>
          {[
            // Plain text: these columns list what the product does; the header
            // and the calls to action are what take you into the app.
            { title: "Product", items: ["Open the recorder", "Sign in", "Create account", "Your profile"] },
            { title: "Engines", items: ["Playwright", "Chromium · Firefox · WebKit", "Mobilewright", "k6", "Extent Reports"] },
            { title: "Capabilities", items: ["Self-healing locators", "Named data sets", "Scheduled runs", "Playwright export"] },
          ].map(({ title, items }) => (
            <div key={title}>
              <h3 className="text-xs font-bold uppercase tracking-[0.18em] mb-5" style={{ color: NAVY }}>{title}</h3>
              <ul className="space-y-3 text-sm">{items.map((item) => <li key={item}>{item}</li>)}</ul>
            </div>
          ))}
        </div>
        <div className="border-t border-[#e2e8f0] max-w-7xl mx-auto px-8 py-5 text-xs flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>© {new Date().getFullYear()} {branding.name}. All rights reserved.</span>
          <span>
            Email:{" "}
            <a href="mailto:wetestexpress@gmail.com" className="hover:text-[color:var(--theme-600)] transition-colors">wetestexpress@gmail.com</a>
          </span>
        </div>
      </footer>

      {/* ── Floating CTA (mobile) ────────────────────────────── */}
      <div
        className={`md:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-[#e2e8f0] transition-all duration-300 ${
          showFloatingCTA ? "translate-y-0 opacity-100" : "translate-y-full opacity-0"
        }`}
      >
        <div className="flex items-center gap-3 px-4 py-3">
          <button
            onClick={() => {
              trackHomePageCta("floating_sign_in");
              navigate("/my-app");
            }}
            className="flex-1 py-3 rounded-full border-2 font-semibold text-sm"
            style={{ borderColor: SKY, color: SKY_DEEP }}
          >
            Sign in
          </button>
          <button
            onClick={() => openStudio("floating_open_recorder")}
            className="flex-[2] py-3 rounded-full text-white font-bold text-sm hover:opacity-90 transition-opacity"
            style={{ background: SKY }}
          >
            Open the Recorder →
          </button>
        </div>
        <div style={{ height: "env(safe-area-inset-bottom, 0px)" }} />
      </div>

      {/* ── Back to Top ──────────────────────────────────────── */}
      <button
        onClick={() => {
          trackHomePageCta("back_to_top");
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
        aria-label="Back to top"
        className={`fixed bottom-20 right-4 md:bottom-6 md:right-6 z-40 w-10 h-10 rounded-full flex items-center justify-center shadow-lg transition-all duration-300 ${
          showFloatingCTA ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4 pointer-events-none"
        }`}
        style={{ background: SKY }}
      >
        <FaChevronUp size={14} className="text-white" />
      </button>

    </div>
  );
}

export default Welcome;
