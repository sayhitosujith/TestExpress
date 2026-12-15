import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import TestExpressMark from "./TestExpressMark";
// The name and tagline the headers render, chosen in Super Admin's settings and
// kept in this browser. Defaults are the ones this screen always showed.
import { useBranding } from "./appBranding";
import { useAuth } from "./context/AuthContext";
import { updateMyProfile } from "./api/auth";
import { closeBrowserSession, getEngines, getLlmInfo, listBrowserSessions } from "./api/runnerInfo";
import { getClientIp } from "./api/clientIp";
import { writeClipboard } from "./clipboard";
import { DEPLOY_PARTS, ageLabel, deployStatus, engineHint, loadConnectors, useDeployments, useLoaded } from "./settingsFeeds";
import { fileToAvatarDataUrl } from "./avatarImage";
import useSwitchBack from "./useSwitchBack";
// Asked rather than hardcoded: the same table the router guards /SuperAdmin
// with decides whether this menu offers it, so the entry can never appear for
// a role RoleRoute would turn away at the door.
import { canVisit, PRIVILEGED_ROLES, roleAllowed, roleName } from "./routeAccess";
import { Icon, PipelineIcon } from "./testrunner/viewKit";
import TopBarTools from "./testrunner/TopBarTools";
import { getConnectors, getMyConnectors, myConnectors, serverConnectors } from "./api/connectors";
import { useConnectorForm } from "./useConnectorForm";
import ConnectorIcon from "./ConnectorIcon";
import { upsertQaseFolders } from "./testrunner/qaseImport";
// What the signed-in account's plan includes. One module answers it for every
// control here, so a capability cannot be enforced in one place and forgotten
// in another — see ./plans for the tier rules and the Super Admin exemption.
import { PLANS, can, planKind, planOfUser, priceLabel, refusalFor, refreshPlans } from "./plans";
// What a Corporate account sees that an individual one does not — see the note
// at the top of that module.
import TeamWorkspace from "./TeamWorkspace";
// Buying a plan from inside the app. The same checkout the registration flow
// uses — see src/Checkout.jsx — so an upgrade and a first purchase settle
// through one path rather than two that can disagree.
import { openCheckout } from "./api/checkout";
// What the Corporate plan buys. Every call is scoped to the signed-in account
// server-side — see src/api/corporate.js.
import {
  addTeamMember,
  createToken,
  getActivity,
  getTeam,
  getTokens,
  removeTeamMember,
  revokeToken,
} from "./api/corporate";
// User story -> test, written server-side against the real page.
import { generateTestFromStory, startPageOf } from "./api/storyTest";
import { getJiraIssue } from "./api/jira";
import RecorderAgentBar from "./testrunner/RecorderAgentBar";
// The theme, now that the copy that used to live in this file has moved there —
// the tidy-up the old comment said was due. Both screens read one key, and only
// that module knows that "auto" has to keep re-resolving against the clock.
import { DARK_FROM_HOUR, DARK_UNTIL_HOUR, hourLabel, useAppTheme } from "./theme";
import {
  RemoteSession,
  browserLabel,
  remoteCapabilities,
  toViewportCoords,
  keyInputFor,
} from "./trRemote";
// The native-mobile engine. MobileSession implements the same interface as
// RemoteSession on purpose, so everything downstream of "a session the server
// drives" is shared rather than branched — see the `driven` flag below.
import {
  MobileSession,
  appLabel,
  emulatorOptions,
  installApk,
  mobileApps,
  mobileCapabilities,
  mobileKeyInputFor,
  startEmulator,
} from "./trMobile";
import {
  KIND_IMAGE,
  captureCss,
  captureDomShot,
  loadShots,
  pruneShots,
  saveShots,
  shrinkJpeg,
  snapshotSrcDoc,
} from "./trShots";
// The Playwright export, and the owner/tag helpers it reads. Shared with
// scripts/review-tests.js, which generates the same specs from Node.
import {
  ownerLabel,
  ownerOf,
  parseTags,
  specName,
  tagLabel,
  tagsOf,
} from "./testrunner/spec";
// The Mobilewright export. A native recording cannot become a Playwright spec, so the
// two generators sit side by side and `isMobileTest` picks between them.
import { isMobileTest, mobileSpecName } from "./testrunner/mobileSpec";
// Page Object Model generation — what "Export spec" and the live code view both
// emit. A flat spec carries its selectors inline, so the same button recorded in
// six tests is six copies of one selector; a page object is the one place it
// lives. See ./testrunner/pom.
import { toMobilewrightPom, toPlaywrightPom } from "./testrunner/pom";
// CI pipeline generation for the specs above — the file that makes a recorded
// suite run without anybody remembering to. See ./testrunner/pipeline.
import { BROWSERS, PROVIDERS, TRIGGERS, secretEnv, toPipeline } from "./testrunner/pipeline";
// The downloadable run report — an Extent-style dashboard in one self-contained
// HTML file. See ./testrunner/reportDoc.
import { toReportHtml } from "./testrunner/reportDoc";
import { plainStep } from "./testrunner/reportSteps";
import JiraFlow from "./testrunner/JiraFlow";
import ProjectDialog from "./testrunner/ProjectDialog";
import { jiraFiles, singleRunReport } from "./testrunner/jiraArtifacts";
// Load testing (k6). Its own file and its own modal component, not a
// fourth branch of the step-by-step engine picker above: a load test is a
// batch job the server runs to completion and reports on, not a session this
// component steps through one recorded action at a time. See its own file for
// why, and Backend/routes/performance.js for how it runs.
import PerformanceModal from "./testrunner/PerformanceModal";
import Dashboard from "./testrunner/Dashboard.jsx";
import EngineUpdatesNotice from "./testrunner/EngineUpdatesNotice.jsx";
import EngineLogo from "./EngineLogo";
import { kindEngine, runEngine } from "./testrunner/engines";
import SideNav from "./testrunner/SideNav.jsx";
import TestCasesView from "./testrunner/TestCasesView.jsx";
import TestPlansView from "./testrunner/TestPlansView.jsx";
import CoverageView from "./testrunner/CoverageView.jsx";
import DefectsView from "./testrunner/DefectsView.jsx";
import ResultsView from "./testrunner/ResultsView.jsx";
import { ComingSoon } from "./testrunner/viewKit.jsx";
import FilesView from "./testrunner/FilesView.jsx";
import GitView from "./testrunner/GitView.jsx";
import ReportsView from "./testrunner/ReportsView.jsx";
import { buildWorkspaceFiles } from "./testrunner/workspaceFiles";
import { LIFECYCLE, lifecycleOf, recentExecutions } from "./testrunner/dashboardStats";
import { loadAutoHeal, persistAutoHeal } from "./testrunner/autoHealPref";
// Self-healing locators: what to try once every recorded selector has gone
// stale. Shared with the backend engine, which requires it straight from Node,
// so the module is CommonJS — and the bundler will only hand out its default
// here, not named bindings. Destructured below the imports for that reason.
// The localStorage home of the recorded tests and the Project › Suite tree.
// Shared with QaseImport, which files AI-generated cases into the same store.
import {
  RECORDED_KEY,
  RUNS_KEY,
  SCHEDULES_KEY,
  loadPipelineSettings,
  loadProjects,
  loadRecorded,
  loadTestData,
  persistPipelineSettings,
  persistProjects,
  persistRecorded,
  persistTestData,
} from "./testrunner/store";
// Named test data: {{email}} in a step, resolved from a data set at playback.
// Shared with the Playwright export and the Node CLI — see ./testrunner/testdata.
import {
  DYNAMIC_TOKENS,
  auditSteps,
  hasRef,
  hasRows,
  iterationsOf,
  makeResolver,
  normKey,
  resolveStep,
  rowKeys,
  rowLabel,
  rowValues,
  rowsOf,
  setFor,
  varsOf,
} from "./testrunner/testdata";
// The REST step. The model, the operators and the pass/fail decision are shared
// with the server engine and the Playwright export, so a check means the same
// thing in the recorder as it does in CI — see ./testrunner/apiStep.
import {
  describeApi,
  evaluate as evaluateApi,
  extractFrom as extractApi,
  headersObject,
  normalize as normalizeApi,
  resolveApiStep,
  summarize as summarizeApi,
} from "./testrunner/apiStep";
// The authoring panel for a REST step. Its own file because this one is already
// far too long to be taking on another editor — see the note at its head.
import ApiStepEditor from "./ApiStepEditor";
// The countdown behind the self-starting emulator below. Its own module — see
// the note at its head.
import useAutoStart, { AUTO_CANCEL_BTN } from "./useAutoStart";

// Self-healing locators: what to try once every recorded selector has gone
// stale. Required rather than imported because the module is CommonJS — the
// backend engine loads the same file straight from Node — and the bundler
// declines to hand out named ES bindings from it. Below the imports because a
// require is a statement, and a statement between imports is a lint error.
const { describeHeal, healInDocument, textMatch } = require("./testrunner/selfHeal");
const { parsePw, pickInPage } = require("./testrunner/pwLocator");


/*
 * TestRunner — a Playwright-style test recorder with two interchangeable engines.
 *
 * Tests are authored by interacting with the *real* app: every click, keystroke
 * and select becomes a serializable step, and playback replays those steps with
 * Playwright-style auto-waiting. Recorded tests persist in localStorage.
 *
 * Engine "iframe" runs everything in this tab, inside a same-origin iframe. It
 * needs no server and is instant, but the same-origin policy confines it to this
 * origin, and most external sites refuse to be framed at all.
 *
 * Engine "remote" drives a real Chromium on the backend (see
 * src/Backend/routes/testrunner.js) and is bound by neither limit, so any URL on
 * any origin can be recorded and replayed. It costs a server round-trip per
 * step and shows the page as a streamed screenshot rather than live DOM.
 *
 * Both engines produce and consume identical step objects: a test recorded in
 * one replays in the other, and the Playwright export describes either.
 */

const mono = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
// ============= recorded tests: real DOM record & playback ==============
// A recorded test is a serializable list of DOM interactions captured from the
// live app running in a same-origin iframe. Playback replays them into that
// iframe (record → save → play back), so it drives the real pages.
//
// The store itself — the two localStorage keys and their read/write helpers —
// moved to ./testrunner/store.js when QaseImport began filing generated cases
// into the same hierarchy. See that file for the storage contract.

// Playback results for each test, keyed by test id: a list, newest first.
// Kept in localStorage so reports survive closing the player or reloading the
// page — the equivalent of Playwright writing its HTML report to disk.
//
// A history rather than just the last run, because the two questions a single
// report cannot answer are the ones that matter most: is this test *flaky*
// (does it pass and fail on the same code), and is the app getting slower. One
// report makes a failure look definitive when it may be the third flake this
// morning.

// Deep enough to see a pattern, shallow enough that twenty tests' worth still
// fits alongside the recordings themselves in a ~5MB origin quota.
const RUN_HISTORY = 20;

// How many runs per test keep their screenshot. Shallower than the report
// history — the numbers are what you read a run of six weeks ago for, and those
// are kept in full — but not much shallower, because a run only shoots the step
// that failed, so this costs one picture per failed run rather than one per step.
const SHOT_RUNS = 5;

// Which runs are still entitled to their evidence. Everything else in the shot
// store is orphaned — an evicted run, or a test that has since been deleted.
const shotRunIds = (map) =>
  Object.values(map || {}).flatMap((list) =>
    (list || []).slice(0, SHOT_RUNS).map((r) => r && r.id).filter(Boolean),
  );

const loadRuns = () => {
  try {
    const raw = JSON.parse(localStorage.getItem(RUNS_KEY)) || {};
    // Anything written before this was a history is a single report object.
    // Promote it to a one-entry list rather than discarding it — that report
    // is the only evidence the test ever ran.
    return Object.fromEntries(
      Object.entries(raw).map(([id, v]) => [id, Array.isArray(v) ? v : [v]]),
    );
  } catch {
    return {};
  }
};

// The run being shown by default: the most recent one.
const lastRun = (history) => (history && history.length ? history[0] : null);

/**
 * The colour a test's icon wears in the rail: its last run's verdict.
 *
 * Three states, not two. Never-run is grey rather than red because red already
 * means "this failed", and a rail where an untouched recording is
 * indistinguishable from a broken one sends you to look at the wrong thing.
 *
 * Resolved through the theme tokens rather than a hex, so the light theme gets
 * its own darker green and red — the dark theme's tints do not clear 4.5:1 on a
 * white panel.
 *
 * @param {object|null} latest the most recent run, or null if there is none.
 * @returns {string} a CSS colour.
 */
const verdictColor = (latest) => {
  if (!latest) return "var(--tr-muted)";
  return latest.status === "failed" ? "var(--tr-rec)" : "var(--tr-pass)";
};

/**
 * What kind of recording this is, as the rail labels it.
 *
 * Worth showing rather than leaving to be inferred from the name: it is the one
 * property of a test that changes what the buttons beside it do. Play opens a
 * device session for one and a browser for the other, and Download Spec writes
 * a Mobilewright file for one and a Playwright file for the other — so a rail
 * that does not say which is which leaves both of those as a surprise.
 *
 * Derived through isMobileTest rather than read straight off `test.engine`,
 * because a recording made before that field existed carries no engine and is
 * identified from its steps. Same call the export and the replay path make, so
 * the label cannot disagree with what pressing play will actually do.
 *
 * @param {object} test a recorded test.
 * @returns {{label: string, Glyph: Function, title: string}}
 */
const testType = (test) =>
  isMobileTest(test)
    ? {
        label: "Mobile",
        Glyph: MobileIcon,
        title:
          "Native app recording — replays through Mobilewright on a device or " +
          "emulator, and exports as a Mobilewright spec.",
      }
    : {
        label: "Web",
        Glyph: MonitorIcon,
        title:
          "Web recording — replays in this page or in a real browser, and " +
          "exports as a Playwright spec.",
      };

// How the recent past looks, for the rail and the history strip. "Flaky" is
// not a third outcome a run can have — it is what a *set* of runs looks like
// when the same test both passed and failed across them.
const runStats = (history) => {
  const runs = history || [];
  const failed = runs.filter((r) => r.status === "failed").length;
  return {
    total: runs.length,
    failed,
    passed: runs.length - failed,
    flaky: runs.length > 1 && failed > 0 && failed < runs.length,
  };
};
const persistRuns = (map) => {
  // When the full history does not fit, keep a shallower one rather than
  // none: the newest reports are the ones the rail and Results read first.
  for (const depth of [RUN_HISTORY, 10, 5, 1]) {
    const trimmed = Object.fromEntries(Object.entries(map).map(([id, list]) => [id, (list || []).slice(0, depth)]));
    try {
      localStorage.removeItem(RUNS_KEY);
      localStorage.setItem(RUNS_KEY, JSON.stringify(trimmed));
      if (depth < RUN_HISTORY) console.warn(`[TestRunner] storage full — run history kept to ${depth} per test.`);
      return;
    } catch (err) {
      // A report is derived data — losing it must never cost you the test itself.
      if (depth === 1) console.warn("[TestRunner] run report not persisted:", err);
    }
  }
};

// ---- schedules -----------------------------------------------------------
// Per-test run schedules, keyed by test id. This is a page-resident scheduler,
// not cron: it can only fire while this tab is open, because playback needs the
// iframe. Missed windows are not backfilled — a schedule whose time passed
// while the tab was shut simply runs once on the next tick and re-arms.
//
// The key name and the stored shape live in ./testrunner/store: dbSync mirrors
// this collection to the database too, and both readers must spell it the same.

const loadSchedules = () => {
  try {
    const parsed = JSON.parse(localStorage.getItem(SCHEDULES_KEY));
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
};
const persistSchedules = (map) => {
  try {
    localStorage.setItem(SCHEDULES_KEY, JSON.stringify(map));
  } catch (err) {
    console.warn("[TestRunner] schedules not persisted:", err);
  }
};

// Headed vs headless playback. There is no second browser process to hide —
// "headless" moves the app frame offscreen at full size and shows only a small
// progress panel. Offscreen rather than display:none on purpose: a hidden
// iframe has no layout, so every element inside would report a zero-sized box
// and fail the actionability check.
// Which real browser to record and replay in. A preference rather than a
// property of a test: the steps are engine-agnostic by design, and the whole
// reason to have three engines is to run the same test in each. Storing it on
// the test would turn "run this in WebKit" into an edit of the test.
const BROWSER_KEY = "testrunner.browser";
const BROWSER_IDS = ["chromium", "firefox", "webkit"];
const loadBrowser = () => {
  try {
    const saved = localStorage.getItem(BROWSER_KEY);
    if (BROWSER_IDS.includes(saved)) return saved;
  } catch {
    /* fall through to the default */
  }
  return "chromium";
};
const persistBrowser = (id) => {
  try {
    localStorage.setItem(BROWSER_KEY, id);
  } catch {
    /* preference only */
  }
};

// Which device to emulate, alongside the engine. Same reasoning as the browser
// above: a preference, not a property of the test. The same recorded steps are
// what you want to run as a desktop and as a phone, and storing the device on
// the test would turn "check this on mobile" into an edit of the test.
//
// Ids match DEVICES in src/Backend/routes/testrunner.js; the backend falls back
// to desktop for anything it does not recognise, so a stale saved preference
// degrades rather than breaking the run.
const DEVICE_KEY = "testrunner.device";
const DEVICE_IDS = ["desktop", "iphone", "pixel", "ipad"];
const loadDevice = () => {
  try {
    const saved = localStorage.getItem(DEVICE_KEY);
    if (DEVICE_IDS.includes(saved)) return saved;
  } catch {
    /* fall through to the default */
  }
  return "desktop";
};
const persistDevice = (id) => {
  try {
    localStorage.setItem(DEVICE_KEY, id);
  } catch {
    /* preference only */
  }
};

// Whether a failing lookup may repair itself. A preference rather than a
// property of a test, like the browser and the device: the same recording is
// what you want healed on your own machine and left strictly alone in CI,
// where a locator quietly rewriting itself is a change nobody reviewed.
//
// Defaulted on, because the alternative default is a test that fails on a
// markup change it could have survived — and every heal is reported on the
// step and counted in the run, so it is never a silent one.
const SELFHEAL_KEY = "testrunner.selfHeal";
const loadSelfHeal = () => {
  try {
    return localStorage.getItem(SELFHEAL_KEY) !== "0";
  } catch {
    return true;
  }
};
const persistSelfHeal = (on) => {
  try {
    localStorage.setItem(SELFHEAL_KEY, on ? "1" : "0");
  } catch {
    /* preference only */
  }
};

// Whether a generated pipeline runs its tests at once or one at a time.
//
// A preference rather than a property of a suite, like the browser and the
// device above: the same recordings are what you want fanned across every core
// on a build machine and walked one at a time while you are working out which
// of them is order-dependent.
//
// It reaches CI and nowhere else — see the note on the control in User Settings.
// The in-app player is strictly one test at a time whatever this says, because
// playback needs the recorder's frame and there is exactly one of those.
//
// Defaulted on, matching the local `npm run test:e2e` script, so a pipeline
// generated by somebody who never opened this setting is the fast one.
const PARALLEL_KEY = "testrunner.parallel";
const loadParallel = () => {
  try {
    return localStorage.getItem(PARALLEL_KEY) !== "0";
  } catch {
    return true;
  }
};
const persistParallel = (on) => {
  try {
    localStorage.setItem(PARALLEL_KEY, on ? "1" : "0");
  } catch {
    /* preference only */
  }
};

const HEADLESS_KEY = "testrunner.headless";
const loadHeadless = () => {
  try {
    return localStorage.getItem(HEADLESS_KEY) === "1";
  } catch {
    return false;
  }
};
const persistHeadless = (on) => {
  try {
    localStorage.setItem(HEADLESS_KEY, on ? "1" : "0");
  } catch {
    /* preference only — not worth surfacing */
  }
};

// ---- where the insert-step palette sits ----------------------------------
// The palette floats over the recorder, and where it floats is in the way of
// something for somebody: pinned bottom-right it covers the steps list on a
// short window, and moved out of that corner it covers the page under test.
// There is no placement that is right for every screen, so it is draggable and
// the choice is remembered.
//
// `null` means the built-in corner, and is deliberately NOT stored as
// coordinates: the default is expressed as right/bottom so it stays in the
// corner when the window is resized, and freezing it into an x/y on first
// render would quietly break that for anyone who never drags it.
const PALETTE_KEY = "testrunner.palettePos";

// How much of the palette must stay on screen. It is dragged by its header, so
// the header is the part that has to remain reachable — a panel dropped past
// the edge and then reopened on a smaller monitor would otherwise be impossible
// to get back.
const PALETTE_MIN_VISIBLE = 56;

const loadPalettePos = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(PALETTE_KEY));
    return saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)
      ? { x: saved.x, y: saved.y }
      : null;
  } catch {
    return null; // unreadable storage costs the position, never the palette
  }
};

const persistPalettePos = (pos) => {
  try {
    if (pos) localStorage.setItem(PALETTE_KEY, JSON.stringify(pos));
    else localStorage.removeItem(PALETTE_KEY);
  } catch {
    /* preference only */
  }
};

/**
 * A palette position with the panel kept on screen.
 *
 * Applied when dragging AND when a stored position is read back, because the
 * window it was chosen in may have been larger than the one it is restored in —
 * an external monitor unplugged between sessions is the ordinary way to end up
 * with a panel parked past the right edge.
 *
 * The bottom edge is allowed to hang off — the panel is tall, and refusing that
 * would make it unplaceable on a short window — but the header never is.
 *
 * @param {{x: number, y: number}} pos the requested top-left, in viewport px.
 * @param {number} w measured width of the palette.
 * @returns {{x: number, y: number}}
 */
const clampPalette = (pos, w) => ({
  x: Math.max(0, Math.min(pos.x, Math.max(0, window.innerWidth - w))),
  y: Math.max(0, Math.min(pos.y, Math.max(0, window.innerHeight - PALETTE_MIN_VISIBLE))),
});

const RAIL_KEY = "testrunner.railOpen";
// Open unless it was explicitly closed. "0" is only ever written by
// collapsing the rail, so a browser that has never seen this app -- or one
// whose storage is unreadable -- still opens showing the tree, which is the
// only place a test can be selected from.
const loadRailOpen = () => {
  try {
    return localStorage.getItem(RAIL_KEY) !== "0";
  } catch {
    return true;
  }
};
const persistRailOpen = (open) => {
  try {
    localStorage.setItem(RAIL_KEY, open ? "1" : "0");
  } catch {
    /* preference only — not worth surfacing */
  }
};

// The suite-wide schedule lives in the same map under a reserved key, so it
// persists and re-arms through exactly the same code as a per-test one.
const ALL_TESTS_ID = "__all__";

// Fold key for the pseudo-group holding tests that belong to no suite. Not a
// real project — it is never stored, only derived from the tests themselves.
const UNFILED_ID = "__unfiled__";

// Test cases are shown a page at a time within their suite. Folding already
// handles a rail with many suites; what it cannot help with is one suite that
// has accumulated a hundred recordings, which pushes every other suite off the
// bottom the moment it is opened. Suites and projects are not paged — those
// are the rows you navigate *by*, so hiding one behind a pager would mean
// hunting for the pager before you could find the suite.
const TESTS_PER_PAGE = 10;

const SCHEDULE_PRESETS = [
  { id: "off", label: "Off" },
  { id: "15m", label: "Every 15m", mode: "interval", minutes: 15 },
  { id: "1h", label: "Hourly", mode: "interval", minutes: 60 },
  { id: "daily", label: "Daily", mode: "daily", time: "09:00" },
];

const scheduleId = (s) => {
  if (!s || !s.enabled) return "off";
  if (s.mode === "daily") return "daily";
  return s.minutes === 15 ? "15m" : s.minutes === 60 ? "1h" : "15m";
};

// Next firing time in epoch ms, or null when the schedule is off.
const computeNextRun = (s, from = Date.now()) => {
  if (!s || !s.enabled) return null;
  if (s.mode === "daily") {
    const [h, m] = String(s.time || "09:00").split(":").map(Number);
    const next = new Date(from);
    next.setHours(h || 0, m || 0, 0, 0);
    if (next.getTime() <= from) next.setDate(next.getDate() + 1);
    return next.getTime();
  }
  return from + Math.max(1, s.minutes || 15) * 60_000;
};

const fmtCountdown = (ms) => {
  if (ms == null) return "—";
  if (ms <= 0) return "due now";
  const mins = Math.round(ms / 60_000);
  if (mins < 1) return "in under a minute";
  if (mins < 60) return `in ${mins} min`;
  const hrs = Math.floor(mins / 60);
  return `in ${hrs}h ${mins % 60}m`;
};

// When the list comes up empty, guessing why is worse than looking. This
// reports what is actually in this origin's storage, and scans every other key
// for anything shaped like recorded tests — which recovers a list stranded
// under an old or unexpected key instead of declaring it lost.
function storageReport() {
  const out = { origin: "", raw: null, bytes: 0, error: null, candidates: [] };
  try {
    out.origin = window.location.origin;
    out.raw = localStorage.getItem(RECORDED_KEY);
    out.bytes = out.raw ? out.raw.length : 0;
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key === RECORDED_KEY) continue;
      let parsed;
      try {
        parsed = JSON.parse(localStorage.getItem(key));
      } catch {
        continue; // not JSON — not ours
      }
      if (Array.isArray(parsed)) {
        const tests = parsed.filter((t) => t && Array.isArray(t.steps));
        if (tests.length) out.candidates.push({ key, tests });
      }
    }
  } catch (err) {
    out.error = err.message;
  }
  return out;
}

const START_URL = "/Customer_home";

// Turn whatever was typed in the address bar into something an iframe can load.
// Anything that names a host — with or without a scheme — becomes an absolute
// URL; everything else is a route on this origin. Without this, "google.com"
// would be read as the path "/google.com".
const HOSTISH =
  /^(?:localhost|\[[0-9a-f:]+\]|(?:[a-z0-9-]+\.)+[a-z]{2,}|\d{1,3}(?:\.\d{1,3}){3})(?::\d+)?(?:[/?#]|$)/i;
// Dotted input that is really a file, not a host: "report.html" is a page here,
// not the .html TLD.
const FILE_EXT = /\.(html?|php|aspx?|jsx?|tsx?|json|css|png|jpe?g|gif|svg|pdf|txt|xml)$/i;

// Is this address on a different origin than the app? Those are exactly the
// addresses the  engine can never drive, so this is what decides which
// engine has to run — a path is always same-origin and always fine .
function isExternalUrl(url) {
  const u = String(url || "");
  if (!/^https?:\/\//i.test(u)) return false;
  try {
    return new URL(u).origin !== window.location.origin;
  } catch {
    return false;
  }
}

function toLoadableUrl(input) {
  const raw = String(input || "").trim();
  if (!raw) return null;
  if (/^https?:\/\//i.test(raw)) return raw; // already absolute
  if (raw.startsWith("//")) return `https:${raw}`; // protocol-relative
  if (raw.startsWith("/")) return raw; // route on this origin
  const head = raw.split(/[/?#]/)[0];
  if (HOSTISH.test(raw) && !FILE_EXT.test(head)) return `https://${raw}`;
  return `/${raw}`; // bare route: "Customer_home"
}

// ---- ownership -----------------------------------------------------------
// Who is answerable for a test case. Stamped from the signed-in user when a
// recording is first saved and then left alone: editing someone else's test
// fixes their test, it does not take it over. A recording made before this
// existed has no owner until somebody saves it, at which point they become one —
// that is the only honest answer available, and better than "unknown" forever.
//
// Only the name and email are kept. The rest of the auth user (role, practice,
// whatever a future login adds) is nobody's business here, and `Export` writes
// these objects to a file that leaves the machine.
// The OTP login can only guarantee a phone number, so that is the last resort
// before giving up: a mobile-only session is signed in, and showing the number
// beats reporting it as anonymous.
const displayName = (user) =>
  [user?.firstName, user?.lastName].filter(Boolean).join(" ").trim() ||
  user?.name ||
  (user?.email ? user.email.split("@")[0] : "") ||
  user?.mobile ||
  "";

const ownerFrom = (user) => {
  const name = displayName(user);
  if (!name && !user?.email) return null; // not signed in — nothing to claim it
  return { name: name || user.email, email: user?.email || null };
};

// ---- the user directory --------------------------------------------------
// Where an owner's face comes from.
//
// A test's owner record holds a name and an email and nothing else — see the
// note above ownerFrom, which is emphatic about why: Export writes these
// objects to a file that leaves the machine, and a base64 profile photo copied
// onto every recording would be both a privacy leak and a quick way to blow the
// storage quota that already limits how many tests fit.
//
// So the picture is not stored with the test; it is looked up when the row is
// drawn, from the same `registeredUsers` list the registration screen
// maintains. Keyed by email because that is the identity sign-in establishes
// (isMine reasons the same way), and case-folded because the field is free text
// on the registration form.
//
// A test whose owner is not in this browser's directory simply falls back to
// initials, which is the same thing that happens for a colleague's recording
// imported from a JSON export.
const OWNERS_KEY = "registeredUsers";

const loadOwnerDirectory = () => {
  try {
    const list = JSON.parse(localStorage.getItem(OWNERS_KEY));
    if (!Array.isArray(list)) return new Map();
    return new Map(
      list
        .filter((u) => u && u.email)
        .map((u) => [String(u.email).trim().toLowerCase(), u]),
    );
  } catch {
    return new Map(); // unreadable storage costs a face, never a test
  }
};

// ownerOf / ownerLabel live in ./testrunner/spec — the Playwright export stamps
// the owner into every generated spec, so they are shared with the Node CLI.

// Is this mine? By email, which is the identity the login actually establishes —
// two people can share a display name, and one person's name can change between
// the day they recorded a test and the day they come looking for it.
const isMine = (owner, user) => {
  if (!owner || !user) return false;
  if (owner.email && user.email) return owner.email.toLowerCase() === user.email.toLowerCase();
  return !!owner.name && owner.name === displayName(user);
};

// ---- tags ----------------------------------------------------------------
// normTag / parseTags / tagLabel / tagsOf live in ./testrunner/spec: a tag is
// written into an exported spec's title so `--grep @smoke` selects it there,
// which makes the export the reason the normalising rules have to be shared.

const stepVerb = {
  click: "click",
  fill: "fill",
  select: "select",
  check: "check",
  navigate: "goto",
  assert: "expect",
  upload: "upload",
  hover: "hover",
  // Manually inserted steps:
  wait: "wait", // explicit: pause for a fixed duration, unconditionally
  implicitWait: "timeout", // implicit: change the auto-wait budget for later steps
  scroll: "scroll",
  reload: "reload",
  api: "request", // a REST call, asserted on its response rather than the DOM
};

// The public site, linked from the footer. The label is the brand domain; the
// link goes to the landing page that is actually deployed.
const SITE_LABEL = "testexpress.in";
const SITE_URL = "https://testexpressin.netlify.app/HomePage";

const attrEsc = (v) => String(v).replace(/"/g, '\\"');

const normText = (s) => (s || "").trim().replace(/\s+/g, " ");

// A single CSS selector is a single point of failure: an element with no id or
// aria-label falls back to a positional path, and the first wrapper <div> a
// refactor adds invalidates it. So a step records an *ordered list* of
// candidate locators — stable attributes first, structure last — each verified
// at record time to resolve to exactly this element. Playback tries them in
// turn, which is how a recording survives ordinary markup churn.
function locatorFor(el) {
  if (!el || el.nodeType !== 1) return { selector: null, selectors: [], tag: null, text: "" };
  const doc = el.ownerDocument;
  const win = doc.defaultView;
  const esc =
    win.CSS && win.CSS.escape
      ? win.CSS.escape
      : (s) => String(s).replace(/[^a-zA-Z0-9_-]/g, "\\$&");
  const tag = el.tagName.toLowerCase();

  const selectors = [];
  // Keep a candidate only if it actually resolves back to this element — an
  // ambiguous or malformed selector is worse than not having one.
  const add = (sel) => {
    if (!sel || selectors.includes(sel)) return;
    try {
      if (doc.querySelector(sel) === el) selectors.push(sel);
    } catch {
      /* invalid selector — skip */
    }
  };

  // The nearest ancestor carrying a test id acts as a scope, the way
  // `page.getByTestId(card).getByTestId(field)` does in Playwright. It is what
  // makes a repeated field id ("doctor-name", once per card) usable.
  const scope = el.parentElement && el.parentElement.closest("[data-testid]");
  const scopeSel = scope ? `[data-testid="${attrEsc(scope.getAttribute("data-testid"))}"]` : null;

  if (el.id) add(`#${esc(el.id)}`);
  const testid = el.getAttribute("data-testid");
  if (testid) {
    add(`[data-testid="${attrEsc(testid)}"]`); // kept only if unique on its own
    if (scopeSel) add(`${scopeSel} [data-testid="${attrEsc(testid)}"]`);
  }
  const aria = el.getAttribute("aria-label");
  if (aria) add(`${tag}[aria-label="${attrEsc(aria)}"]`);
  const nm = el.getAttribute("name");
  if (nm) add(`${tag}[name="${attrEsc(nm)}"]`);
  const ph = el.getAttribute("placeholder");
  if (ph) add(`${tag}[placeholder="${attrEsc(ph)}"]`);
  if (tag === "a" && el.getAttribute("href")) add(`a[href="${attrEsc(el.getAttribute("href"))}"]`);

  // Class names, when they pin the element down on their own. Hashed/generated
  // classes (CSS-modules style) are skipped — they change on every build.
  const classes = Array.from(el.classList || []).filter(
    (c) => c.length < 40 && !/[0-9a-f]{6,}/i.test(c),
  );
  if (classes.length) add(`${tag}.${classes.map(esc).join(".")}`);

  // One level of a structural path: tag plus position among same-tag siblings.
  const segment = (node) => {
    let sel = node.tagName.toLowerCase();
    const parent = node.parentElement;
    if (parent) {
      const sibs = Array.from(parent.children).filter((c) => c.tagName === node.tagName);
      if (sibs.length > 1) sel += `:nth-of-type(${sibs.indexOf(node) + 1})`;
    }
    return sel;
  };

  // Structure *relative to the test-id scope*. An untagged element inside a
  // tagged card survives layout changes anywhere outside that card, which a
  // body-anchored path does not.
  if (scopeSel) {
    const rel = [];
    for (let node = el; node && node !== scope; node = node.parentElement) rel.unshift(segment(node));
    if (rel.length) add(`${scopeSel} > ${rel.join(" > ")}`);
  }

  // Structural path, anchored at <body> and complete — no depth cap, so it is
  // unambiguous rather than merely plausible. Last resort.
  const path = [];
  for (let node = el; node && node.nodeType === 1 && node.tagName !== "BODY"; node = node.parentElement) {
    path.unshift(segment(node));
  }
  if (path.length) add(`body > ${path.join(" > ")}`);

  // Picked by the same shared code the real-browser recorder injects, so a
  // step's Playwright locator does not depend on which engine recorded it.
  let pw = null;
  try {
    pw = pickInPage(el);
  } catch {
    /* an odd page still records with its CSS selectors */
  }
  return { selector: selectors[0] || null, selectors, pw, tag, text: normText(el.textContent).slice(0, 80) };
}

/**
 * What an assertion should actually be about.
 *
 * A click lands on whatever is painted under the pointer, which on a modern
 * form is the wrapper around the field rather than the field. Asserting on that
 * wrapper records `exists: div` — a step that passes on any page at all and
 * checks nothing. Observed on Agoda's sign-in, where clicking the Email box
 * produced exactly that.
 *
 * So a text-less element wrapping exactly one control is treated as that
 * control's box, and the control is what gets asserted. Both halves of the
 * condition earn their place: "exactly one" stops a whole form collapsing onto
 * whichever field it happens to contain, and "text-less" leaves an element you
 * meant to assert the text of — a labelled row, an error banner — as itself,
 * because its own text is the more specific check.
 *
 * The remote engine applies the same rule in Backend/testrunner/recorder.js.
 * It is written twice because that file is injected into the page under test
 * and has to stand alone; the two must agree, since a test recorded in one
 * engine replays in the other.
 *
 * @param {Element} t the element the click landed on.
 * @returns {Element} the element to assert about.
 */
function assertTarget(t) {
  if (!t || !t.querySelectorAll) return t;
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return t;
  if (normText(t.textContent)) return t;
  const controls = t.querySelectorAll("input, textarea, select");
  return controls.length === 1 ? controls[0] : t;
}

// Short human label for the steps list.
function describeEl(el) {
  const aria = el.getAttribute("aria-label");
  const txt = (el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 40);
  return aria || el.getAttribute("placeholder") || txt || el.tagName.toLowerCase();
}

// ---- file uploads -------------------------------------------------------
// `<input type="file">` rejects any programmatic non-empty value — the browser
// only ever reports "C:\fakepath\name.png" and refuses to take it back. So a
// chosen file is recorded by *content* and replayed by handing the input a
// reconstructed File through a DataTransfer, which is the one supported route.
// Files up to this size are inlined as a data URL (base64 inflates by ~33%, and
// localStorage caps out around 5MB); larger ones keep metadata only.
const UPLOAD_INLINE_LIMIT = 256 * 1024;

function captureUpload(pushStep, el, file, url) {
  const base = {
    action: "upload",
    ...locatorFor(el),
    name: file.name,
    mime: file.type,
    size: file.size,
    label: file.name,
    url,
  };
  if (file.size > UPLOAD_INLINE_LIMIT) {
    pushStep({ ...base, truncated: true });
    return;
  }
  const reader = new FileReader();
  reader.onload = () => pushStep({ ...base, dataUrl: reader.result });
  reader.onerror = () => pushStep({ ...base, truncated: true });
  reader.readAsDataURL(file);
}

// Rebuild the recorded file inside the iframe's realm. Without inlined content
// (too big to store, or a legacy `fill` step) we synthesize a same-name,
// same-type placeholder so the upload still exercises the app's handler.
async function fileFromStep(win, st) {
  let bytes;
  if (st.dataUrl) {
    bytes = await (await fetch(st.dataUrl)).arrayBuffer();
  } else {
    bytes = new ArrayBuffer(Math.min(Math.max(st.size || 0, 1), 4096));
  }
  return new win.File([bytes], st.name || "upload.bin", {
    type: st.mime || "application/octet-stream",
  });
}

// Assign a File to a file input the way a user picking one would, then fire the
// events React listens for.
async function setInputFile(win, el, st) {
  const dt = new win.DataTransfer();
  dt.items.add(await fileFromStep(win, st));
  el.files = dt.files;
  el.dispatchEvent(new win.Event("input", { bubbles: true }));
  el.dispatchEvent(new win.Event("change", { bubbles: true }));
}

// ---- hovering ------------------------------------------------------------
// Move the pointer onto an element, as far as a page can be told to believe it.
// Fired at the element's centre and in the browser's own order, because apps
// read the coordinates (tooltips and popovers position themselves from them)
// and React's onMouseEnter is delivered through delegated mouseover/mouseout,
// not a real enter event.
//
// One honest limit: a synthetic event cannot make the CSS `:hover` pseudo-class
// match — only a real pointer does that. So a menu that opens purely in CSS
// will not open here, while one opened by an onMouseEnter handler (the common
// React case) will. The remote engine moves the actual mouse and has neither
// limitation, which is the engine to replay a CSS-only hover in.
function hoverEl(win, el) {
  const r = el.getBoundingClientRect();
  const at = {
    bubbles: true,
    cancelable: true,
    view: win,
    clientX: Math.round(r.left + r.width / 2),
    clientY: Math.round(r.top + r.height / 2),
  };
  const fire = (Ctor, type, opts) => {
    if (!Ctor) return;
    try {
      el.dispatchEvent(new Ctor(type, { ...at, ...opts }));
    } catch {
      /* this event type is unsupported here — the rest still land */
    }
  };
  // Pointer events first, then the mouse events that mirror them: that is the
  // order a real pointer produces, and a listener bound to only one of the two
  // families must still hear it. `enter` does not bubble, by spec.
  fire(win.PointerEvent, "pointerover", {});
  fire(win.PointerEvent, "pointerenter", { bubbles: false });
  fire(win.MouseEvent, "mouseover", {});
  fire(win.MouseEvent, "mouseenter", { bubbles: false });
  fire(win.PointerEvent, "pointermove", {});
  fire(win.MouseEvent, "mousemove", {});
}

// Set a form value the way React notices (native setter + input/change events),
// using the iframe's own element prototypes and Event constructor.
function setNativeValue(win, el, value, kind) {
  const proto =
    kind === "select"
      ? win.HTMLSelectElement.prototype
      : el.tagName === "TEXTAREA"
        ? win.HTMLTextAreaElement.prototype
        : win.HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value").set;
  setter.call(el, value);
  el.dispatchEvent(new win.Event("input", { bubbles: true }));
  el.dispatchEvent(new win.Event("change", { bubbles: true }));
}

const waitFor = async (getter, timeout = 5000, interval = 120) => {
  const end = Date.now() + timeout;
  for (;;) {
    const v = getter();
    if (v) return v;
    if (Date.now() > end) return null;
    await sleep(interval);
  }
};

// ---- auto-waiting -------------------------------------------------------
// Like Playwright, playback never does a single fire-and-hope check. Actions
// wait for the target to become *actionable* and assertions *poll* until the
// page reaches the expected state (or a timeout elapses), so a slow render,
// network round-trip or animation no longer makes a good test flake.
const AUTO_WAIT = { timeout: 5000, interval: 120 };
// Assertions get longer: they are the steps that wait for a save to come back
// and the UI to catch up, which can outlast a plain element lookup.
const ASSERT_WAIT = { timeout: 10000, interval: 150 };

// An unconditional pause after a save-style click, on top of the settle waits.
// Unlike waitForSettled this cannot finish early — it is a flat 30s by request,
// to give a save all the time it needs before the next step looks at the page.
const SAVE_HOLD_MS = 30_000;
// Uploads get their own hold: the app reads the file asynchronously
// (FileReader), renders a preview and may post it, none of which the settle
// waits can see finish reliably.
const UPLOAD_HOLD_MS = 10_000;
const SAVE_HOLD_PATTERN = /\bsaves?\b/i;
const holdMsFor = (st) => {
  if (st.action === "upload") return UPLOAD_HOLD_MS;
  return (st.action === "click" || st.action === "check") &&
    SAVE_HOLD_PATTERN.test(`${st.label || ""} ${st.text || ""}`)
    ? SAVE_HOLD_MS
    : 0;
};

// Why an element cannot be acted on, or null when it can be. The reason is worth
// keeping rather than collapsing to a boolean: "hidden or disabled" names five
// different causes with five different fixes, and which one it actually was is
// the entire useful content of the failure. A disabled submit button in
// particular is a statement about the steps *before* it, not about this step.
function whyNotActionable(el) {
  if (!el) return "no element";
  if (!el.isConnected) return "it is detached from the page";
  const win = el.ownerDocument.defaultView;
  const style = win.getComputedStyle(el);
  if (style.display === "none") return "it is display:none";
  if (style.visibility === "hidden") return "it is visibility:hidden";
  if (Number(style.opacity) === 0) return "it is fully transparent (opacity:0)";
  const rect = el.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) return "it has no size (0×0)";
  // Worth spelling out the consequence: the usual cause is a form precondition
  // an earlier step failed to satisfy, and the fix is never on this step.
  if (el.disabled)
    return "it is disabled — an earlier step probably did not fill everything the form requires";
  if (el.getAttribute("aria-disabled") === "true") return "it is aria-disabled";
  return null;
}

// An element is "actionable" when it's attached to the DOM, visible, and not
// disabled — the same preconditions Playwright waits for before it interacts.
const isActionable = (el) => !whyNotActionable(el);

// Resolve a step's target by trying each recorded locator in order, then — if
// every selector has gone stale — by looking for the element's original text.
// Text is often the most durable thing about a button or heading, so this is
// what rescues a recording after the markup around it has been reshuffled.
// Returns the element AND how it was found, because those are two different
// facts: an element reached through a recorded selector is a healthy step,
// while the same element reached through the text fallback is a step whose
// locators have died and that will die with them on the next markup change.
// Only the second is worth reporting and repairing.
function resolveWith(doc, st) {
  const list = st.selectors && st.selectors.length ? st.selectors : [st.selector];
  for (const sel of list) {
    if (!sel) continue;
    try {
      const el = doc.querySelector(sel);
      if (el) return { el, via: sel };
    } catch {
      /* selector no longer parses — try the next */
    }
  }
  const text = fallbackText(st);
  const found = text ? findByText(doc, text, st.tag) : null;
  // No selector to name: reaching the text fallback IS the finding, and the
  // absence of a `via` selector is what tells the caller so.
  return found ? { el: found, via: null } : null;
}

// The element alone. Every caller that only needs to act on it goes through
// here, so the extra fact stays out of the hot path.
function resolveEl(doc, st) {
  const hit = resolveWith(doc, st);
  return hit ? hit.el : null;
}

// ---- self-healing --------------------------------------------------------

// What a heal writes back into the test: not the loosened guess that found the
// element, but a freshly derived locator bundle for the element it found —
// verified against the live DOM by locatorFor, exactly as it would have been
// had this step been recorded today.
const repairFrom = (el, st, heal) => {
  const fresh = locatorFor(el);
  if (!fresh.selectors.length) return null;
  return {
    via: heal.via || heal.id,
    why: describeHeal(heal),
    from: st.selector || null,
    to: fresh.selectors[0],
    selector: fresh.selectors[0],
    selectors: fresh.selectors,
    pw: fresh.pw,
    tag: fresh.tag,
    text: fresh.text,
  };
};

// Comparison key for text matching: whitespace-collapsed and case-folded, so a
// value the app re-cases on render ("Sujith S" vs the recorded "sujith s")
// still matches. Only the assertion itself compares text strictly.
const canon = (s) => normText(s).toLowerCase();

// Of several elements containing the text, the useful one is the innermost —
// every ancestor up to <body> also "contains" it. Fewest descendants wins.
const mostSpecific = (nodes) =>
  nodes.reduce((best, n) =>
    n.querySelectorAll("*").length < best.querySelectorAll("*").length ? n : best,
  );

// Look for the element by its text: same tag first (most likely), then any tag,
// exact match before partial. Widening beyond the recorded tag matters when the
// app renders the same value in a different element than it did at record time.
function findByText(doc, text, tag) {
  const target = canon(text);
  if (!target) return null;
  const scopes = tag && tag !== "*" ? [tag, "*"] : ["*"];
  for (const scope of scopes) {
    let nodes;
    try {
      nodes = Array.from(doc.querySelectorAll(scope));
    } catch {
      continue;
    }
    const exact = nodes.filter((n) => canon(n.textContent) === target);
    if (exact.length) return mostSpecific(exact);
    const partial = nodes.filter((n) => canon(n.textContent).includes(target));
    if (partial.length) return mostSpecific(partial);
  }
  return null;
}

// "Not found" has two very different causes: the element moved, or the data the
// step expects was never rendered. Saying which turns a dead end into a lead.
function whyNotFound(doc, st) {
  const text = fallbackText(st);
  let where = "the page";
  try {
    where = doc.defaultView.location.pathname + doc.defaultView.location.search;
  } catch {
    /* cross-origin or torn down */
  }
  if (!text) return `on ${where}`;
  const body = doc.body ? canon(doc.body.textContent) : "";
  return body.includes(canon(text))
    ? `on ${where} — the text IS on the page, so the element moved; re-record this step`
    : `on ${where} — "${text}" appears nowhere on the page, so the expected data was never rendered`;
}

// Tests recorded before locators carried `text` still hold the element's text in
// the fields the UI uses for labelling, so old recordings get the fallback too.
function fallbackText(st) {
  if (st.text) return st.text;
  if (st.action === "assert" && st.assertType === "text") return st.expected;
  if ((st.action === "click" || st.action === "check") && st.label) return st.label;
  return null;
}

// What was tried, for an error message that points at the actual problem.
const locatorSummary = (st) => {
  const list = (st.selectors && st.selectors.length ? st.selectors : [st.selector]).filter(Boolean);
  const tried = list.join("  |  ") || "(no selector recorded)";
  const text = fallbackText(st);
  return text ? `${tried}  |  text "${text}"` : tried;
};

// Wait until the step's target exists AND is actionable.
const waitForActionable = (doc, st, opts = AUTO_WAIT) =>
  waitFor(
    () => {
      const el = resolveEl(doc, st);
      return el && isActionable(el) ? el : null;
    },
    opts.timeout,
    opts.interval,
  );

// ---- settling ------------------------------------------------------------
// A click that saves a record kicks off a request, a re-render and often a
// route change. Racing the next step against that is the main source of flake,
// so after every action we wait for the page to go quiet — the equivalent of
// Playwright's load + networkidle waits.
const SETTLE = { timeout: 8000, quietMs: 350, animationCap: 2000 };
// How long to let client-side routing reach the next step's URL before giving
// up and hard-navigating.
const SPA_NAV_WAIT = 3000;
// How many times to re-resolve and retry an action whose target keeps being
// replaced by a re-render before calling it a genuine failure.
const ACTION_RETRIES = 3;

// Count in-flight fetch/XHR so "no pending requests" is a real signal rather
// than a guess. Re-applied on every page load; idempotent per window.
function instrumentPage(win) {
  if (win.__trInstrumented) return;
  win.__trInstrumented = true;
  win.__trPending = 0;

  const origFetch = win.fetch;
  if (origFetch) {
    win.fetch = function (...args) {
      win.__trPending++;
      return origFetch.apply(this, args).finally(() => {
        win.__trPending--;
      });
    };
  }

  const OrigXHR = win.XMLHttpRequest;
  if (OrigXHR) {
    function TrackedXHR() {
      const xhr = new OrigXHR();
      let counted = false;
      xhr.addEventListener("loadstart", () => {
        counted = true;
        win.__trPending++;
      });
      xhr.addEventListener("loadend", () => {
        if (counted) {
          counted = false;
          win.__trPending--;
        }
      });
      return xhr;
    }
    TrackedXHR.prototype = OrigXHR.prototype;
    win.XMLHttpRequest = TrackedXHR;
  }
}

// Resolve once the DOM has stopped changing for `quietMs`, so we act on a
// settled render rather than a half-committed one.
const waitForDomQuiet = (doc, win, quietMs = SETTLE.quietMs, timeout = SETTLE.timeout) =>
  new Promise((resolve) => {
    let quiet;
    let obs;
    const finish = () => {
      clearTimeout(quiet);
      clearTimeout(hard);
      if (obs) obs.disconnect();
      resolve();
    };
    const bump = () => {
      clearTimeout(quiet);
      quiet = setTimeout(finish, quietMs);
    };
    const hard = setTimeout(finish, timeout);
    try {
      obs = new win.MutationObserver(bump);
      obs.observe(doc.documentElement, {
        childList: true,
        subtree: true,
        attributes: true,
        characterData: true,
      });
    } catch {
      /* no observer available — the hard timeout still resolves us */
    }
    bump();
  });

// Wait n animation frames, so we resume after the browser has actually laid
// out and painted. Raced against a timer because rAF is throttled to a crawl in
// a backgrounded tab and would otherwise stall the run.
const nextFrames = (win, n = 2) =>
  Promise.race([
    new Promise((resolve) => {
      let left = n;
      const tick = () => (--left <= 0 ? resolve() : win.requestAnimationFrame(tick));
      try {
        win.requestAnimationFrame(tick);
      } catch {
        resolve();
      }
    }),
    sleep(500),
  ]);

// Let CSS transitions and animations finish before treating the page as ready —
// an element sliding into place is a moving target. Infinite animations
// (spinners) never resolve, hence the cap.
const waitForAnimations = async (doc) => {
  if (typeof doc.getAnimations !== "function") return;
  let running;
  try {
    running = doc.getAnimations().filter((a) => a.playState === "running");
  } catch {
    return;
  }
  if (!running.length) return;
  await Promise.race([
    Promise.all(running.map((a) => a.finished.catch(() => {}))),
    sleep(SETTLE.animationCap),
  ]);
};

// Document parsed, no requests outstanding, DOM no longer mutating, animations
// done, and a frame painted. This is the full "the page has stopped moving"
// signal — anything less and we are acting on a page mid-flight.
const waitForSettled = async (doc, win) => {
  await waitFor(() => doc.readyState === "complete", SETTLE.timeout, 50);
  await waitFor(() => (win.__trPending || 0) === 0, SETTLE.timeout, 60);
  await waitForDomQuiet(doc, win);
  await waitForAnimations(doc);
  await nextFrames(win, 2);
};

// Playwright refuses to click an element whose box is still moving. Same idea:
// poll the bounding box across frames until two consecutive reads agree, so a
// click can't land where the element used to be.
const waitForStable = async (win, getEl, timeout = 3000) => {
  const end = Date.now() + timeout;
  let prev = null;
  while (Date.now() < end) {
    const el = getEl();
    if (!el || !el.isConnected) return el || null;
    const r = el.getBoundingClientRect();
    const box = `${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.width)},${Math.round(r.height)}`;
    if (prev === box) return el;
    prev = box;
    await nextFrames(win, 2);
  }
  return getEl();
};

// Poll an assertion until it holds or the timeout elapses. `check()` should
// throw while the condition is unmet and return once it's satisfied; the last
// failure is re-thrown on timeout so the reported error is the real reason.
const waitForAssertion = async (check, opts = AUTO_WAIT) => {
  const end = Date.now() + opts.timeout;
  let lastErr;
  for (;;) {
    try {
      check();
      return;
    } catch (e) {
      lastErr = e;
    }
    if (Date.now() > end) throw lastErr || new Error("assertion timed out");
    await sleep(opts.interval);
  }
};

const REC = {
  backdrop: {
    position: "fixed",
    inset: 0,
    background: "rgba(2,6,23,0.72)",
    backdropFilter: "blur(3px)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 100,
    padding: 16,
  },
  // Two situations fill the viewport instead of sitting in the 1180px box.
  //
  // Playback, because the recorded flow was captured at your full window size,
  // so replaying it in a 1180px box changes the layout the app renders —
  // responsive breakpoints, wrapped rows, elements pushed offscreen — and the
  // test then fails for reasons that have nothing to do with the app.
  //
  // A server-driven engine, because its live view is a photograph of a
  // 1280x720 browser (or a whole phone screen) and the pane can only ever
  // shrink it to fit. Inside the boxed modal the frame column is ~850px, so an
  // external site is shown at roughly two-thirds scale — small text, fiddly
  // click targets. Maximised, the column clears 1280px on an ordinary display
  // and the frame renders 1:1. It is never scaled up — an upscaled JPEG reads
  // worse than a small sharp one — so on a narrow screen this only recovers
  // whatever room there is.
  modalMax: {
    width: "100vw",
    maxWidth: "100vw",
    height: "100vh",
    borderRadius: 0,
    border: "none",
  },
  modal: {
    width: 1180,
    maxWidth: "97vw",
    height: "90vh",
    background: "var(--tr-bg)",
    border: "1px solid var(--tr-border)",
    borderRadius: 16,
    boxShadow: "0 30px 80px rgba(0,0,0,0.6)",
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
  },
  head: {
    display: "flex",
    alignItems: "center",
    gap: 12,
    padding: "12px 16px",
    borderBottom: "1px solid var(--tr-border)",
    background: "var(--tr-panel)",
  },
  recDot: {
    width: 12,
    height: 12,
    borderRadius: 999,
    background: "#ef4444",
    boxShadow: "0 0 0 4px rgba(239,68,68,0.2)",
    flexShrink: 0,
  },
  nameInput: {
    flex: 1,
    background: "var(--tr-bg)",
    border: "1px solid #334155",
    borderRadius: 9,
    padding: "9px 12px",
    color: "var(--tr-text)",
    fontSize: 14,
    fontFamily: "inherit",
    outline: "none",
  },
  // ---- tag editor ---------------------------------------------------------
  tagBar: {
    display: "flex",
    alignItems: "center",
    gap: 6,
    flexWrap: "wrap",
    padding: "8px 16px",
    borderBottom: "1px solid var(--tr-border)",
    background: "var(--tr-panel-2)",
  },
  tagBarLabel: {
    fontSize: 10,
    fontWeight: 800,
    letterSpacing: "0.1em",
    color: "var(--tr-muted)",
    flexShrink: 0,
  },
  // The chips and the input itself belong to TagEditor, which both this bar and
  // the details panel render — one editor, so a tag is added the same way
  // wherever you are. What stays here is only the bar around it.
  tagHint: { fontSize: 10.5, color: "var(--tr-muted)", flexShrink: 1, minWidth: 0 },
  body: { display: "flex", minHeight: 0, flex: 1 },
  frameWrap: { flex: 1, display: "flex", flexDirection: "column", minWidth: 0, background: "var(--tr-panel)" },
  // Offscreen but fully laid out — see the note at HEADLESS_KEY.
  frameWrapHidden: {
    position: "fixed",
    left: -20000,
    top: 0,
    width: 1280,
    height: 800,
    display: "flex",
    flexDirection: "column",
    pointerEvents: "none",
  },
  headlessBackdrop: {
    position: "fixed",
    right: 16,
    bottom: 16,
    zIndex: 100,
    // No full-screen overlay: a headless run must leave the page usable.
  },
  headlessPanel: {
    width: 400,
    maxWidth: "94vw",
    maxHeight: "70vh",
    background: "var(--tr-bg)",
    border: "1px solid #1e293b",
    borderRadius: 14,
    boxShadow: "0 20px 60px rgba(0,0,0,0.55)",
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
  },
  hintBar: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    padding: "7px 12px",
    fontSize: 12,
    color: "var(--tr-soft)",
    borderBottom: "1px solid #1e293b",
    background: "var(--tr-panel-2)",
  },
  urlPill: {
    fontFamily: mono,
    fontSize: 11,
    color: "var(--tr-info)",
    background: "var(--tr-bg)",
    border: "1px solid #1e293b",
    borderRadius: 6,
    padding: "2px 8px",
  },
  addrBar: {
    display: "flex",
    alignItems: "center",
    gap: 6,
    flex: "1 1 auto",
    maxWidth: 420,
    marginLeft: "auto",
    background: "var(--tr-bg)",
    border: "1px solid #1e293b",
    borderRadius: 8,
    padding: "3px 4px 3px 8px",
  },
  addrInput: {
    flex: 1,
    minWidth: 0,
    background: "transparent",
    border: "none",
    outline: "none",
    color: "var(--tr-info)",
    fontFamily: mono,
    fontSize: 11,
  },
  addrGo: {
    background: "var(--tr-border)",
    color: "var(--tr-text-2)",
    border: "1px solid #334155",
    borderRadius: 6,
    padding: "3px 10px",
    fontSize: 11,
    fontWeight: 700,
    cursor: "pointer",
    fontFamily: "inherit",
    flexShrink: 0,
  },
  iframe: { flex: 1, width: "100%", border: 0, background: "#fff" },
  // Shown in place of the frame before a page has been chosen.
  blankStart: {
    flex: 1,
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    textAlign: "center",
    padding: 24,
    color: "var(--tr-text-2)",
    background: "var(--tr-bg-2)",
  },
  side: {
    width: 330,
    flexShrink: 0,
    borderLeft: "1px solid #1e293b",
    background: "var(--tr-sunken)",
    display: "flex",
    flexDirection: "column",
    minHeight: 0,
  },
  sideHead: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "10px 12px",
    borderBottom: "1px solid #1e293b",
    fontSize: 11,
    fontWeight: 800,
    letterSpacing: "0.1em",
    color: "var(--tr-muted)",
  },
  stepsList: { flex: 1, overflowY: "auto", padding: 8, minHeight: 0 },
  // ---- the steps / code toggle and the code view --------------------------
  viewTabs: { display: "inline-flex", gap: 2, background: "var(--tr-bg)", borderRadius: 7, padding: 2 },
  viewTab: {
    background: "transparent",
    border: "none",
    borderRadius: 5,
    padding: "3px 7px",
    color: "var(--tr-muted)",
    fontFamily: "inherit",
    fontSize: 10,
    fontWeight: 800,
    letterSpacing: "0.08em",
    cursor: "pointer",
    whiteSpace: "nowrap",
  },
  viewTabOn: { background: "var(--tr-sunken)", color: "var(--tr-text)" },
  codePane: { flex: 1, display: "flex", flexDirection: "column", minHeight: 0 },
  codeBar: {
    display: "flex",
    alignItems: "center",
    gap: 6,
    padding: "6px 10px",
    borderBottom: "1px solid #1e293b",
    fontSize: 10,
    fontWeight: 700,
    letterSpacing: "0.06em",
    color: "var(--tr-muted)",
  },
  codeFiles: {
    display: "flex",
    flexDirection: "column",
    padding: "4px 6px",
    borderBottom: "1px solid #1e293b",
    maxHeight: 130,
    overflowY: "auto",
    flexShrink: 0,
  },
  codeFile: {
    background: "transparent",
    border: "none",
    borderRadius: 5,
    padding: "3px 6px",
    textAlign: "left",
    fontFamily: mono,
    fontSize: 10.5,
    color: "var(--tr-muted)",
    cursor: "pointer",
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
  },
  codeFileOn: { background: "var(--tr-sunken)", color: "var(--tr-text)" },
  codeBody: {
    flex: 1,
    margin: 0,
    padding: "10px 12px",
    overflow: "auto",
    minHeight: 0,
    fontFamily: mono,
    fontSize: 10.5,
    lineHeight: 1.55,
    color: "var(--tr-soft)",
    // Wrapping rather than a horizontal scrollbar: a 330px panel would put most
    // generated lines off the right edge, and reading code by scrolling
    // sideways one line at a time is not reading it.
    whiteSpace: "pre-wrap",
    wordBreak: "break-word",
    tabSize: 2,
  },
  recStep: { display: "flex", alignItems: "center", gap: 8, padding: "6px 6px", borderRadius: 6 },
  recNum: { fontFamily: mono, fontSize: 11, color: "var(--tr-border-strong)", flexShrink: 0, width: 18 },
  recTag: { fontFamily: mono, fontSize: 11, fontWeight: 700, width: 44, flexShrink: 0 },
  emptyHint: { color: "var(--tr-border-strong)", fontSize: 12, fontStyle: "italic", padding: 14, textAlign: "center" },
  pace: {
    display: "flex",
    background: "var(--tr-bg)",
    border: "1px solid var(--tr-border-strong)",
    borderRadius: 8,
    padding: 2,
    flexShrink: 0,
  },
  paceBtn: {
    background: "transparent",
    border: "none",
    color: "var(--tr-dim)",
    fontSize: 11.5,
    fontWeight: 600,
    padding: "5px 9px",
    borderRadius: 6,
    cursor: "pointer",
    fontFamily: "inherit",
  },
  paceBtnActive: { background: "var(--tr-border)", color: "var(--tr-text)" },
  palette: {
    position: "fixed",
    right: 18,
    bottom: 18,
    zIndex: 120, // above the modal, which is 100
    width: 268,
    background: "var(--tr-bg)",
    border: "1px solid #334155",
    borderRadius: 12,
    boxShadow: "0 18px 44px rgba(0,0,0,0.55)",
    padding: 10,
    display: "flex",
    flexDirection: "column",
    gap: 7,
  },
  paletteBrand: {
    display: "flex",
    alignItems: "center",
    gap: 7,
    paddingBottom: 8,
    borderBottom: "1px solid #1e293b",
  },
  paletteBrandText: {
    fontSize: 11,
    fontWeight: 800,
    letterSpacing: "0.14em",
    color: "var(--tr-text)",
  },
  // Pushed to the far end of the header, and dim: it marks the handle without
  // competing with the name it sits beside.
  paletteGrip: {
    marginLeft: "auto",
    color: "var(--tr-muted)",
    display: "inline-flex",
    alignItems: "center",
    flexShrink: 0,
  },
  paletteHead: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    fontSize: 10,
    fontWeight: 800,
    letterSpacing: "0.1em",
    color: "var(--tr-muted)",
  },
  paletteRow: { display: "flex", gap: 7 },
  paletteBtn: {
    flex: 1,
    background: "var(--tr-panel)",
    // A button does not inherit colour: without this it falls back to the UA's
    // ButtonText (near-black), which is unreadable on the dark panel. Callers
    // that want their own accent still override it — this is only the floor.
    color: "var(--tr-text)",
    border: "1px solid var(--tr-border-strong)",
    borderRadius: 8,
    padding: "7px 6px",
    fontSize: 11.5,
    fontWeight: 700,
    cursor: "pointer",
    fontFamily: "inherit",
    whiteSpace: "nowrap",
  },
  paletteLabel: {
    flex: 1,
    display: "flex",
    alignItems: "center",
    gap: 5,
    fontSize: 10.5,
    color: "var(--tr-dim)",
  },
  paletteInput: {
    width: "100%",
    minWidth: 0,
    background: "var(--tr-panel)",
    border: "1px solid #334155",
    borderRadius: 6,
    padding: "3px 6px",
    color: "var(--tr-text)",
    fontFamily: mono,
    fontSize: 11,
    outline: "none",
  },
  stepTools: { display: "flex", gap: 2, flexShrink: 0 },
  toolBtn: {
    background: "transparent",
    border: "none",
    color: "var(--tr-muted)",
    cursor: "pointer",
    fontSize: 11,
    lineHeight: 1,
    padding: "3px 4px",
    borderRadius: 4,
    fontFamily: "inherit",
  },
  stepEdit: { padding: "2px 6px 8px 70px" },
  editInput: {
    width: "100%",
    background: "var(--tr-bg)",
    border: "1px solid #334155",
    borderRadius: 6,
    padding: "5px 8px",
    color: "var(--tr-text)",
    fontFamily: mono,
    fontSize: 11.5,
    outline: "none",
  },
  editHint: { fontSize: 10, color: "var(--tr-muted)", marginTop: 3 },
  foot: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    padding: "12px 16px",
    borderTop: "1px solid #1e293b",
    background: "var(--tr-panel)",
  },
};

/**
 * What to do about a lost live view, chosen from what the driver actually said.
 *
 * The two causes look identical in the pane and have completely different fixes,
 * and the wrong advice costs real time: when UiAutomator2's instrumentation dies
 * on the device — by far the most common way a mobile session ends — `adb
 * devices` still lists the emulator perfectly happily, so being told to check it
 * sends you looking at the one thing that is definitely fine.
 *
 * @param {string} err the driver's own message.
 * @returns {import('react').ReactNode} the hint to show beneath it.
 */
function frameHint(err, device) {
  const msg = String(err || "");
  if (/instrumentation|uiautomator2|not running \(probably crashed\)/i.test(msg)) {
    return (
      <>
        The automation bridge on the device has crashed — the device itself is fine, so{" "}
        <code style={{ fontFamily: mono }}>adb devices</code> will still list it. Reopen the
        recorder to start a fresh session, which reinstalls and relaunches the bridge.
      </>
    );
  }
  if (/session (not found|does not exist)|terminated|deleted/i.test(msg)) {
    return "The session has already been closed — reopen the recorder to start another.";
  }
  // The browser engine has no cable to check: its usual cause is a heavy page
  // keeping a busy server from taking the picture in time. The run is not
  // affected; only the view is behind.
  if (!device) {
    return /timeout|exceeded/i.test(msg)
      ? "The server took too long to take a picture of this page — usual for heavy sites on a busy server. The run carries on; the view comes back when the server catches up."
      : "The backend browser could not send a picture of the page. The run carries on; if the view does not come back, close and reopen the recorder.";
  }
  return (
    <>
      Most often the emulator or phone has disconnected. Check{" "}
      <code style={{ fontFamily: mono }}>adb devices</code>, then reopen the recorder.
    </>
  );
}

// ---- server-driven engines: the device under test, as a picture you can click -
// A cross-origin page cannot be embedded and a native app cannot be embedded at
// all, but both can be photographed. This pane polls the backend for frames of
// the real viewport and forwards clicks, typing and scrolling back into it — so
// recording happens here rather than in a separate window the UI knows nothing
// about.
//
// Shared by the real-browser and mobile engines, which is why `viewport` and
// `keyInput` are props: a phone reports its own screen size rather than the
// browser engine's fixed 1280x720, and a device takes a shorter list of named
// keys than a page does.
// Consecutive failed frames before the pane stops assuming it is a blip and
// goes and asks why. Three at ~900ms is a couple of seconds — long enough to
// ride out a navigation, short enough that a dead device is reported promptly.
const FRAME_FAIL_LIMIT = 3;

function RemotePane({
  session,
  paused,
  interactive,
  onError,
  onPick,
  viewport,
  keyInput = keyInputFor,
  waitingLabel = "waiting for the first frame from the real browser…",
  device = false,
}) {
  const [nonce, setNonce] = useState(1);
  const [ready, setReady] = useState(false);
  // Keystrokes are forwarded from this pane, so the user has to be able to see
  // whether it currently owns the keyboard.
  const [focused, setFocused] = useState(false);
  // Consecutive frames that failed to load, and why.
  //
  // A single failure is normal — a frame requested mid-navigation, or while the
  // screen is being torn down. A run of them is not: the device has gone away,
  // the session has been reaped, or the app has died. Retrying that silently
  // leaves the pane sitting on "waiting for the first frame…" indefinitely,
  // which is indistinguishable from a hang and says nothing about the cause.
  // Observed for real when an emulator disappeared mid-session: every frame
  // 503'd and the UI reported nothing at all.
  const [frameFails, setFrameFails] = useState(0);
  const [frameErr, setFrameErr] = useState(null);
  const paneRef = useRef(null);
  const timerRef = useRef(null);

  // Chase the live page, but only ask for the next frame once the previous one
  // has arrived. An interval would queue screenshot requests behind a slow
  // backend until both ends are saturated.
  const schedule = useCallback(
    (delay) => {
      clearTimeout(timerRef.current);
      if (paused) return;
      timerRef.current = setTimeout(() => setNonce((n) => n + 1), delay);
    },
    [paused],
  );

  useEffect(() => {
    if (!paused) schedule(0);
    return () => clearTimeout(timerRef.current);
  }, [paused, schedule]);

  const send = async (input, refreshIn = 120) => {
    if (!interactive) return;
    try {
      await session.sendInput(input);
      // Show the consequence promptly rather than waiting out the poll interval.
      schedule(refreshIn);
    } catch (err) {
      if (onError) onError(err.message);
    }
  };

  return (
    <div
      ref={paneRef}
      tabIndex={interactive ? 0 : -1}
      onKeyDown={(e) => {
        if (!interactive) return;
        const input = keyInput(e);
        if (!input) return;
        e.preventDefault();
        send(input);
      }}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      // Focus on mousedown anywhere in the pane, before any click is forwarded.
      // This element owns tabIndex and onKeyDown but nothing in it is focusable
      // on its own, so without this the keydown handler never fires and
      // everything typed after a click goes nowhere. It belongs on the pane
      // rather than on the frame: the frame is letterboxed inside the pane, and
      // a mousedown on the surrounding margin would otherwise silently take
      // focus away from it.
      onMouseDown={() => paneRef.current && paneRef.current.focus()}
      style={{
        position: "relative",
        flex: 1,
        minHeight: 0,
        background: "#0b1220",
        outline: "none",
        display: "flex",
        alignItems: "flex-start",
        justifyContent: "center",
        overflow: "hidden",
      }}
      title={interactive ? "Click the page, then type — this is the real browser" : undefined}
    >
      <img
        src={session.screenshotUrl(nonce)}
        alt="live view of the page under test"
        draggable={false}
        onLoad={() => {
          setReady(true);
          setFrameFails(0);
          setFrameErr(null);
          schedule(paused ? 0 : 450);
        }}
        // A failed frame is normal mid-navigation; back off and keep going
        // rather than tearing the pane down. But an <img> error carries no
        // reason, so once failures stop looking incidental, ask the endpoint
        // directly — it answers with the driver's own message — and show it.
        onError={() => {
          setFrameFails((n) => {
            const next = n + 1;
            if (next === FRAME_FAIL_LIMIT) {
              fetch(session.screenshotUrl(`why${Date.now()}`))
                // A frame that loads on this second try means the failures
                // were passing (a navigation, a busy moment): nothing to report.
                .then((r) => (r.ok ? { ok: true } : r.json().catch(() => null)))
                .then((body) => {
                  if (!(body && body.ok)) setFrameErr((body && body.error) || "the frame request failed");
                })
                .catch(() => setFrameErr("the backend is unreachable"));
            }
            return next;
          });
          // Back off harder once it is clearly not a blip, so a dead device is
          // not hammered several times a second.
          schedule(frameFails >= FRAME_FAIL_LIMIT ? 4000 : 900);
        }}
        onClick={(e) => {
          const { x, y } = toViewportCoords(e.currentTarget, e.clientX, e.clientY, viewport);
          // While a hover target is being picked, this click aims rather than
          // acts: the backend describes whatever is under the pointer and
          // nothing is clicked in the real page.
          if (onPick) {
            onPick(x, y);
            return;
          }
          send({ type: "click", x, y });
        }}
        onWheel={(e) => {
          e.preventDefault();
          send({ type: "wheel", deltaY: e.deltaY }, 200);
        }}
        style={{
          // Sized so the element box is EXACTLY the rendered image box. With
          // objectFit the image is letterboxed inside a larger element, and
          // toViewportCoords — which maps against the element rect — would send
          // every click to the wrong place in the real page. Intrinsic-ratio
          // scaling under max-constraints keeps rect and image identical.
          //
          // This only ever scales the frame *down*, which is why the capture is
          // taken at 2x css resolution (see contextOptions in routes/testrunner
          // .js): a 1280-wide viewport arrives as a 2560-wide image, so the pane
          // has room to fill a large monitor by downscaling. Growing the element
          // past the intrinsic size instead would mean either upscaling a JPEG
          // into mush, or an aspect-ratio box — and a flex item's cross-size
          // clamp does not feed back into its main size, so that box can end up
          // the wrong shape and stretch the image, which is precisely the
          // rect-vs-image mismatch this sizing exists to prevent.
          maxWidth: "100%",
          maxHeight: "100%",
          width: "auto",
          height: "auto",
          display: "block",
          cursor: onPick ? "cell" : interactive ? "crosshair" : "default",
          opacity: ready ? 1 : 0.25,
          outline: interactive && focused ? "2px solid var(--tr-accent)" : "2px solid transparent",
          outlineOffset: -2,
        }}
      />
      {(!ready || frameErr) && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            flexDirection: "column",
            gap: 8,
            alignItems: "center",
            justifyContent: "center",
            padding: 24,
            textAlign: "center",
            color: frameErr ? "var(--tr-rec)" : "var(--tr-muted)",
            fontSize: 12.5,
            background: frameErr ? "rgba(2,6,23,0.82)" : undefined,
            // Purely a caption over the live view, so it must not take the
            // pointer. It covers the whole pane, and a frame that fails while
            // the page is navigating — routine, and self-clearing — used to
            // leave it swallowing every click for as long as it showed. That
            // also blocked the mousedown the pane gets its focus from, so the
            // keyboard died with the mouse and the pane looked completely
            // dead while plainly showing a working page underneath.
            pointerEvents: "none",
          }}
        >
          {frameErr ? (
            <>
              <span style={{ fontWeight: 800, fontSize: 13 }}>⚠ Lost the live view</span>
              <span style={{ whiteSpace: "pre-wrap", maxWidth: 460, lineHeight: 1.6 }}>{frameErr}</span>
              <span style={{ opacity: 0.75, maxWidth: 460, lineHeight: 1.6 }}>
                {frameHint(frameErr, device)}
              </span>
              <span style={{ opacity: 0.55 }}>still retrying, {frameFails} failed frames</span>
            </>
          ) : (
            waitingLabel
          )}
        </div>
      )}
      {/* Keystrokes only reach the page while this pane holds focus, so say so
          rather than letting the user type into nothing. */}
      {ready && interactive && !focused && (
        <div
          style={{
            position: "absolute",
            bottom: 8,
            left: "50%",
            transform: "translateX(-50%)",
            background: "rgba(2,6,23,0.85)",
            border: "1px solid #5ff0c455",
            color: "var(--tr-accent)",
            fontSize: 11.5,
            fontWeight: 700,
            padding: "4px 10px",
            borderRadius: 999,
            pointerEvents: "none",
          }}
        >
          click the page to type into it
        </div>
      )}
    </div>
  );
}

function Recorder({ mode, initialTest, runFrom, onSave, onClose, onRunComplete, onHeal, onAiHeal, selfHeal, autoPlay, onAutoDone, headless, browser, onBrowser, device, onDevice, suiteId, suitePath, dataSet, onDefineVar, initialEngine, initialApp, initialUdid, initialApiOnly, initialSideView, initialUrl, refusal }) {
  // No useBranding here: the palette's mark is drawn and its name is fixed, so
  // the recorder no longer subscribes to the branding store. The top bar still
  // does — see TestRunner below.
  const iframeRef = useRef(null);
  const [name, setName] = useState(initialTest?.name || "");
  const [tags, setTags] = useState(() => tagsOf(initialTest));
  // What is being typed but is not a tag yet — owned by the TagEditor, which
  // keeps a half-written "@regres" out of `tags` until a separator ends it. Held
  // here as a ref only so `save` can fold it in; nothing renders from it.
  const tagDraftRef = useRef("");
  const [steps, setSteps] = useState(initialTest?.steps || []);
  // Opening an existing test starts paused: you came to review and adjust it,
  // not to immediately append whatever you click. A test with no steps yet (one
  // started from a test case) has nothing to review, so it records at once.
  const [recording, setRecording] = useState(mode === "record" && !(initialTest && initialTest.steps && initialTest.steps.length));
  const [editIdx, setEditIdx] = useState(null); // step whose value is being edited
  const [crossOrigin, setCrossOrigin] = useState(false); // frame is unreadable
  const [waitMs, setWaitMs] = useState(5000); // duration used by the insert panel
  const [scrollPx, setScrollPx] = useState(500);
  // Where the insert-step palette has been dragged to, or null for its corner.
  const [palettePos, setPalettePos] = useState(loadPalettePos);
  // Folded to its title bar: on a phone the open palette covers the steps and
  // half the page, so it starts folded there and opens when asked.
  const [paletteFolded, setPaletteFolded] = useState(
    () => typeof window !== "undefined" && !!window.matchMedia && window.matchMedia("(max-width: 760px)").matches,
  );
  const paletteRef = useRef(null);
  // The grab offset within the header, so the panel does not jump so its corner
  // meets the pointer on the first move. Null when no drag is in progress.
  const paletteGrab = useRef(null);

  // Pointer events rather than mouse events, so a touch drag works too, and
  // setPointerCapture so a fast drag that outruns the header keeps tracking
  // instead of dropping the panel wherever the pointer left it.
  const startPaletteDrag = (e) => {
    if (!paletteRef.current) return;
    const box = paletteRef.current.getBoundingClientRect();
    paletteGrab.current = { dx: e.clientX - box.left, dy: e.clientY - box.top, w: box.width };
    e.currentTarget.setPointerCapture(e.pointerId);
    e.preventDefault(); // or the header's text selects as the pointer sweeps it
  };

  const paletteAt = (e) => {
    const grab = paletteGrab.current;
    return clampPalette({ x: e.clientX - grab.dx, y: e.clientY - grab.dy }, grab.w);
  };

  const movePalette = (e) => {
    if (!paletteGrab.current) return;
    setPalettePos(paletteAt(e));
  };

  const endPaletteDrag = (e) => {
    if (!paletteGrab.current) return;
    // Read off this event rather than back out of state, so what gets stored is
    // where the pointer was released — no dependence on the last move having
    // re-rendered first.
    const pos = paletteAt(e);
    paletteGrab.current = null;
    setPalettePos(pos);
    persistPalettePos(pos);
  };

  // Back to the default corner. A double-click rather than a button: the header
  // is 268px wide and already carries the mark and the name, and a reset control
  // living there permanently would cost more room than the gesture it replaces.
  const resetPalettePos = () => {
    setPalettePos(null);
    persistPalettePos(null);
  };

  // A stored position is only valid against the window it was chosen in — an
  // external monitor unplugged between sessions is the ordinary way to have one
  // parked past the right edge. Re-fitted on mount and on every resize.
  useEffect(() => {
    const fit = () =>
      setPalettePos((cur) => {
        if (!cur) return cur;
        const w = paletteRef.current ? paletteRef.current.getBoundingClientRect().width : 268;
        const next = clampPalette(cur, w);
        // Returning the same object when nothing moved is what keeps this from
        // re-rendering on every resize event.
        return next.x === cur.x && next.y === cur.y ? cur : next;
      });
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  const [assertMode, setAssertMode] = useState(false);
  // Armed by the palette's "Mouse hover" button: the next element clicked in the
  // frame becomes a hover step instead of being clicked. A hover has to name a
  // target and cannot be typed in usefully — a hand-written selector is how you
  // get a step that resolves to the wrong element — so pointing at it is the
  // only honest way to insert one. One-shot: it disarms itself on the pick, so
  // the frame goes straight back to being usable.
  const [hoverPick, setHoverPick] = useState(false);
  const [playing, setPlaying] = useState(false);
  // The last run made in this recorder, for the Jira flow's report and pull
  // request. Not read from the stored history: that belongs to the saved test,
  // and the flow is about the steps on screen now.
  const [lastRun, setLastRun] = useState(null);
  // Which iteration of a row table is on screen, while a data-driven run is in
  // flight — null when the set has no rows, which is what keeps the header of
  // an ordinary single-pass run exactly as it was.
  const [iterNow, setIterNow] = useState(null); // { index, total, label }
  const [hold, setHold] = useState(null); // { secondsLeft, why } during an explicit pause
  // Current auto-wait budget. An `implicitWait` step rewrites this mid-run; it
  // resets at the start of every playback so runs stay independent.
  const implicitRef = useRef(AUTO_WAIT.timeout);
  // Extra pause between steps. Purely for watchability — correctness comes from
  // waitForSettled, never from these numbers.
  const [pace, setPace] = useState(1); // 0 = fast, 1 = normal, 2 = slow
  const paceMs = [0, 400, 1200][pace];
  const [status, setStatus] = useState({}); // idx -> passed|failed|running ; e<idx> -> message
  // A new recording starts at its project's URL when the project has one, and
  // otherwise with no address at all: the recorder should not decide which
  // page you meant to test. An existing test opens at the URL it was recorded
  // against.
  const [curUrl, setCurUrl] = useState(runFrom || initialTest?.startUrl || initialUrl || "");
  const [addr, setAddr] = useState(runFrom || initialTest?.startUrl || initialUrl || ""); // editable address bar

  const recordingRef = useRef(recording);
  recordingRef.current = recording;
  const assertRef = useRef(assertMode);
  assertRef.current = assertMode;
  const stepsRef = useRef(steps);
  stepsRef.current = steps;
  // The frame's listeners are attached once per load, so anything they call has
  // to be reached through a ref — a captured copy of insertStep would keep
  // inserting at whatever was selected when that page loaded.
  const hoverPickRef = useRef(hoverPick);
  hoverPickRef.current = hoverPick;
  const insertRef = useRef(null);

  // Where this test begins. An existing test keeps what it was recorded with;
  // a new one adopts the first page actually opened, so the entry point is a
  // record of what happened rather than a default nobody chose.
  //
  // It matters beyond the address bar: replay and the Playwright export both
  // use this as the entry point, so leaving it empty on a saved test would
  // produce a spec that starts nowhere.
  const firstUrlRef = useRef(initialTest?.startUrl || "");
  if (!firstUrlRef.current && curUrl) firstUrlRef.current = curUrl;
  const startUrl = initialTest?.startUrl || firstUrlRef.current || "";

  // ---- test data ---------------------------------------------------------
  // Which {{keys}} these steps refer to, and which of them this test's data set
  // has no value for. Checked as you edit rather than only at run time: a
  // reference that resolves to nothing fails the step it is in, and finding that
  // out four steps into a playback — from a validation message about braces — is
  // a much longer way round than being told before pressing play.
  const dataAudit = useMemo(() => auditSteps(steps, dataSet), [steps, dataSet]);
  // How many iterations a run will do. One for an ordinary set; one per enabled
  // row for a table — see ./testrunner/testdata.
  const rowCount = useMemo(() => iterationsOf(dataSet).length, [dataSet]);

  // Turn the literal in a step into a named value: the value moves into the data
  // set and the step is rewritten to refer to it. This is the direction the work
  // actually happens in — you record with real values because that is how you
  // drive the app, and only afterwards notice that the email wants to be shared
  // between nine tests.
  const extractVar = (i, field) => {
    const literal = String(steps[i]?.[field] ?? "");
    if (!literal || !onDefineVar) return;
    const suggested = normKey(steps[i].label || field);
    const raw = window.prompt(
      `Name this value. Steps will refer to it as {{name}}, and it will live in ` +
        `test data where other tests can use it too.\n\nValue: ${literal}`,
      suggested,
    );
    if (raw == null) return;
    const key = normKey(raw);
    if (!key) return;
    // The parent owns the store and normalises the key again on the way in, so
    // it — not this — decides what the reference ends up being called.
    const saved = onDefineVar(key, literal);
    if (!saved) return;
    patchStep(i, { [field]: `{{${saved}}}` });
  };

  // ---- engine ------------------------------------------------------------
  // "iframe" is the zero-setup default and can only ever reach this origin;
  // "remote" drives a real Chromium on the backend and can reach anything;
  // "mobile" drives a native app on a real device or emulator through Mobilewright.
  // Three sources, in order of authority:
  //   * what the new-test dialog was told, for a recording that has not started;
  //   * what an existing recording was made with — a native test replayed in an
  //     iframe would fail every step with "no element matched" until the user
  //     noticed the switch;
  //   * the zero-setup default.
  const [engine, setEngine] = useState(() => {
    if (initialEngine === "mobile") return "mobile";
    if (initialEngine === "web") return "iframe";
    if (isMobileTest(initialTest)) return "mobile";
    // A run that starts on another origin, or reaches one in any step, goes
    // straight to the real browser: the frame cannot drive it, and an
    // auto-played run would fail in the frame before the cross-origin fallback
    // could take over. Steps count too: a test filed under a path whose steps
    // all happen on naukri.com otherwise fails at step 1, every time.
    const urls = [runFrom || initialTest?.startUrl, ...(initialTest?.steps || []).map((s) => s && s.action !== "api" && s.url)];
    if (urls.some(isExternalUrl) && !(refusal && refusal("browsers"))) return "remote";
    return "iframe";
  });
  const [caps, setCaps] = useState(null); // null until the backend has answered
  const [session, setSession] = useState(null);
  const [remoteBusy, setRemoteBusy] = useState(false);
  const [remoteErr, setRemoteErr] = useState(null);
  // Full address of the remote page, for display only — see applyRemoteState.
  const [remoteHref, setRemoteHref] = useState(null);
  const remote = engine === "remote";
  const mobile = engine === "mobile";
  // Both server-side engines hand back a session object with the same interface,
  // so everything from here on that only cares "is the server driving this?"
  // tests `driven` rather than naming an engine. The distinction between `remote`
  // and `mobile` is kept only where the two genuinely differ: what an address
  // means, and which hardware knobs are worth showing.
  const driven = remote || mobile;
  // Whether the modal drops its 1180px box and takes the whole window — see the
  // note on REC.modalMax for why each case needs the room.
  const maximised = mode === "replay" || driven;

  // Mobile capabilities are a separate probe from the browser ones: the answers
  // are unrelated (Playwright browsers versus Mobilewright, adb and an
  // attached device) and each names its own missing piece of setup.
  const [mobileCaps, setMobileCaps] = useState(null);
  // Which device and app the mobile engine opens against. Defaulted from
  // capabilities once they arrive rather than hardcoded, since the only honest
  // default is whatever is actually attached.
  const [mobileUdid, setMobileUdid] = useState(initialUdid || null);
  // A saved mobile test carries its app in startUrl — the same field a web test
  // keeps its start page in, because both answer "where does this begin". For a
  // new recording it is whatever the dialog installed or picked.
  const [mobileApp, setMobileApp] = useState(
    () => initialApp || (isMobileTest(initialTest) ? initialTest.startUrl || "" : ""),
  );

  // ---- the generated test --------------------------------------------------
  // Which half of the right-hand panel is showing: the recorded steps, or the
  // test code they generate.
  // Opens on the code for a test generated from a story, whose page objects
  // are what there is to review; on the steps everywhere else.
  const [sideView, setSideView] = useState(initialSideView || "steps");

  // The recording as it stands right now, in the shape the generators take. Not
  // saved and not persisted — this is the draft in the recorder, so the code
  // view can exist before the test has a name or has ever been saved.
  const draftTest = useMemo(
    () => ({
      id: initialTest?.id || "draft",
      name: name.trim() || "Untitled test",
      tags,
      steps,
      // On mobile the start "URL" is the app package — same field, because a
      // mobile screen's address is its foreground app.
      startUrl: mobile ? mobileApp || startUrl : startUrl,
      ...(mobile ? { engine: "mobile", platform: "Android" } : {}),
    }),
    [initialTest, name, tags, steps, mobile, mobileApp, startUrl],
  );

  // Regenerated whenever a step is added, edited, reordered or removed — which
  // is the point of showing it here rather than only at export. Code that
  // appears as you record is code you can see is wrong while the app is still
  // open on the page that produced it; the same mistake found at export time is
  // found after the recorder has been closed.
  //
  // Always a Page Object Model. The locators live on a class per page and the
  // spec names only methods, so the selector a recording captured has exactly
  // one home — see ./testrunner/pom.
  //
  // Guarded because this runs on every keystroke in the name box: a generator
  // that threw on a half-formed step would take the whole recorder down with it,
  // and losing an unsaved recording to a preview panel is not a trade worth
  // making.
  //
  // Shown as the files a POM project holds — one per page/screen object under
  // its folder, then the spec — because one concatenated bundle hides the very
  // layout the view exists to show. The bundle stays available for "Copy all".
  const generated = useMemo(() => {
    if (!steps.length) return null;
    try {
      const pom = mobile
        ? toMobilewrightPom(draftTest, mobileApp, dataSet)
        : toPlaywrightPom(draftTest, startUrl, dataSet);
      const dir = mobile ? "screens" : "pages";
      return {
        files: [
          { path: pom.spec.fileName, source: pom.spec.source, kind: "spec" },
          ...pom.pages.map((p) => ({ path: `${dir}/${p.fileName}`, source: p.source, kind: "page" })),
        ],
        bundle: pom.bundle,
      };
    } catch (err) {
      console.warn("[TestRunner] could not generate code for this recording:", err);
      const source = `// This recording could not be turned into code:\n//   ${err.message}\n`;
      return { files: [{ path: "error", source, kind: "spec" }], bundle: source };
    }
  }, [draftTest, dataSet, mobile, mobileApp, startUrl, steps.length]);

  // The file open in the code view, by path, so it survives regeneration while
  // the same page object still exists; falls back to the spec when it does not.
  const [codeFile, setCodeFile] = useState(null);
  const openFile = generated && (generated.files.find((f) => f.path === codeFile) || generated.files[0]);

  // The real browser is always launched headless. The pane below streams it and
  // forwards clicks and keys, fitted to the full-window modal, so a headed
  // launch only added a second OS window outside the app showing the same page.
  //
  // The headed/headless preference is therefore about this UI, not the browser
  // process: headless collapses a replay to the compact progress panel (and, in
  // the  engine, parks the app frame offscreen). Replay only — a recording
  // needs its full UI on screen, because the pane is the thing you click. The
  // same flag stops the pane's screenshot polling.
  const headlessChrome = mode === "replay" && !!headless;
  const sessionRef = useRef(null);
  sessionRef.current = session;

  useEffect(() => {
    let alive = true;
    remoteCapabilities().then((c) => alive && setCaps(c));
    return () => {
      alive = false;
    };
  }, []);

  // Mobile capabilities are probed on open too, so the engine button can be
  // offered or disabled with a reason before the user clicks it. A device can be
  // plugged in or an emulator started while this modal is open, so this is also
  // re-run whenever the mobile engine is selected.
  useEffect(() => {
    let alive = true;
    mobileCapabilities().then((c) => {
      if (!alive) return;
      setMobileCaps(c);
      // Adopt whatever is attached, unless the user has already chosen.
      setMobileUdid((cur) => cur || (c.devices && c.devices[0] ? c.devices[0].udid : null));
    });
    return () => {
      alive = false;
    };
  }, [engine]);

  // A stored preference can name a browser this backend does not have — the
  // machine changed, or the preference was set before someone ran
  // `npx playwright install webkit` and then didn't. Fall back to one that
  // exists rather than opening every session onto a 501, and persist it through
  // the same setter so the correction sticks.
  useEffect(() => {
    if (!caps || !caps.available || !onBrowser) return;
    const chosen = (caps.browsers || []).find((b) => b.id === browser);
    if (chosen && chosen.installed) return;
    const fallback = caps.defaultBrowser || (caps.browsers || []).find((b) => b.installed)?.id;
    if (fallback && fallback !== browser) onBrowser(fallback);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [caps, browser]);

  // Every answer from the backend carries where the page now is; funnel them all
  // through one place so the address bar and the quick-open chips cannot drift.
  const applyRemoteState = (st) => {
    if (!st) return;
    if (st.url) setCurUrl(st.url);
    if (st.href) setRemoteHref(st.href);
  };

  // Where a newly opened session should land. Set by whatever decided to switch
  // engines, so the session does not depend on the address bar having
  // re-rendered first — an ordering bug that would silently open the browser on
  // the wrong page.
  const pendingTargetRef = useRef(null);
  // Bumped to ask for a session when there isn't one yet. The session effect is
  // deliberately not keyed on the address bar — that would relaunch the browser
  // on every keystroke — so a blank-start recording needs an explicit nudge once
  // a page is finally chosen.
  const [sessionNonce, setSessionNonce] = useState(0);

  // Anything off this origin can only be driven by the real browser. Switch to
  // it rather than showing the user an error they cannot act on. Returns true
  // when it took over, in which case the session effect loads `target`.
  const switchToRemoteFor = async (target) => {
    if (remote || !isExternalUrl(target)) return false;
    // Gated here as well as on the engine buttons, because this path never
    // touches them: type a foreign host into the address bar and the engine
    // used to change under you, plan or no plan.
    const denied = refusal("browsers");
    if (denied) {
      setRemoteErr(
        target + " is on another origin, so only a real browser can drive it.\n" + denied,
      );
      return false;
    }
    const c = caps || (await remoteCapabilities());
    if (!caps) setCaps(c);
    if (!c.available) {
      // Nothing can drive this page — say why, and what would fix it.
      setRemoteErr(
        `${target} is on another origin, so the  engine cannot read it — ` +
          `and the real-browser engine is unavailable:\n${c.reason}`,
      );
      return false;
    }
    pendingTargetRef.current = target;
    setEngine("remote");
    return true;
  };

  // A link inside the app can take the frame off-origin without ever touching
  // the address bar. The frame reports that it has become unreadable; take over
  // with the real browser instead of leaving a dead frame on screen.
  useEffect(() => {
    if (!crossOrigin || remote) return;
    switchToRemoteFor(remoteHref || curUrl || addr);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [crossOrigin, remote]);

  // One session per stint in remote mode, opened at whatever address is showing.
  // Deliberately not keyed on `addr`: navigating within a session is a goto, not
  // a relaunch — a new browser per keystroke would be absurd.
  useEffect(() => {
    if (!driven) return undefined;
    // On mobile the "address" is an app package, and it comes from the app
    // picker rather than the address bar — an emulator has no URL to fall back
    // on, so without a chosen app there is nothing to open a session against.
    const target = mobile
      ? pendingTargetRef.current || mobileApp
      : pendingTargetRef.current || toLoadableUrl(addr) || startUrl;
    // No address chosen yet on a new recording. Launching here would start a
    // real browser pointed at nothing and record its 404 as the entry point;
    // the effect re-runs once an address is entered.
    if (!target) return undefined;
    let cancelled = false;
    let opened = null;
    setRemoteBusy(true);
    setRemoteErr(null);
    pendingTargetRef.current = null;
    const opening = mobile
      ? MobileSession.open({ app: target, udid: mobileUdid })
      : RemoteSession.open({ url: target, headless: true, browser, device });
    opening
      .then(async (s) => {
        if (cancelled) {
          s.close();
          return;
        }
        // Seed the server with the steps already on screen, so opening an
        // existing test and hitting Record appends rather than starting over.
        await s.putSteps(stepsRef.current).catch(() => {});
        opened = s;
        setSession(s);
        applyRemoteState(s.state);
        if (s.state.error) setRemoteErr(s.state.error);
      })
      .catch((e) => !cancelled && setRemoteErr(e.message))
      .finally(() => !cancelled && setRemoteBusy(false));
    return () => {
      cancelled = true;
      if (opened) opened.close();
      setSession(null);
    };
    // Switching browser relaunches the session, which is the honest reading of
    // the request: there is no way to move a live page from Gecko to WebKit.
    // Device is in here for the same reason — emulation is fixed when the
    // context is created, so changing it needs a new one. The mobile pair
    // (device, app) is in for the same reason again: a device session is bound
    // to one device when it is created.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [driven, mobile, browser, device, mobileUdid, mobileApp, sessionNonce]);

  // Recording and assert mode are server-side flags: a fresh document resets
  // anything held in the page, so the backend is the one place they can live.
  useEffect(() => {
    if (session) session.setRecording(recording).catch((e) => setRemoteErr(e.message));
  }, [session, recording]);
  useEffect(() => {
    if (session) session.setAssertMode(assertMode).catch((e) => setRemoteErr(e.message));
  }, [session, assertMode]);

  // Armed pick mode swallows the next click in the frame, so there has to be a
  // way out that does not involve clicking something and getting a step you did
  // not want.
  useEffect(() => {
    if (!hoverPick) return undefined;
    // Playback owns the frame while it runs; an armed pick left over from before
    // it started has nothing to aim at.
    if (playing) {
      setHoverPick(false);
      return undefined;
    }
    const onKey = (e) => e.key === "Escape" && setHoverPick(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [hoverPick, playing]);

  // Ownership split. While recording, the server's buffer is authoritative and
  // the panel mirrors it (steps are produced over there). While paused, the
  // panel is authoritative — it owns undo, reorder, delete and retyping — and is
  // pushed back. Without the split the two would fight over every keystroke.
  useEffect(() => {
    if (!session || recording) return;
    session.putSteps(stepsRef.current).catch(() => {});
  }, [session, recording, steps]);

  useEffect(() => {
    if (!session || !recording) return undefined;
    let alive = true;
    const ctl = new AbortController();
    (async () => {
      let since = session.state.revision;
      while (alive) {
        try {
          const data = await session.pollSteps(since, { signal: ctl.signal });
          if (!alive) break;
          if (data.revision !== since) {
            since = data.revision;
            setSteps(data.steps);
          }
          applyRemoteState(data);
        } catch {
          if (!alive) break;
          await sleep(1000); // backend hiccup — retry rather than stop recording
        }
      }
    })();
    return () => {
      alive = false;
      ctl.abort();
    };
  }, [session, recording]);

  const pushStep = (step, coalesceFill) =>
    setSteps((prev) => {
      const last = prev[prev.length - 1];
      if (coalesceFill && last && last.action === "fill" && last.selector === step.selector) {
        return [...prev.slice(0, -1), step];
      }
      if (
        last &&
        last.action === step.action &&
        last.selector === step.selector &&
        last.value === step.value &&
        step.action === "click"
      ) {
        return prev; // ignore duplicate identical click
      }
      return [...prev, step];
    });

  // Attach capture-phase listeners to the iframe document on every load.
  useEffect(() => {
    const iframe = iframeRef.current;
    if (!iframe) return undefined;

    const onLoad = () => {
      let doc, win;
      try {
        doc = iframe.contentDocument;
        win = iframe.contentWindow;
      } catch {
        doc = null;
      }
      // Cross-origin: nothing can be attached, so flag it rather than silently
      // recording nothing while the user clicks around.
      if (!doc || !win) {
        setCrossOrigin(true);
        // The frame's location is unreadable, but the src we asked for is not.
        // Use it to keep the address bar honest and still record the hop, so an
        // external URL typed while recording becomes a real step.
        const requested = iframe.getAttribute("src") || "";
        if (requested) {
          setCurUrl(requested);
          if (recordingRef.current) {
            const last = stepsRef.current[stepsRef.current.length - 1];
            if (!last || last.url !== requested)
              pushStep({ action: "navigate", url: requested, label: requested });
          }
        }
        return;
      }
      setCrossOrigin(false);
      instrumentPage(win);
      const path = win.location.pathname + win.location.search;
      setCurUrl(path);

      // The URL must be read when a step happens, not when the page loaded.
      // React Router navigates with pushState, which fires no load event, so a
      // value captured here would still say "/AddDoctor" after the app had
      // moved on to "/DoctorList" — stamping every later step with the wrong
      // page and sending playback back to it.
      const pathNow = () => {
        try {
          return win.location.pathname + win.location.search;
        } catch {
          return path;
        }
      };

      // Keep the address bar honest across client-side route changes too.
      if (!win.__trRoutePatched) {
        win.__trRoutePatched = true;
        ["pushState", "replaceState"].forEach((method) => {
          const orig = win.history[method];
          win.history[method] = function (...args) {
            const result = orig.apply(this, args);
            win.dispatchEvent(new win.Event("__trroute"));
            return result;
          };
        });
        win.addEventListener("popstate", () => win.dispatchEvent(new win.Event("__trroute")));
      }
      win.addEventListener("__trroute", () => setCurUrl(pathNow()));

      // record a navigation step if the page changed mid-recording
      if (recordingRef.current) {
        const last = stepsRef.current[stepsRef.current.length - 1];
        if (stepsRef.current.length > 0 && (!last || last.url !== path)) {
          pushStep({ action: "navigate", url: path, label: path });
        }
      }

      const onClick = (e) => {
        // Picking a hover target is not recording — it is aiming. It therefore
        // runs whether or not the recorder is armed, which is the case that
        // matters: you come back to a test that failed on a menu item, pause on
        // the step, and point at the thing that has to be hovered first.
        // isTrusted separates a real pointer from playback's own el.click():
        // without it, an armed pick would swallow the first click of a replay
        // and report it as a chosen target.
        if (hoverPickRef.current && e.isTrusted) {
          e.preventDefault();
          e.stopPropagation();
          const t = e.target;
          // The nearest interactive ancestor, falling back to the exact node —
          // the same widening a recorded click does, because the element that
          // *reveals* a submenu is usually the link, not the text node in it.
          const el =
            (t.closest && t.closest("button, a, [role='button'], [role='menuitem'], li, [class*='menu'], [class*='nav']")) ||
            t;
          setHoverPick(false);
          if (insertRef.current) {
            insertRef.current({ action: "hover", ...locatorFor(el), label: describeEl(el) });
          }
          return;
        }
        if (!recordingRef.current) return;
        // Assert mode: capture an assertion about the clicked element instead
        // of performing/recording the click.
        //
        // preventDefault is what makes this describe rather than act — and it
        // also cancels the focus a click on a field would have given it, which
        // is why nothing can be typed while assert mode is on. Intended, not a
        // fault: pause asserting to type.
        if (assertRef.current) {
          e.preventDefault();
          e.stopPropagation();
          const t = assertTarget(e.target);
          const isForm = /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName);
          const expected = isForm ? t.value : normText(t.textContent).slice(0, 80);
          pushStep({
            action: "assert",
            ...locatorFor(t),
            assertType: expected ? (isForm ? "value" : "text") : "exists",
            expected,
            label: expected || describeEl(t),
            url: pathNow(),
          });
          return;
        }
        const el = e.target.closest("button, a, [role='button'], input[type='submit'], input[type='checkbox'], input[type='radio']");
        if (!el) return;
        if (el.tagName === "INPUT" && (el.type === "checkbox" || el.type === "radio")) {
          pushStep({ action: "check", ...locatorFor(el), value: el.checked, label: describeEl(el), url: pathNow() });
        } else {
          pushStep({ action: "click", ...locatorFor(el), label: describeEl(el), url: pathNow() });
        }
      };
      const onInput = (e) => {
        if (!recordingRef.current) return;
        const el = e.target;
        // File inputs are handled on `change` as an upload step — their value
        // is a read-only "C:\fakepath\…" that can never be replayed.
        if (el.tagName === "INPUT" && el.type === "file") return;
        if ((el.tagName === "INPUT" && el.type !== "checkbox" && el.type !== "radio") || el.tagName === "TEXTAREA") {
          pushStep({ action: "fill", ...locatorFor(el), value: el.value, label: describeEl(el) || el.placeholder, url: pathNow() }, true);
        }
      };
      const onChange = (e) => {
        if (!recordingRef.current) return;
        const el = e.target;
        if (el.tagName === "SELECT") {
          const opt = el.options[el.selectedIndex];
          pushStep({ action: "select", ...locatorFor(el), value: el.value, label: (opt && opt.text) || el.value, url: pathNow() });
          return;
        }
        if (el.tagName === "INPUT" && el.type === "file" && el.files && el.files[0]) {
          captureUpload(pushStep, el, el.files[0], pathNow());
        }
      };
      doc.addEventListener("click", onClick, true);
      doc.addEventListener("input", onInput, true);
      doc.addEventListener("change", onChange, true);
    };

    iframe.addEventListener("load", onLoad);
    return () => iframe.removeEventListener("load", onLoad);
  }, []);

  const safePath = () => {
    try {
      const w = iframeRef.current.contentWindow;
      return w.location.pathname + w.location.search;
    } catch {
      return null;
    }
  };

  // Full href, for steps whose url was edited to an absolute address.
  const safeHref = () => {
    try {
      return iframeRef.current.contentWindow.location.href;
    } catch {
      return null;
    }
  };

  const isAbsolute = (u) => /^https?:\/\//i.test(String(u || ""));
  // Compare like with like: an absolute step url is matched against the frame's
  // href, a path against its pathname. Mixing the two makes every step think it
  // is on the wrong page and re-navigate.
  const locationMatches = (target) =>
    isAbsolute(target) ? safeHref() === target : safePath() === target;

  const gotoUrl = (path) =>
    new Promise((resolve) => {
      const iframe = iframeRef.current;
      if (locationMatches(path)) return resolve();
      const onLoad = () => {
        iframe.removeEventListener("load", onLoad);
        resolve();
      };
      iframe.addEventListener("load", onLoad);
      iframe.src = path;
    });

  // Get to `path` without needlessly reloading. A step recorded on a different
  // URL usually means the *previous* step navigated there client-side, and that
  // routing is async — so wait for it to land first. Falling straight through
  // to gotoUrl would hard-reload the frame and throw away the in-memory state
  // the previous action just created (a freshly saved record, for instance),
  // which looks exactly like the app "not syncing".
  const ensureUrl = async (path) => {
    if (!path || locationMatches(path)) return;
    const landed = await waitFor(() => locationMatches(path), SPA_NAV_WAIT, 100);
    if (!landed) await gotoUrl(path);
  };

  // Keep the address bar in sync as the user clicks around the page — but not
  // while they're actively typing a URL into it (guarded by addrFocusRef).
  //
  // Remote sessions show the full address rather than the path: on a foreign
  // origin a bare "/" would not say which host you are looking at. Steps still
  // store the portable path — only the display differs.
  const addrFocusRef = useRef(false);
  useEffect(() => {
    if (!addrFocusRef.current) setAddr((driven && remoteHref) || curUrl);
  }, [curUrl, remoteHref, driven]);

  // Normalise whatever the user typed into a loadable target, then drive the
  // iframe there. A same-origin path keeps recording/playback working; anything
  // naming a host ("google.com", "localhost:5173", a full http(s) URL) loads as
  // an absolute address. While recording, the iframe's `load` handler captures
  // this as a `navigate` step automatically.
  // Navigate the real browser, opening a session first when there isn't one —
  // the blank-start case. The address bar and the quick-open chips both come
  // through here so they cannot disagree about what "no session yet" means.
  const remoteGoto = async (target) => {
    if (!sessionRef.current) {
      pendingTargetRef.current = target;
      setSessionNonce((n) => n + 1);
      return;
    }
    try {
      applyRemoteState(await sessionRef.current.goto(target));
      setRemoteErr(null);
    } catch (err) {
      setRemoteErr(err.message);
    }
  };

  const goToAddr = async () => {
    if (playing) return; // don't fight active playback
    // On the mobile engine the address bar holds an app package, not a URL:
    // normalising it as one would mangle "com.android.settings" into a path.
    if (mobile) {
      const pkg = addr.trim();
      if (!pkg) return;
      setMobileApp(pkg);
      await remoteGoto(pkg);
      return;
    }
    const target = toLoadableUrl(addr);
    if (!target) return;
    // Show what actually loaded, so a bare host visibly resolves to its URL.
    setAddr(target);
    // An off-origin address hands over to the real browser by itself. Making the
    // user notice a banner and click a button first is just an error message
    // wearing a hat.
    if (await switchToRemoteFor(target)) return;
    if (remote) {
      await remoteGoto(target);
      return;
    }
    await gotoUrl(target);
  };

  // Playback of one step in the real browser. The client keeps the loop, the
  // pacing and the report; the server only performs the step — so `play` below is
  // shared by both engines.
  const runStepRemote = async (st, opts) => {
    const s = sessionRef.current;
    if (!s) throw new Error("no browser session — switch engines and try again");
    const res = await s.runStep(st, { ...opts, selfHeal });
    applyRemoteState(res);
    if (!res.ok) {
      const err = new Error(res.error || "step failed");
      // A failed API assertion sends its response back with the failure. Carried
      // onto the error so the report shows the body that explains it, exactly
      // as it does when this engine is the one that ran the call.
      err.api = res.api || null;
      throw err;
    }
    // Same shape the  engine returns, so `play` neither knows nor cares
    // which engine repaired the locator — or which one sent the request.
    return { holdMs: res.holdMs || 0, healed: res.healed || null, api: res.api || null };
  };

  // A flat, uninterruptible pause with a visible countdown — without the
  // countdown a 30s hold is indistinguishable from a hung run.
  const holdFor = async (ms, why) => {
    const end = Date.now() + ms;
    for (;;) {
      const left = end - Date.now();
      if (left <= 0) break;
      setHold({ secondsLeft: Math.ceil(left / 1000), why });
      await sleep(Math.min(250, left));
    }
    setHold(null);
  };

  // A REST call, sent by this browser.
  //
  // Deliberately same-origin only, and deliberately not proxied through the
  // backend. A "fetch this URL for me" endpoint would make the server an open
  // relay into whatever it can reach — cloud metadata, an internal admin port,
  // localhost — and hand the body back to the caller, which is a far larger
  // thing to own than a test step. The real-browser engine already calls any
  // origin without that risk, because it runs in a browser the user started and
  // the request leaves from there.
  //
  // So the rule is exactly the one this engine already lives under for pages:
  // it can drive what this origin serves, and says plainly when it cannot.
  // Relative URLs — what a test of your own app uses — are unaffected.
  const runApiStep = async (st) => {
    const step = normalizeApi(st);
    let target;
    try {
      target = new URL(step.url || "/", window.location.origin);
    } catch {
      throw new Error(`"${step.url}" is not a URL this step can send.`);
    }
    if (target.origin !== window.location.origin) {
      throw new Error(
        `cannot call ${target.origin} from this engine — the browser blocks a ` +
          `cross-origin request from ${window.location.origin}, and proxying it ` +
          `through the server would turn the backend into an open relay. ` +
          `Switch to the real-browser engine, which calls any origin.`,
      );
    }

    const t0 = performance.now();
    let response;
    try {
      response = await fetch(target.href, {
        method: step.method,
        headers: headersObject(step.headersText),
        // Never an empty string: fetch rejects a body on GET/HEAD outright, and
        // normalize() has already dropped it for those methods.
        body: step.body || undefined,
        // The point of running in this browser rather than a detached client:
        // the app's own session cookie rides along, so an API step after a UI
        // sign-in is authenticated exactly as the page is.
        credentials: "same-origin",
      });
    } catch (err) {
      throw new Error(`${step.method} ${target.href} could not be sent — ${err.message}`);
    }

    const body = await response.text();
    const headers = {};
    response.headers.forEach((v, k) => {
      headers[k] = v;
    });
    const summary = summarizeApi({
      status: response.status,
      statusText: response.statusText,
      headers,
      body,
      ms: Math.round(performance.now() - t0),
    });

    const verdict = evaluateApi(step, summary);
    const api = {
      method: step.method,
      url: target.href,
      status: summary.status,
      statusText: summary.statusText,
      ms: summary.ms,
      ok: verdict.ok,
      results: verdict.results,
      extracted: extractApi(step, summary),
      // Capped for the same reason the server engine caps it: this goes into
      // the report and into storage, and a response body has no size limit.
      bodyPreview: body.length > 2000 ? `${body.slice(0, 2000)}…` : body,
    };
    if (!verdict.ok) {
      const err = new Error(
        `${step.method} ${target.pathname} returned ${summary.status} — ` +
          verdict.results
            .filter((r) => !r.ok)
            .map((r) => r.detail)
            .join("; "),
      );
      err.api = api;
      throw err;
    }
    return { holdMs: 0, api };
  };

  const runStep = async (st) => {
    if (st.action === "navigate") {
      await gotoUrl(st.url);
      return;
    }
    // A REST call needs no page, so it is handled before everything below that
    // reaches into the frame — asking for contentDocument here would fail a
    // perfectly valid API-only test for want of a document it never uses.
    if (st.action === "api") return runApiStep(st);
    await ensureUrl(st.url);
    const win = iframeRef.current.contentWindow;
    const doc = iframeRef.current.contentDocument;
    // A cross-origin frame hands back a null document — the same-origin policy
    // forbids reading it. Say that plainly instead of failing later with a
    // TypeError on `doc.querySelector`.
    if (!doc || !win) {
      throw new Error(
        `cannot drive ${safeHref() || st.url || "this page"} — it is on a different origin, ` +
          `so the browser blocks reading or clicking inside the frame. ` +
          `This runner can only test pages served from ${window.location.origin}.`,
      );
    }

    // An implicit wait just re-budgets the auto-waiting for everything after
    // it; it does not pause. Applied before settling so it takes effect at once.
    if (st.action === "implicitWait") {
      implicitRef.current = Math.max(250, Number(st.ms) || AUTO_WAIT.timeout);
      return;
    }

    // Never touch a page that is still loading, fetching or re-rendering.
    await waitForSettled(doc, win);

    // An explicit wait is an unconditional pause — no early exit. Use it only
    // where the settle waits genuinely cannot see what you're waiting for.
    if (st.action === "wait") {
      await holdFor(Math.max(0, Number(st.ms) || 0), describeStep(st));
      return { holdMs: Number(st.ms) || 0 };
    }

    if (st.action === "scroll") {
      const by = (Number(st.amount) || 500) * (st.direction === "up" ? -1 : 1);
      win.scrollBy({ top: by, behavior: "auto" });
      await waitForSettled(doc, win);
      return;
    }

    // Reload the page the step was recorded on — the F5 a tester presses to
    // check that what was just saved really persisted, rather than sitting in
    // React state looking saved. `ensureUrl` above has already put us on that
    // page, so this reloads it in place; it deliberately does NOT re-navigate,
    // because the point is to reload *this* URL including its query string.
    if (st.action === "reload") {
      const frame = iframeRef.current;
      win.location.reload();
      // The document is replaced, so the `doc` in hand is about to go stale —
      // wait for the new one to arrive rather than settling a corpse.
      const fresh = await waitFor(
        () => {
          try {
            const d = frame.contentDocument;
            return d && d !== doc && d.readyState === "complete" ? d : null;
          } catch {
            return null; // cross-origin mid-load — the next poll sees it
          }
        },
        SETTLE.timeout,
        80,
      );
      if (!fresh) throw new Error("the page did not finish reloading within 8s");
      await waitForSettled(fresh, frame.contentWindow);
      return;
    }

    // ---- self-healing ----------------------------------------------------
    // The step as executed. A heal swaps its locators for the rest of this
    // step only — the stored recording is never edited from in here. Repairs
    // are handed up at the end of the run and applied by whoever owns it.
    let target = st;
    let healed = null;

    // Adopt a repaired locator, once per step. A second heal would mean the
    // first found the wrong element, and chaining a guess off a wrong guess is
    // how a self-healing runner ends up confidently testing the wrong button.
    const adopt = (el, hint) => {
      const repair = repairFrom(el, st, hint);
      if (!repair) return false;
      healed = repair;
      target = { ...target, selector: repair.selector, selectors: repair.selectors, tag: repair.tag };
      return true;
    };

    // One escalation, shared by the assert, upload and action paths so all
    // three heal identically. `look` is whatever waiting that path already
    // does, so a healed element still has to clear the same visibility and
    // actionability bars as one found the ordinary way.
    const findWithHeal = async (look, ms) => {
      const first = await look(target, ms);
      if (first) {
        // Found — but perhaps only because the text fallback rescued it, which
        // means every recorded selector is already dead and the step is one
        // copy change from failing. Repair it now rather than on the run where
        // the text moves too.
        if (selfHeal && !healed) {
          const hit = resolveWith(doc, target);
          if (hit && !hit.via) adopt(hit.el, textMatch());
        }
        return first;
      }
      if (!selfHeal || healed) return null;
      const fix = healInDocument(doc, target);
      if (!fix || !adopt(fix.el, fix)) return null;
      // A short second look: healEl has already proved the element is there,
      // so this only waits for it to become actionable.
      return look(target, Math.min(2000, ms || 2000));
    };

    // Auto-waiting assertion: keep re-checking until the expectation holds or
    // we time out, so an assertion that fires before an async render settles
    // no longer flakes.
    if (st.action === "assert") {
      const check = (t) => () => {
        const el = resolveEl(doc, t);
        if (!el)
          throw new Error(
            `no element matched ${whyNotFound(doc, t)}\ntried ${locatorSummary(t)}`,
          );
        if (t.assertType === "exists") return;
        const actual = /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)
          ? el.value
          : normText(el.textContent);
        if (!actual.includes(t.expected))
          throw new Error(`expected "${t.expected}", got "${actual.slice(0, 60)}"`);
      };
      const budget = {
        timeout: Math.max(ASSERT_WAIT.timeout, implicitRef.current),
        interval: ASSERT_WAIT.interval,
      };
      try {
        await waitForAssertion(check(target), budget);
      } catch (err) {
        // Heal only when NOTHING matched. An element that WAS found and holds
        // the wrong text is a real failure — the comparison is the whole point
        // of the step, and satisfying it with a different element is the one
        // thing a self-healing runner must never do.
        const fix = selfHeal && !resolveEl(doc, target) ? healInDocument(doc, target) : null;
        if (!fix || !adopt(fix.el, fix)) throw err;
        await waitForAssertion(check(target), { timeout: 2000, interval: ASSERT_WAIT.interval });
      }
      return { healed };
    }

    // Uploads only wait for the input to *exist*: file inputs are very often
    // visually hidden behind a styled label, so the visibility check that other
    // actions use would reject a perfectly working target.
    if (st.action === "upload") {
      const input = await findWithHeal(
        (t, ms) => waitFor(() => resolveEl(doc, t), ms, AUTO_WAIT.interval),
        implicitRef.current,
      );
      if (!input)
        throw new Error(`file input not found ${whyNotFound(doc, target)}\ntried ${locatorSummary(target)}`);
      await setInputFile(win, input, st);
      await waitForSettled(doc, win);
      const uploadHold = holdMsFor(st);
      if (uploadHold) await holdFor(uploadHold, st.name || st.label || "upload");
      return { holdMs: uploadHold, healed };
    }

    // Actions auto-wait for the target to become actionable (present, visible,
    // enabled), then for it to stop moving, and are re-resolved immediately
    // before use. A React re-render between "found it" and "clicked it" leaves
    // the old node detached, and clicking a detached node does nothing at all —
    // silently. Retrying on a stale node is what makes this reliable rather
    // than usually-fine.
    let el = null;
    let staleErr = null;
    for (let attempt = 0; attempt < ACTION_RETRIES; attempt++) {
      // The lookup escalates to a healed locator only when the ordinary one
      // finds nothing — a target that is present but disabled is a statement
      // about the steps before it, and loosening the selector until some other
      // element answers would bury that.
      const found = await findWithHeal(
        (t, ms) => waitForActionable(doc, t, { timeout: ms, interval: AUTO_WAIT.interval }),
        implicitRef.current,
      );
      if (!found) {
        // Distinguish "gone" from "there but not clickable" — different fixes.
        const present = resolveEl(doc, target);
        // Name the precondition that never held. It can come back null if the
        // element turned actionable in the moment between the wait expiring and
        // this check, which is its own diagnosis: the timeout is too short.
        const why = present && whyNotActionable(present);
        throw new Error(
          present
            ? `element found but never became actionable — ${why || "it only became actionable after the wait expired, so the implicit wait is too short"}\ntried ${locatorSummary(target)}`
            : `no element matched ${whyNotFound(doc, target)}\ntried ${locatorSummary(target)}`,
        );
      }
      // The locator for this attempt, settled: findWithHeal has finished, so
      // any repair it made is already in `target` and will not change again
      // underneath the closures below.
      const at = target;
      found.scrollIntoView({ block: "center", inline: "center" });
      // Scrolling itself moves things; settle, then require a stable box.
      await waitForStable(win, () => resolveEl(doc, at));
      // Re-resolve one last time: this is the node we actually act on.
      const fresh = resolveEl(doc, at);
      if (fresh && fresh.isConnected && isActionable(fresh)) {
        el = fresh;
        break;
      }
      staleErr = new Error(
        "element kept being replaced while preparing to act (the page re-rendered mid-step)",
      );
      await sleep(250);
    }
    if (!el) throw staleErr || new Error(`could not act on element — ${locatorSummary(target)}`);

    if (st.action === "fill") {
      // Tests recorded before uploads were supported stored a `fill` carrying a
      // "C:\fakepath\…" value, which the browser refuses to accept back. Replay
      // those as an upload of a placeholder named after the original file.
      if (el.type === "file") {
        const legacyName = String(st.value || "").split(/[\\/]/).pop();
        await setInputFile(win, el, { name: legacyName });
        await waitForSettled(doc, win);
        // Same asynchronous aftermath as a real upload step, so same hold.
        await holdFor(UPLOAD_HOLD_MS, legacyName || "upload");
        return { holdMs: UPLOAD_HOLD_MS, healed };
      }
      setNativeValue(win, el, st.value, "input");
    } else if (st.action === "select") setNativeValue(win, el, st.value, "select");
    else if (st.action === "check") {
      // Assigning el.checked writes straight through React's value tracker, so
      // React then sees "no change" and never fires onChange — a controlled
      // checkbox re-renders back to its old state and the app never learns
      // anything was ticked. A real click runs the browser's activation
      // behaviour instead: it toggles, updates the tracker and fires
      // input + change, which React does hear.
      const want = !!st.value;
      if (el.checked !== want) el.click();
      // Controlled inputs silently revert when the handler doesn't run, so
      // confirm the state actually stuck rather than failing later somewhere
      // less obvious (a validation message at submit time, say).
      await waitForAssertion(
        () => {
          const now = resolveEl(doc, target);
          if (!now) throw new Error("checkbox disappeared after clicking it");
          if (now.checked !== want)
            throw new Error(
              `checkbox did not stay ${want ? "checked" : "unchecked"} — the app's onChange did not take effect`,
            );
        },
        { timeout: 2000, interval: 100 },
      );
    } else if (st.action === "hover") {
      hoverEl(win, el);
    } else if (el.tagName === "INPUT" && el.type === "file") {
      // Clicking a file input opens the OS picker, which would block playback
      // forever — the upload step that follows sets the file directly.
    } else {
      el.click();
    }

    // Let the consequences of the action finish — the save request, the state
    // update, the re-render, any route change — before the next step looks at
    // the page. This is what stops "clicked Save, asserted too early" flake.
    await waitForSettled(
      iframeRef.current.contentDocument || doc,
      iframeRef.current.contentWindow || win,
    );

    const holdMs = holdMsFor(st);
    if (holdMs) await holdFor(holdMs, st.label || "save");
    return { holdMs, healed };
  };

  // ---- failure evidence ----------------------------------------------------
  // The app's stylesheets, without which a DOM snapshot renders back as
  // unstyled markup (see trShots.js). Filled in while capturing, read out when
  // filing the shot, and cleared per playback — a dev-server rebuild between
  // runs changes them.
  const shotCssRef = useRef(null);

  // What the page looks like right now. Never throws and never rejects: a run
  // must not fail because its evidence did.
  const captureShot = async () => {
    try {
      if (driven) {
        const raw = sessionRef.current && (await sessionRef.current.screenshot());
        return raw ? await shrinkJpeg(raw) : null;
      }
      const win = iframeRef.current && iframeRef.current.contentWindow;
      // A cross-origin frame is unreadable, which is the same reason the
      //  engine cannot drive it — nothing to salvage here.
      if (!win || !win.document || !win.document.body) return null;
      if (!shotCssRef.current) shotCssRef.current = captureCss(win.document);
      return captureDomShot(win);
    } catch (err) {
      console.warn("[TestRunner] could not capture this step:", err);
      return null;
    }
  };

  // Shoot step `i` and file it in the run's bundle. Only ever called for the
  // step that failed — see the note above the catch in `play`. The report itself
  // records only that a shot exists, and of what kind; the payload never goes
  // near localStorage.
  const keepShot = async (shots, results, i) => {
    const shot = await captureShot();
    if (!shot) return;
    shots.css = shotCssRef.current;
    shots.steps[i] = shot;
    results[i].shot = shot.kind;
  };

  // Play back every step, timing each one, and hand the finished run up as a
  // report. Steps after a failure are reported as skipped, the way Playwright
  // abandons the rest of a test once one action throws.
  //
  // A data set carrying rows runs the whole list once per row — see
  // ./testrunner/testdata. Iterations are deliberately independent of each
  // other: a row that fails does not stop the rows after it, because the
  // question a table is asked — "which of these twelve inputs does it break
  // on?" — cannot be answered by a run that stops at the first one. Inside an
  // iteration the original rule still holds, and for the opposite reason: once
  // a step has failed the page is no longer where the rest of the recording
  // thinks it is, so continuing only produces failures that say nothing.

  // One iteration. Navigates, walks the steps, and returns their results
  // without writing them anywhere — aggregation belongs to the caller, and
  // keeping it there is what let this become a loop at all.
  const playOnce = async (iter, shots) => {
    setStatus({});
    implicitRef.current = AUTO_WAIT.timeout; // a previous iteration must not leak into this one
    const results = steps.map((st) => ({
      verb: stepVerb[st.action] || st.action,
      label: describeStep(st),
      url: st.url || null,
      status: "skipped",
      durationMs: null,
      holdMs: 0,
      error: null,
      shot: null, // kind of evidence stored for this step, if any
      // The repair, when this step only ran because its locator was healed.
      // Kept per step rather than only counted, because which step healed and
      // what it healed onto is the whole of what a reviewer needs to judge
      // whether the repair was right.
      healed: null,
      // What a REST step's call returned — status, timing and the verdict on
      // each check. Null for every other kind of step. Carried into the report
      // because "it failed" is not a diagnosis for an API call: which check
      // failed, and what came back instead, is the whole of what a reader needs.
      api: null,
    }));

    // One resolver per ITERATION, and this is the line that makes a row table
    // worth having. Within an iteration the memory is what makes a test
    // coherent: a signup form filled with {{$email}} and a confirmation checked
    // for {{$email}} have to agree, and they only do because the value is
    // generated once and remembered here. Across iterations that memory must
    // NOT survive — a fresh resolver per row is what gives row 2 an address row
    // 1 has not already registered, without which a twelve-row signup table
    // fails eleven times on "that email is already in use" and blames the app.
    //
    // Both engines resolve here rather than each doing its own: the remote
    // engine is handed one step at a time over HTTP, so the client is the last
    // place both share. The stored step keeps its {{reference}} — only the copy
    // that executes carries the value.
    const resolver = makeResolver(dataSet, { row: iter.row });
    // resolveStep covers the flat text fields, which for an API step is its URL,
    // header block and body. An assertion comparing against a data set value,
    // and an extraction whose path is parameterised, sit inside arrays it cannot
    // reach — resolveApiStep finishes the job. Both engines go through here, so
    // neither can be given a half-resolved step.
    const resolved = (i) => {
      const st = resolveStep(steps[i], resolver);
      return st && st.action === "api" ? resolveApiStep(st, resolver) : st;
    };

    if (driven) {
      // On mobile the run starts by bringing the app under test to the front;
      // `startUrl` is a package name there, and the first step's `url` is too.
      await sessionRef.current
        .goto(runFrom || resolved(0)?.url || (mobile ? mobileApp : startUrl))
        .catch(() => {});
    } else {
      await gotoUrl(runFrom || resolved(0)?.url || startUrl);
    }
    await sleep(300);
    for (let i = 0; i < steps.length; i++) {
      setStatus((p) => ({ ...p, [i]: "running" }));
      const t0 = Date.now();
      try {
        // The implicit-wait budget lives with whichever engine is executing, so
        // tell the server to reset its own at the start of every iteration.
        const meta = driven
          ? await runStepRemote(resolved(i), { resetImplicit: i === 0 })
          : await runStep(resolved(i));
        // The explicit hold is reported separately — folding 30s of deliberate
        // waiting into the step time would bury how long the app actually took.
        results[i].holdMs = (meta && meta.holdMs) || 0;
        // A step that only completed because its locator was repaired is not
        // the same fact as one that simply passed, so it is recorded apart
        // rather than folded silently into the green count.
        results[i].healed = (meta && meta.healed) || null;
        // What a REST step saw, kept for the report: status, timings and the
        // per-assertion verdicts. Null for every other kind of step.
        results[i].api = (meta && meta.api) || null;
        // Anything it pulled out of the response joins the data namespace, so a
        // later {{token}} resolves to the one this call just returned. Done
        // here rather than inside either engine because the resolver is the
        // client's, and the remote engine only ever sees one step at a time.
        if (meta && meta.api && meta.api.extracted) {
          Object.keys(meta.api.extracted).forEach((k) => resolver.learn(k, meta.api.extracted[k]));
        }
        results[i].status = "passed";
        results[i].durationMs = Date.now() - t0 - results[i].holdMs;
        // `a<idx>` alongside the existing `e<idx>`: the response an API step
        // saw, so the step's own panel can show what it got back without
        // re-sending the request.
        setStatus((p) => ({ ...p, [i]: "passed", [`a${i}`]: results[i].api }));
      } catch (err) {
        results[i].status = "failed";
        results[i].durationMs = Date.now() - t0;
        results[i].error = err.message;
        // The response behind a failed REST assertion, whichever engine sent it.
        results[i].api = err.api || null;
        setStatus((p) => ({ ...p, [i]: "failed", [`e${i}`]: err.message, [`a${i}`]: results[i].api }));
        // The only step that gets photographed. A passing step's picture is
        // looked at approximately never, and shooting all of them costs a
        // round-trip per step on the remote engine and megabytes per run in
        // storage. The page as it stood when a step *failed* is the single most
        // useful thing in the report, and it is gone the moment this closes —
        // so it is captured here, before breaking out of the loop.
        //
        // Once per run, not once per iteration: twenty rows failing the same
        // way would otherwise be twenty pictures of the same page, and the
        // evidence store is budgeted at one picture per run. The first failure
        // is the one worth keeping, so a later iteration finding the store
        // already occupied leaves it alone.
        if (!Object.keys(shots.steps).length) {
          await keepShot(shots, results, i);
          shots.iteration = iter.index;
        }
        break;
      }
      // Purely so the run is watchable — the real waiting is done by
      // waitForSettled inside the step, not by a hopeful fixed pause.
      if (paceMs) await sleep(paceMs);
    }
    return results;
  };

  const play = async () => {
    if (playing) return;
    // Checked once for the whole run rather than per iteration: the session
    // does not come and go between rows, and a table of twenty would otherwise
    // print the same complaint twenty times.
    if (driven && !sessionRef.current) {
      setRemoteErr(
        mobile
          ? "the device session is not ready yet — give it a moment"
          : "the browser session is not ready yet — give it a moment",
      );
      return;
    }
    setPlaying(true);
    shotCssRef.current = null;
    const startedAt = Date.now();
    // Evidence is collected apart from the report and stored apart from it: the
    // report goes to localStorage on every run and is read on every render,
    // which is exactly what a pile of screenshots must not be part of. At most
    // one entry ends up in here — see the note in playOnce.
    const shots = { css: null, steps: {} };
    const iterations = iterationsOf(dataSet);
    const passes = [];

    for (let k = 0; k < iterations.length; k++) {
      const iter = iterations[k];
      // Only announced when there is more than one, so an ordinary single-pass
      // run's header stays exactly what it was before rows existed.
      setIterNow(iterations.length > 1 ? iter : null);
      // eslint-disable-next-line no-await-in-loop
      const results = await playOnce(iter, shots);
      passes.push({
        index: iter.index,
        label: iter.label,
        status: results.some((r) => r.status === "failed") ? "failed" : "passed",
        // wall-clock minus the deliberate pauses between steps, so the number
        // reflects the app's real response time rather than the player's pacing
        durationMs: results.reduce((n, r) => n + (r.durationMs || 0), 0),
        steps: results,
      });
    }

    setIterNow(null);
    setPlaying(false);

    // Repairs go up as a batch once the run is over, never mid-run: a heal is
    // only worth keeping if the step it rescued went on to do something, and
    // writing to the recording while it is being replayed would edit the very
    // list the loop above is walking.
    //
    // One repair per step, however many iterations found it. The same rotted
    // locator healing onto the same replacement on every row is one edit to the
    // recording, and sending twelve would have the last one win anyway — after
    // eleven redundant writes to the store.
    const heals = [];
    passes.forEach((pass) =>
      pass.steps.forEach((r, i) => {
        if (r.healed && !heals.some((h) => h.index === i)) heals.push({ index: i, ...r.healed });
      }),
    );
    if (heals.length && onHeal && initialTest) onHeal(initialTest.id, heals);

    if (onRunComplete && initialTest) {
      const report = {
        // Names the run so its evidence can be found again. Test id plus start
        // time, rather than a random string, so it stays the same if this report
        // is ever rebuilt and cannot collide across tests.
        id: `${initialTest.id}-${startedAt}`,
        testName: initialTest.name,
        startedAt,
        durationMs: passes.reduce((n, pass) => n + pass.durationMs, 0),
        // One red row makes the run red. A data-driven run that passed eleven
        // of twelve is a failing run — the twelfth input is a bug someone has
        // to look at, and a green verdict is how it goes unlooked-at.
        status: passes.some((pass) => pass.status === "failed") ? "failed" : "passed",
        // How many locators this run had to repair. A green run with repairs
        // in it is a different fact from a green run without, and the count is
        // what makes that visible from the history strip rather than only from
        // opening the run and reading down it.
        healed: heals.length,
        // Where it ran. With three engines available, "it failed" is only half
        // an answer — the same test passing in Chromium and failing in WebKit is
        // the finding, and a history of reports that does not say which browser
        // each one used cannot show it. Reports written before this say nothing,
        // which is why every reader treats the field as optional.
        browser: driven ? sessionRef.current?.browser || browser : "",
      };
      // The two shapes are exclusive, and that is a storage decision rather
      // than a stylistic one. Twenty reports are kept per test inside a ~5MB
      // origin quota, so a twelve-row table writing its steps twice — once
      // under `steps` for the old readers and once under `iterations` — would
      // halve how much history fits. A single-iteration run therefore writes
      // exactly the shape it has always written, and only a table writes the
      // new one; Report reads whichever it finds.
      if (passes.length > 1) {
        report.iterations = passes;
        // Which set produced these rows. A report read next month is otherwise
        // a list of labels with nothing saying what they varied.
        report.dataSet = dataSet ? dataSet.name : null;
        // Which iteration the screenshot belongs to, so it is shown against the
        // row that actually failed rather than whichever row is on screen.
        report.shotIteration = shots.iteration == null ? null : shots.iteration;
      } else {
        report.steps = passes[0].steps;
      }
      setLastRun(report);
      onRunComplete(initialTest.id, report, shots);
    }
  };

  // Scheduled runs open this modal and drive it themselves. The scheduler owns
  // closing it — onAutoDone fires whether the run passed or blew up, so a
  // failing test can never wedge the queue with a modal nobody closes.
  useEffect(() => {
    if (!autoPlay) return undefined;
    let cancelled = false;
    (async () => {
      await sleep(800); // let the iframe reach its start URL first
      // A real browser takes seconds to launch; play() refuses to start without one.
      if (driven) await waitFor(() => sessionRef.current, 60000, 250);
      if (cancelled) return;
      try {
        await play();
      } catch (err) {
        console.warn("[TestRunner] scheduled run failed:", err);
      }
      if (!cancelled && onAutoDone) onAutoDone();
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoPlay]);

  const undo = () => setSteps((prev) => prev.slice(0, -1));
  const clearAll = () => setSteps([]);

  // ---- step editing ----
  const removeStep = (i) => {
    setSteps((prev) => prev.filter((_, k) => k !== i));
    setEditIdx(null);
  };
  const moveStep = (i, dir) =>
    setSteps((prev) => {
      const j = i + dir;
      if (j < 0 || j >= prev.length) return prev;
      const next = [...prev];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  const patchStep = (i, patch) =>
    setSteps((prev) => prev.map((s, k) => (k === i ? { ...s, ...patch } : s)));

  // Insert a synthetic step directly after the one being edited, or at the end
  // when nothing is selected — so it lands where you were just looking.
  const insertStep = (step) =>
    setSteps((prev) => {
      const at = editIdx !== null ? editIdx + 1 : prev.length;
      const next = [...prev];
      // `url` means two different things depending on the step, and only one of
      // them is the page the recorder happens to be on.
      //
      // For every UI step it is "where this runs", stamped from the frame so
      // playback can return there first. For a REST step it is the request
      // target the author typed — stamping over it would silently replace
      // /api/plans with whatever page the recorder was showing, and the step
      // would then call the app's own HTML and fail its checks against it.
      //
      // A server-driven engine has no readable frame — its current address is
      // whatever the backend last reported (a URL for the browser engine, the
      // foreground app package for the mobile one).
      next.splice(
        at,
        0,
        step.action === "api" ? step : { ...step, url: (driven ? curUrl : safePath()) || undefined },
      );
      return next;
    });
  // Reachable from the frame's long-lived listeners; see hoverPickRef.
  insertRef.current = insertStep;

  // Seeds the recording with one API step when the new-test dialog's "API"
  // choice opened it — see NewTestDialog. Guarded by a ref rather than
  // `steps.length === 0` alone: inserting sets steps to length 1, which would
  // otherwise fail that check on the very next render and never fire again,
  // but also never actually re-run since `initialApiOnly` doesn't change —
  // the ref is what keeps a StrictMode double-invoke from inserting twice.
  const apiSeededRef = useRef(false);
  useEffect(() => {
    if (apiSeededRef.current) return;
    if (!initialApiOnly || mode !== "record" || steps.length > 0) return;
    apiSeededRef.current = true;
    insertStep(
      normalizeApi({
        method: "GET",
        url: "/api/",
        headersText: "Accept: application/json",
        asserts: [{ type: "status", op: "eq", expected: 200 }],
      }),
    );
    setEditIdx(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialApiOnly, mode]);

  // The remote engine's pick. A screenshot cannot be inspected here, so the
  // backend is asked what is at that point and answers with the same locator
  // bundle the  pick builds itself — which is what keeps a hover step
  // recorded in one engine replayable in the other.
  const pickHoverTarget = async (x, y) => {
    setHoverPick(false);
    try {
      const hit = await session.pick(x, y);
      if (!hit || !(hit.selectors || []).length) {
        setRemoteErr("nothing identifiable at that point — try clicking the element itself");
        return;
      }
      setRemoteErr(null);
      insertStep({ action: "hover", ...hit });
    } catch (err) {
      setRemoteErr(err.message);
    }
  };

  // Which field a step's editable text lives in — assertions compare `expected`,
  // everything else types/selects a `value`.
  const editField = (st) => {
    if (st.action === "assert") return st.assertType === "exists" ? null : "expected";
    if (st.action === "fill" || st.action === "select") return "value";
    if (st.action === "wait" || st.action === "implicitWait") return "ms";
    if (st.action === "scroll") return "amount";
    return null;
  };
  // ms and amount are numeric; everything else is free text.
  const isNumericField = (f) => f === "ms" || f === "amount";

  // Engines cannot be swapped mid-run or mid-recording: the two hold their own
  // idea of where the page is, and a half-recorded test would end up split
  // across both.
  const engineHint = playing
    ? "Cannot switch engines during playback"
    : recording
      ? "Pause recording before switching engines"
      : ": instant, but this origin only (same-origin policy).\n" +
        "Real browser: Playwright on the backend — any URL, any origin, and\n" +
        "Chromium, Firefox or WebKit rather than only the browser you are in.\n" +
        "Mobile app: Mobilewright driving a native app on a real device or emulator.";

  // Why the mobile engine cannot be used, if it cannot. The backend names the
  // one missing piece — Mobilewright itself, adb, or a device — and
  // each has a different fix, so the reason is passed through rather than
  // flattened into "unavailable".
  const mobileHint =
    mobileCaps && !mobileCaps.available
      ? `Mobile engine unavailable — ${mobileCaps.reason}`
      : playing || recording
        ? "Finish the run or pause recording first — switching device relaunches the session"
        : "Record and replay against a native app. Taps and typing are forwarded to\n" +
          "the device and resolved against its accessibility tree.";

  // Devices adb can currently see. An emulator started while this modal is open
  // shows up on the next capabilities probe rather than needing a reload.
  const mobileDevices = (mobileCaps && mobileCaps.devices) || [];
  // Apps worth offering first: anything installed by the user, then the system
  // apps that make a good first proof (Settings, Calculator).
  const mobileAppChoices = ((mobileCaps && mobileCaps.apps) || []).filter(
    (a) => a.kind === "app" || /settings|calculator|contacts|dialer|clock/i.test(a.name),
  );

  // What the backend says it can launch. Falls back to the three names with
  // nothing marked installed only when capabilities have not answered yet — the
  // buttons then render disabled rather than the row popping into existence a
  // moment later and shifting the header under the pointer.
  const browserChoices =
    caps && caps.browsers && caps.browsers.length
      ? caps.browsers
      : BROWSER_IDS.map((id) => ({
          id,
          name: browserLabel(id),
          engine: "",
          installed: false,
          reason: "checking what is installed…",
        }));
  const missing = browserChoices.filter((b) => !b.installed);
  const browserHint =
    playing || recording
      ? "Finish the run or pause recording first — switching browser relaunches it"
      : "Record and replay in a different rendering engine. Switching relaunches\n" +
        "the page in that browser." +
        (missing.length
          ? `\nNot installed: ${missing.map((b) => b.name).join(", ")} — npx playwright install`
          : "");

  // Same shape whether or not capabilities have answered yet, so the row does
  // not appear a moment later and shift the header under the pointer.
  const deviceChoices =
    caps && caps.devices && caps.devices.length
      ? caps.devices
      : DEVICE_IDS.map((id) => ({ id, name: id, engines: null, viewport: null }));
  const activeDevice = deviceChoices.find((d) => d.id === device);
  const deviceDowngraded =
    activeDevice && activeDevice.engines && !activeDevice.engines.includes(browser);
  const deviceHint =
    playing || recording
      ? "Finish the run or pause recording first — switching device relaunches the page"
      : "Emulate a phone or tablet: viewport, pixel ratio, user agent and touch.\n" +
        "Switching relaunches the page in that device." +
        (deviceDowngraded
          ? `\n⚠ ${activeDevice.name} cannot be emulated on ${browserLabel(browser)} — it will run at that size only.`
          : "");

  const canSave = name.trim() && steps.length > 0;
  // Why Save is unavailable, in the user's terms. A disabled button with no
  // explanation is indistinguishable from a broken one — and both requirements
  // here are easy to miss, since the name box is a bare unlabelled field in the
  // header and steps arrive from the server on the driven engines.
  const saveBlockedReason = canSave
    ? null
    : !name.trim() && !steps.length
      ? "Name this test and record at least one step before saving."
      : !name.trim()
        ? "Name this test in the box at the top before saving."
        : recording
          ? "No steps recorded yet — interact with the app to produce some."
          : "Record at least one step before saving.";
  // An existing test keeps the suite it is already filed under; a new one takes
  // the suite whose "+ Test case" button opened the recorder. Editing must never
  // silently re-file a test, hence the initialTest value winning.
  const save = () => {
    if (!canSave) return;
    // Whatever is still in the box counts. Saving with a typed-but-uncommitted
    // tag silently dropped is the kind of loss you only notice much later.
    const finalTags = [...tags];
    parseTags(tagDraftRef.current).forEach((tag) => {
      if (!finalTags.includes(tag)) finalTags.push(tag);
    });
    onSave({
      id: initialTest?.id || `rec-${Date.now()}`,
      name: name.trim(),
      tags: finalTags,
      steps,
      // On mobile the start "URL" is the app package — the same field, because a
      // mobile screen's address is its foreground app.
      startUrl: mobile ? mobileApp || startUrl : startUrl,
      // Which engine recorded this. Kept because a native recording cannot be
      // exported as Playwright and cannot be replayed in an iframe, so the export
      // and the replay button both need to know without guessing from the steps.
      // Existing tests carry nothing here and are treated as web, which is what
      // they are.
      ...(mobile ? { engine: "mobile", platform: "Android" } : {}),
      suiteId: (initialTest ? initialTest.suiteId : suiteId) || null,
      // The Jira issue a generated test came from, which the recorder does not
      // edit but must not drop: it is what shows the Jira flow next time.
      ...(initialTest && initialTest.jira ? { jira: initialTest.jira } : {}),
    });
  };

  // The Jira flow's view of the last run: the browser by name, as the report
  // and the issue comment show it.
  const jiraRun =
    lastRun && lastRun.browser
      ? { ...lastRun, browser: lastRun.browser === "in-page" ? "In-page" : browserLabel(lastRun.browser) }
      : lastRun;
  const jiraReportHtml = () =>
    jiraRun ? toReportHtml(singleRunReport({ test: draftTest, run: jiraRun, suite: suitePath, browserName: jiraRun.browser })) : null;
  const jiraFilesFor = (reportHtml) =>
    jiraFiles({
      key: initialTest.jira.key,
      test: draftTest,
      startUrl,
      dataSet,
      mobile,
      mobileApp,
      platform: "Android",
      reportHtml,
    });

  return (
    <div
      // Classes only when headed: the phone rules restyle a visible modal,
      // and a headless run's offscreen frame must keep its fixed 1280x800.
      className={headlessChrome ? undefined : "tr-recbackdrop"}
      style={
        headlessChrome
          ? REC.headlessBackdrop
          : maximised
            ? { ...REC.backdrop, padding: 0 } // no inset gutter when maximised
            : REC.backdrop
      }
      onClick={headlessChrome ? undefined : onClose}
    >
      <div
        className={headlessChrome ? undefined : "tr-recmodal"}
        style={
          headlessChrome
            ? REC.headlessPanel
            : maximised
              ? { ...REC.modal, ...REC.modalMax }
              : REC.modal
        }
        onClick={(e) => e.stopPropagation()}
      >
        <div className={`tr-rechead${mode === "record" ? " has-palette" : ""}`} style={REC.head}>
          <span style={{ ...REC.recDot, animation: recording ? "recpulse 1.4s ease-in-out infinite" : "none", background: recording ? "#ef4444" : "var(--tr-muted)" }} />
          {/* Where this test will be filed. Shown because the recorder is the
              one place the choice becomes permanent, and a test saved into the
              wrong suite is tedious to notice from the tree afterwards. */}
          {suitePath && (
            <span style={S.crumbChip} title={`This test case belongs to ${suitePath}`}>
              <LayersIcon size={11} />
              {suitePath}
            </span>
          )}
          <input
            autoFocus={mode === "record"}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Name your test — e.g. Book whitening in London"
            style={REC.nameInput}
          />
          {/* Engine switch.  is instant but confined to this origin;
              the real browser can reach any URL at the cost of a server. */}
          <div style={REC.pace} title={engineHint}>
            {[
              { v: "iframe", label: "", blocked: null },
              {
                v: "remote",
                label: "Real browser",
                // Each engine is unavailable for its own reason, so the button
                // carries that reason rather than a shared "unavailable". The
                // plan is asked first: "not in your plan" is a truer answer
                // than "Playwright is not installed" for someone who could not
                // use it either way.
                blocked:
                  refusal("browsers") || (caps && !caps.available ? caps.reason : null),
              },
              {
                v: "mobile",
                label: "📱 Mobile app",
                blocked:
                  refusal("android") ||
                  (mobileCaps && !mobileCaps.available ? mobileCaps.reason : null),
              },
            ].map((o) => {
              const off = playing || recording || !!o.blocked;
              return (
                <button
                  key={o.v}
                  disabled={off}
                  onClick={() => setEngine(o.v)}
                  title={o.blocked || engineHint}
                  style={{
                    ...REC.paceBtn,
                    ...(engine === o.v ? REC.paceBtnActive : {}),
                    opacity: off ? 0.45 : 1,
                  }}
                >
                  {o.label}
                </button>
              );
            })}
          </div>
          {/* Which device, and which app on it. Mobile only — the browser
              engines have no hardware to choose between. */}
          {mobile && (
            <div style={REC.pace} title={mobileHint}>
              {mobileDevices.length === 0 ? (
                <span style={{ fontSize: 11, color: "var(--tr-muted)", padding: "0 6px" }}>
                  no device attached
                </span>
              ) : (
                mobileDevices.map((d) => (
                  <button
                    key={d.udid}
                    disabled={playing || recording}
                    onClick={() => setMobileUdid(d.udid)}
                    title={`${d.model || d.udid} (${d.udid})`}
                    style={{
                      ...REC.paceBtn,
                      ...(mobileUdid === d.udid ? REC.paceBtnActive : {}),
                      opacity: playing || recording ? 0.45 : 1,
                    }}
                  >
                    📱 {d.model || d.udid}
                  </button>
                ))
              )}
              {/* The app under test. A package name is long and easy to mistype,
                  so it is chosen from what is actually installed. */}
              <select
                value={mobileApp}
                disabled={playing || recording || !mobileDevices.length}
                onChange={(e) => setMobileApp(e.target.value)}
                title="Which app to record against. Read from the device with adb."
                style={{
                  ...REC.paceBtn,
                  maxWidth: 210,
                  opacity: playing || recording ? 0.45 : 1,
                }}
              >
                <option value="">choose an app…</option>
                {mobileAppChoices.map((a) => (
                  <option key={a.name} value={a.name}>
                    {a.label && a.label !== a.name ? a.label : appLabel(a.name)} — {a.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          {/* Which real browser. Only shown for the remote engine, because the
               one is whichever browser you are already sitting in and
              cannot be anything else. */}
          {remote && (
            <div style={REC.pace} title={browserHint}>
              {browserChoices.map((b) => {
                const Glyph = browserIconFor(b.id);
                return (
                  <button
                    key={b.id}
                    disabled={playing || recording || !b.installed}
                    onClick={() => onBrowser && onBrowser(b.id)}
                    style={{
                      ...REC.paceBtn,
                      ...S.btnIcon,
                      gap: 5,
                      ...(browser === b.id ? REC.paceBtnActive : {}),
                      opacity: playing || recording || !b.installed ? 0.45 : 1,
                    }}
                    title={
                      b.installed
                        ? `${b.name} — ${b.engine}${playing || recording ? " (finish first — switching relaunches the browser)" : ""}`
                        : b.reason
                    }
                  >
                    <Glyph size={12} /> {b.name}
                  </button>
                );
              })}
            </div>
          )}
          {/* Which device to emulate. Remote only, for the same reason as the
              browser row: the  engine is the window you are sitting in,
              and resizing it would not give touch or a mobile user agent. */}
          {remote && (
            <div style={REC.pace} title={deviceHint}>
              {deviceChoices.map((d) => {
                const downgraded = !d.engines || !d.engines.includes(browser);
                return (
                  <button
                    key={d.id}
                    disabled={playing || recording}
                    onClick={() => onDevice && onDevice(d.id)}
                    style={{
                      ...REC.paceBtn,
                      ...S.btnIcon,
                      gap: 5,
                      ...(device === d.id ? REC.paceBtnActive : {}),
                      opacity: playing || recording ? 0.45 : 1,
                    }}
                    title={
                      d.viewport
                        ? `${d.name} — ${d.viewport.width}×${d.viewport.height}` +
                          (downgraded
                            ? `\nNot emulatable on ${browserLabel(browser)}: runs at this size without touch or a mobile user agent.`
                            : "\nFull emulation: viewport, pixel ratio, user agent and touch.")
                        : d.name
                    }
                  >
                    {d.id === "desktop" ? "🖥" : d.id === "ipad" ? "📔" : "📱"} {d.name}
                    {downgraded ? " ⚠" : ""}
                  </button>
                );
              })}
            </div>
          )}
          {mode === "record" ? (
            <>
              <button
                style={{
                  ...S.btn,
                  background: assertMode ? "#a78bfa" : "var(--tr-border)",
                  color: assertMode ? "#1e1b4b" : "var(--tr-text-2)",
                  border: "1px solid #334155",
                }}
                onClick={() => setAssertMode((a) => !a)}
                title="Assert mode: click an element to check its text/value"
              >
                🎯 Assert{assertMode ? " ON" : ""}
              </button>
              <button
                style={{ ...S.btn, ...(recording ? S.btnStop : S.btnRun) }}
                onClick={() => setRecording((r) => !r)}
              >
                {recording ? "⏸ Pause" : "⏺ Record"}
              </button>
            </>
          ) : (
            <>
              <div style={REC.pace} title="Pause between steps — affects watchability only, not reliability">
                {[
                  { v: 0, label: "Fast" },
                  { v: 1, label: "Normal" },
                  { v: 2, label: "Slow" },
                ].map((o) => (
                  <button
                    key={o.v}
                    disabled={playing}
                    onClick={() => setPace(o.v)}
                    style={{ ...REC.paceBtn, ...(pace === o.v ? REC.paceBtnActive : {}) }}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
              <button
                style={{ ...S.btn, ...(playing ? S.btnStop : S.btnRun) }}
                onClick={play}
                disabled={playing || steps.length === 0}
              >
                {playing ? "▶ Playing…" : "▶ Play"}
              </button>
            </>
          )}
          <button style={{ ...S.btn, ...S.btnGhost }} onClick={onClose}>
            ✕
          </button>
        </div>

        {/* Tags. Its own row rather than squeezed into the head: the head is
            already at capacity, and a tag list has no fixed width. Only while
            authoring — replay has nothing to change about them. */}
        {mode === "record" && (
          <div style={REC.tagBar}>
            <span style={REC.tagBarLabel}>TAGS</span>
            <TagEditor
              tags={tags}
              onChange={setTags}
              draftRef={tagDraftRef}
              // Already inside a bar with its own padding, so no top margin, and
              // it takes the slack so the hint sits at the far end.
              style={{ marginTop: 0, flex: "1 1 auto" }}
            />
            <span className="tr-taghint" style={REC.tagHint}>
              space, comma or Enter separates · used by <code>--grep</code> in the exported spec
            </span>
          </div>
        )}

        <div className="tr-recbody" style={REC.body}>
          {/* Headless: the frame stays mounted and full-size, just parked
              offscreen. Everything inside keeps a real bounding box, so the
              actionability and stability checks behave exactly as when headed. */}
          <div
            className={headlessChrome ? undefined : "tr-recframe"}
            style={headlessChrome ? REC.frameWrapHidden : REC.frameWrap}
          >
            <div style={REC.hintBar}>
              {remoteErr ? (
                <span style={{ color: "var(--tr-rec)", fontWeight: 700, whiteSpace: "pre-wrap" }}>
                  ⚠ {remoteErr}
                </span>
              ) : hoverPick ? (
                // Ahead of every other hint: the frame is not behaving normally
                // right now — the next click is captured instead of performed —
                // and that has to be the thing the bar says.
                <span style={{ color: "var(--tr-pick)", fontWeight: 700 }}>
                  🖐 Hover — click the element to hover over (Esc to cancel)
                </span>
              ) : driven && remoteBusy ? (
                <span style={{ color: "var(--tr-info)", fontWeight: 700 }}>
                  {mobile
                    ? "⏳ Opening a session on the device…"
                    : "⏳ Launching a real browser on the backend…"}
                </span>
              ) : mobile && !session ? (
                <span style={{ color: "var(--tr-warn)", fontWeight: 700 }}>
                  📱 Choose an app above to start recording against it
                </span>
              ) : mobile ? (
                <span style={{ color: "var(--tr-accent)", fontWeight: 700 }}>
                  {recording && assertMode
                    ? "🎯 Assert mode — tap an element in the live view to check it"
                    : recording
                      ? `⏺ Recording on ${session.deviceName} — tap and type in the live view below`
                      : playing
                        ? `▶ Replaying on ${session.deviceName}…`
                        : `📱 ${curUrl || mobileApp} on ${session.deviceName}`}
                </span>
              ) : remote ? (
                <span style={{ color: "var(--tr-accent)", fontWeight: 700 }}>
                  {recording && assertMode
                    ? "🎯 Assert mode — click an element in the live view"
                    : recording
                      ? `⏺ Recording in ${browserLabel(browser)} — click and type in the live view below`
                      : playing
                        ? `▶ Replaying in ${browserLabel(browser)}…`
                        : `🖥 ${browserLabel(browser)} — any URL works here, cross-origin included`}
                </span>
              ) : crossOrigin ? (
                // Reached only when the hand-off could not happen — normally an
                // off-origin address switches engines before the frame is asked
                // to load it at all.
                <span style={{ color: "var(--tr-rec)", fontWeight: 700, display: "flex", alignItems: "center", gap: 8 }}>
                  ⚠ Off-origin page — the  engine cannot read this frame.
                  <button
                    type="button"
                    disabled={recording || playing || !!refusal("browsers") || (caps && !caps.available)}
                    onClick={() => setEngine("remote")}
                    title={refusal("browsers") || engineHint}
                    style={{ ...REC.paletteBtn, flex: "0 0 auto", color: "var(--tr-accent)", borderColor: "color-mix(in srgb, var(--tr-accent) 34%, transparent)" }}
                  >
                    🖥 Use a real browser
                  </button>
                </span>
              ) : recording && assertMode ? (
                <span style={{ color: "var(--tr-nav)", fontWeight: 700 }}>🎯 Assert mode — click an element to check its text/value</span>
              ) : recording ? (
                <span style={{ color: "var(--tr-rec)", fontWeight: 700 }}>⏺ Recording — interact with the page below</span>
              ) : hold ? (
                <span style={{ color: "var(--tr-warn)", fontWeight: 700 }}>
                  ⏳ Holding {hold.secondsLeft}s after “{hold.why}” before the next step…
                </span>
              ) : playing ? (
                <span style={{ color: "var(--tr-info)", fontWeight: 700 }}>▶ Replaying your steps…</span>
              ) : mode === "record" && initialTest ? (
                <span>
                  Editing — reorder, delete or retype step values on the right; press{" "}
                  <b style={{ color: "var(--tr-rec)" }}>⏺ Record</b> to append new ones.
                </span>
              ) : (
                <span>Interact with the real app; your clicks &amp; typing become steps.</span>
              )}
              <span style={{ flex: 1 }} />
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  goToAddr();
                }}
                style={REC.addrBar}
                title={
                  mobile
                    ? "The app under test. A mobile screen has no URL — its address is the foreground package, e.g. com.android.settings. Press Enter or hit Go to bring it to the front."
                    : "Load any address: a route (/Customer_home), a host (google.com, localhost:5173) or a full https:// URL. Press Enter or hit Go."
                }
              >
                <span style={{ color: "var(--tr-muted)", fontSize: 11 }}>{mobile ? "📦" : "🌐"}</span>
                <input
                  value={addr}
                  onChange={(e) => setAddr(e.target.value)}
                  onFocus={() => {
                    addrFocusRef.current = true;
                  }}
                  onBlur={() => {
                    addrFocusRef.current = false;
                  }}
                  placeholder={
                    mobile ? "com.android.settings" : "/Customer_home  or  https://example.com"
                  }
                  spellCheck={false}
                  disabled={playing}
                  style={{ ...REC.addrInput, opacity: playing ? 0.5 : 1 }}
                />
                <button
                  type="submit"
                  disabled={playing}
                  style={{ ...REC.addrGo, opacity: playing ? 0.5 : 1, cursor: playing ? "not-allowed" : "pointer" }}
                >
                  Go
                </button>
              </form>
            </div>
            {/* The iframe stays mounted in remote mode — hidden, not unmounted —
                so switching engines back does not reload the app from scratch. */}
            {/* src is omitted rather than set to "" when there is no address:
                an empty src makes the browser load the current document into
                the frame, which would show the recorder inside itself. */}
            <iframe
              ref={iframeRef}
              {...(startUrl ? { src: startUrl } : {})}
              title="app under test"
              // Hidden (still mounted) until a page is chosen, so the empty-state
              // message has the whole pane instead of sharing it with a blank
              // white frame; the first Go loads it, and its load event reveals it.
              style={driven || !startUrl ? { ...REC.iframe, display: "none" } : REC.iframe}
            />
            {!driven && !startUrl && (
              <div style={REC.blankStart}>
                <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 6 }}>
                  Choose a page to record against
                </div>
                <div style={{ fontSize: 13, opacity: 0.75, maxWidth: 420, lineHeight: 1.6 }}>
                  Type an address above and press <b>Go</b>. Whichever page you
                  open first becomes this test’s starting point.
                </div>
              </div>
            )}
            {driven && session && (
              <RemotePane
                session={session}
                paused={headlessChrome}
                interactive={!playing}
                onError={setRemoteErr}
                onPick={hoverPick ? pickHoverTarget : null}
                // A device reports its own screen size; the browser engine's is
                // fixed. Getting this wrong sends every tap to the wrong place.
                viewport={mobile ? session.viewport : undefined}
                keyInput={mobile ? mobileKeyInputFor : keyInputFor}
                device={mobile}
                waitingLabel={
                  mobile
                    ? "waiting for the first frame from the device…"
                    : "waiting for the first frame from the real browser…"
                }
              />
            )}
          </div>

          <div className="tr-recside" style={REC.side}>
            {initialTest && initialTest.jira && (
              <JiraFlow
                issue={initialTest.jira}
                test={draftTest}
                run={jiraRun}
                playing={playing}
                onRun={play}
                reportHtml={jiraReportHtml}
                files={jiraFilesFor}
              />
            )}
            <div style={REC.sideHead}>
              {/* Steps or the code they generate. A toggle rather than a second
                  panel: both answer "what does this test do", and showing them
                  side by side in 330px would make neither readable. */}
              <span style={REC.viewTabs}>
                <button
                  style={{ ...REC.viewTab, ...(sideView === "steps" ? REC.viewTabOn : {}) }}
                  onClick={() => setSideView("steps")}
                  aria-pressed={sideView === "steps"}
                >
                  {mode === "record" ? "⏺ RECORDED" : "▶ STEPS"}
                </button>
                <button
                  style={{ ...REC.viewTab, ...(sideView === "code" ? REC.viewTabOn : {}) }}
                  onClick={() => setSideView("code")}
                  aria-pressed={sideView === "code"}
                  title="The test these steps generate, as a Page Object Model — rewritten as you record"
                >
                  {"</> CODE"}
                </button>
              </span>
              {/* Which data set these steps resolve against, named here because
                  the same recording behaves differently under a different set
                  and there is otherwise nothing on screen that says which one is
                  live. Silent when no step refers to any data. */}
              {dataAudit.referenced.length > 0 && (
                <span style={{ color: "var(--tr-muted)", display: "inline-flex", alignItems: "center", gap: 4 }}>
                  <DatabaseIcon size={10} /> {dataSet ? dataSet.name : "no data set"}
                  {/* How many times ▶ Play will walk this list. Said before the
                      run rather than discovered halfway through it, because
                      pressing play on a twelve-row table is a materially
                      different act from pressing it on a single-pass test. */}
                  {rowCount > 1 && (
                    <span style={S.iterPill} title={`This set has ${rowCount} enabled rows — the test runs once per row`}>
                      ×{rowCount}
                    </span>
                  )}
                </span>
              )}
              {/* Which row is on screen, while a table is running. The steps
                  list below resets to grey at the start of every iteration, so
                  without this the run looks like it keeps starting over. */}
              {iterNow && (
                <span style={{ ...S.iterPill, borderColor: "var(--tr-accent)", color: "var(--tr-accent)" }}>
                  row {iterNow.index + 1}/{iterNow.total} · {iterNow.label}
                </span>
              )}
              <span style={{ color: "var(--tr-muted)" }}>{steps.length} step{steps.length === 1 ? "" : "s"}</span>
            </div>
            {/* Said before the run, not discovered during it. An unresolved
                reference is typed into the field verbatim, so the failure it
                causes is the app rejecting "{{email}}" as an address — which
                reads as a bug in the app rather than a gap in the data. */}
            {dataAudit.missing.length > 0 && (
              <div style={S.dataWarn}>
                <DatabaseIcon size={12} />
                <span>
                  {dataAudit.missing.map((k) => `{{${k}}}`).join(", ")} has no value in{" "}
                  {dataSet ? `"${dataSet.name}"` : "any data set"} — steps using it will type the
                  reference itself.
                </span>
              </div>
            )}
            {/* Web tests only: the planner, generator and healer read web pages. */}
            {!mobile && sideView === "steps" && (
              <RecorderAgentBar
                mode={mode}
                steps={steps}
                status={status}
                name={name}
                startUrl={runFrom || startUrl}
                playing={playing}
                onPlay={play}
                // Old statuses point at the old indices; a new step list starts unrun.
                onSetSteps={(next) => {
                  setSteps(next);
                  setStatus({});
                }}
                onHealed={(next, note) => initialTest && onAiHeal && onAiHeal(initialTest.id, next, note)}
                describeStep={describeStep}
              />
            )}
            {/* The generated test, rebuilt on every change to the steps. Shown
                in place of the step list rather than beside it: the panel is
                330px wide, and code squeezed into half of that is code nobody
                reads. */}
            {sideView === "code" ? (
              <div style={REC.codePane}>
                {!generated ? (
                  <div style={REC.emptyHint}>
                    Record a step and the test appears here, rewritten as you go.
                  </div>
                ) : (
                  <>
                    <div style={REC.codeBar}>
                      <span>{mobile ? "Mobilewright · screen objects" : "Playwright · page objects"}</span>
                      <span style={{ flex: 1 }} />
                      <CopyButton text={generated.bundle} label="Copy all" title="Copy every file as one runnable spec" />
                    </div>
                    <div style={REC.codeFiles} role="tablist" aria-label="Generated files">
                      {generated.files.map((f) => {
                        const on = f.path === openFile.path;
                        return (
                          <button
                            key={f.path}
                            type="button"
                            role="tab"
                            aria-selected={on}
                            onClick={() => setCodeFile(f.path)}
                            style={{ ...REC.codeFile, ...(on ? REC.codeFileOn : {}) }}
                            title={f.kind === "spec" ? "The spec: calls page-object methods only" : "Page object: holds the locators"}
                          >
                            <span style={{ color: f.kind === "spec" ? "#38bdf8" : "#a78bfa" }}>
                              {f.kind === "spec" ? "▶" : "◆"}
                            </span>{" "}
                            {f.path}
                          </button>
                        );
                      })}
                    </div>
                    <div style={REC.codeBar}>
                      <span style={{ fontFamily: mono, textTransform: "none", letterSpacing: 0 }}>{openFile.path}</span>
                      <span style={{ flex: 1 }} />
                      <CopyButton text={openFile.source} title={`Copy ${openFile.path}`} />
                    </div>
                    {/* Not editable. What is authoritative is the recording —
                        edit the code and the next step recorded would overwrite
                        it, which is a worse surprise than not offering it. */}
                    <pre style={REC.codeBody}>{openFile.source}</pre>
                  </>
                )}
              </div>
            ) : (
            <div style={REC.stepsList}>
              {steps.length === 0 ? (
                <div style={REC.emptyHint}>
                  {mode === "record"
                    ? "Click and type in the page — steps appear here."
                    : "This test has no steps."}
                </div>
              ) : (
                steps.map((st, i) => {
                  const stt = status[i];
                  const field = editField(st);
                  const editing = editIdx === i;
                  return (
                    <div key={i}>
                      <div
                        style={{
                          ...REC.recStep,
                          background: editing
                            ? "color-mix(in srgb, var(--tr-info) 10%, transparent)"
                            : stt === "running"
                              ? "color-mix(in srgb, var(--tr-info) 8%, transparent)"
                              : "transparent",
                        }}
                      >
                        {mode === "replay" ? (
                          <StatusIcon status={stt || "idle"} />
                        ) : (
                          <span style={REC.recNum}>{String(i + 1).padStart(2, "0")}</span>
                        )}
                        <span style={{ ...REC.recTag, color: ACTION_COLORS[stepVerb[st.action]] || "var(--tr-soft)" }}>
                          {stepVerb[st.action] || st.action}
                        </span>
                        <span
                          onClick={() => setEditIdx(editing ? null : i)}
                          title={st.pw ? `Click to edit this step · ${st.pw}` : "Click to edit this step"}
                          style={{
                            color: "var(--tr-text)",
                            fontSize: 12.5,
                            minWidth: 0,
                            flex: 1,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                            cursor: "text",
                            textDecoration: "underline dotted #334155",
                          }}
                        >
                          {describeStep(st)}
                        </span>
                        {mode === "record" && (
                          <span style={REC.stepTools}>
                            <button
                              style={{ ...REC.toolBtn, opacity: i === 0 ? 0.3 : 1 }}
                              disabled={i === 0}
                              onClick={() => moveStep(i, -1)}
                              title="Move up"
                            >
                              ▲
                            </button>
                            <button
                              style={{ ...REC.toolBtn, opacity: i === steps.length - 1 ? 0.3 : 1 }}
                              disabled={i === steps.length - 1}
                              onClick={() => moveStep(i, 1)}
                              title="Move down"
                            >
                              ▼
                            </button>
                            <button
                              style={{ ...REC.toolBtn, color: "var(--tr-rec)" }}
                              onClick={() => removeStep(i)}
                              title="Delete this step"
                            >
                              ✕
                            </button>
                          </span>
                        )}
                      </div>
                      {editing && (
                        <div style={REC.stepEdit}>
                          {/* A REST step carries a method, a header block, a
                              body, its checks and its extractions — more than
                              the single-field editor below can express, so it
                              brings its own panel rather than bending that one. */}
                          {st.action === "api" && (
                            <ApiStepEditor
                              step={st}
                              onChange={(next) => patchStep(i, next)}
                              lastRun={status[`a${i}`] || null}
                            />
                          )}
                          {field && (
                            <>
                              <input
                                autoFocus
                                type={isNumericField(field) ? "number" : "text"}
                                value={st[field] ?? ""}
                                onChange={(e) =>
                                  patchStep(i, {
                                    [field]: isNumericField(field)
                                      ? Number(e.target.value) || 0
                                      : e.target.value,
                                  })
                                }
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" || e.key === "Escape") setEditIdx(null);
                                }}
                                style={REC.editInput}
                              />
                              <div style={REC.editHint}>
                                {field === "expected"
                                  ? "text this step asserts"
                                  : field === "ms"
                                    ? "milliseconds"
                                    : field === "amount"
                                      ? "pixels"
                                      : "value this step enters"}
                              </div>
                              {/* Test data. A literal can be lifted out into a
                                  named value; a reference shows what it will
                                  actually resolve to, because "{{email}}" on its
                                  own tells you nothing about whether the set
                                  still has an email in it. */}
                              {!isNumericField(field) && (
                                <DataFieldTools
                                  text={st[field]}
                                  dataSet={dataSet}
                                  onExtract={() => extractVar(i, field)}
                                  onInsert={(ref) =>
                                    patchStep(i, { [field]: `${st[field] ?? ""}${ref}` })
                                  }
                                />
                              )}
                            </>
                          )}

                          {/* Every step carries the URL it was recorded on;
                              playback goes there first. Editable as a path or a
                              full http(s) address.

                              Not for a REST step: its URL is the request target
                              rather than a page to be on first, and its own
                              panel already owns that field. Two inputs writing
                              one property would fight over it. */}
                          {st.action !== "api" && (
                          <input
                            autoFocus={!field}
                            value={st.action === "navigate" ? st.url ?? "" : st.url ?? ""}
                            placeholder="/DoctorList  or  https://host/path"
                            onChange={(e) => {
                              const raw = e.target.value;
                              // Same-origin absolute → store the path, so the
                              // step keeps matching client-side navigation.
                              let url = raw;
                              try {
                                if (isAbsolute(raw)) {
                                  const u = new URL(raw);
                                  if (u.origin === window.location.origin)
                                    url = u.pathname + u.search;
                                }
                              } catch {
                                /* half-typed URL — keep the raw text */
                              }
                              patchStep(i, st.action === "navigate" ? { url, label: url } : { url });
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === "Escape") setEditIdx(null);
                            }}
                            style={{ ...REC.editInput, marginTop: field ? 6 : 0 }}
                          />
                          )}
                          {st.action !== "api" && (
                          <div style={REC.editHint}>
                            url this step runs on · Enter to close
                          </div>
                          )}
                          {/* The Playwright locator, picked automatically when
                              the step was recorded. Editable: a hand-written one
                              is marked so self-healing never overwrites it, and
                              clearing it hands the step back to auto-picking. */}
                          {(st.selector || st.pw) && st.action !== "api" && (
                            <>
                              <input
                                value={st.pw ?? ""}
                                placeholder="getByRole('button', { name: 'Login' })"
                                aria-label="Playwright locator"
                                onChange={(e) => {
                                  const pw = e.target.value;
                                  patchStep(i, { pw, pwManual: !!pw.trim() });
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" || e.key === "Escape") setEditIdx(null);
                                }}
                                style={{ ...REC.editInput, marginTop: 6, fontFamily: "ui-monospace, Menlo, Consolas, monospace" }}
                              />
                              <div style={{ ...REC.editHint, ...(st.pw && !parsePw(st.pw) ? { color: "var(--tr-warn)" } : {}) }}>
                                {st.pw && !parsePw(st.pw)
                                  ? "⚠ not a locator Playwright understands: use one getByRole/getByLabel/getByPlaceholder/getByText/getByAltText/getByTitle/getByTestId call. The CSS selectors are used until it is fixed."
                                  : st.pwManual
                                    ? "Playwright locator · edited by hand · used first by the real browser and in exported specs"
                                    : st.pw
                                      ? "Playwright locator · picked automatically · used first by the real browser and in exported specs"
                                      : "No Playwright locator could be picked for this element: the CSS selector is used. Type one to add it."}
                              </div>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
            )}
            {mode === "record" && (
              <div style={{ display: "flex", gap: 8, padding: 10, borderTop: "1px solid #1e293b" }}>
                <button onClick={undo} disabled={steps.length === 0} style={{ ...S.btn, ...S.btnGhost, flex: 1 }}>
                  ↶ Undo
                </button>
                <button onClick={clearAll} disabled={steps.length === 0} style={{ ...S.btn, ...S.btnGhost, flex: 1 }}>
                  ↺ Clear
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Docked step palette — always available while editing, so you can drop
            waits and scrolls in without re-recording the flow. */}
        {mode === "record" && (
          <div
            ref={paletteRef}
            className={`tr-palette${paletteFolded ? " is-folded" : ""}`}
            style={{
              ...REC.palette,
              // A dragged palette is positioned from the top-left; the default
              // stays anchored to the corner in right/bottom, so it survives a
              // window resize without any of this being involved.
              ...(palettePos
                ? { left: palettePos.x, top: palettePos.y, right: "auto", bottom: "auto" }
                : null),
            }}
          >
            {/* Brand mark — the palette floats free of the top bar, so it
                carries its own logo to stay recognisable.

                It is also the drag handle. The header rather than the whole
                panel, because every other part of this thing is a control: a
                panel you could drag by its body would insert a scroll step
                whenever a drag started a pixel off.

                The name is fixed here rather than read from useBranding, by
                request: this one label says "Test Architect" whatever the app
                has been renamed to. Every other header still follows the
                branding setting, so the two can disagree — which is the whole
                point of pinning it, and the thing to remember if this palette
                ever needs to track a rename again. */}
            <div
              style={{
                ...REC.paletteBrand,
                cursor: paletteGrab.current ? "grabbing" : "grab",
                // Without this the browser claims the gesture for panning and
                // the drag never reaches these handlers on a touch screen.
                touchAction: "none",
                userSelect: "none",
              }}
              onPointerDown={startPaletteDrag}
              onPointerMove={movePalette}
              onPointerUp={endPaletteDrag}
              onPointerCancel={endPaletteDrag}
              onDoubleClick={resetPalettePos}
              title={
                palettePos
                  ? "Drag to move this panel · double-click to send it back to the corner"
                  : "Drag to move this panel"
              }
            >
              <TestExpressMark size={18} />
              <span style={REC.paletteBrandText}>TEST ARCHITECT</span>
              {/* Says the header is a handle without spending a word on it. */}
              <span style={REC.paletteGrip}>
                <GripIcon size={12} />
              </span>
              {/* Not a drag: the pointer-down stops here so tapping it on a
                  touch screen folds the panel instead of starting a move. */}
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => setPaletteFolded((v) => !v)}
                aria-expanded={!paletteFolded}
                aria-label={paletteFolded ? "Show the step palette" : "Fold the step palette"}
                title={paletteFolded ? "Show insert-step tools" : "Fold to the title bar"}
                style={{ marginLeft: 4, border: "none", background: "transparent", color: "var(--tr-text-2)", cursor: "pointer", fontSize: 12, padding: "0 4px", lineHeight: 1 }}
              >
                {paletteFolded ? "▴" : "▾"}
              </button>
            </div>
            <div style={REC.paletteHead}>
              <span>INSERT STEP</span>
              <span style={{ color: "var(--tr-info)", fontWeight: 600 }}>
                {editIdx !== null ? `after #${String(editIdx + 1).padStart(2, "0")}` : "at end"}
              </span>
            </div>
            <div style={REC.paletteRow}>
              <button
                style={{ ...REC.paletteBtn, color: "var(--tr-warn)", borderColor: "color-mix(in srgb, var(--tr-warn) 34%, transparent)" }}
                onClick={() => insertStep({ action: "wait", ms: waitMs })}
                title="Pause for a fixed time, unconditionally"
              >
                ⏸ Explicit wait
              </button>
              <button
                style={{ ...REC.paletteBtn, color: "var(--tr-nav)", borderColor: "color-mix(in srgb, var(--tr-nav) 34%, transparent)" }}
                onClick={() => insertStep({ action: "implicitWait", ms: waitMs })}
                title="Change how long every later step waits for its element"
              >
                ⏳ Implicit wait
              </button>
            </div>
            <div style={REC.paletteRow}>
              {/* A REST call alongside the UI steps rather than in a suite of
                  its own: the reason to want one here is almost always to set
                  up or verify something the clicks cannot reach — sign in, seed
                  a record, assert the row really landed. Inserted with a status
                  check already on it, because a call nobody asserts on is not
                  yet a test. */}
              <button
                style={{
                  ...REC.paletteBtn,
                  color: "var(--tr-ok)",
                  borderColor: "color-mix(in srgb, var(--tr-ok) 34%, transparent)",
                  opacity: refusal("apitesting") ? 0.4 : 1,
                }}
                disabled={!!refusal("apitesting")}
                onClick={() =>
                  insertStep(
                    normalizeApi({
                      method: "GET",
                      url: "/api/",
                      headersText: "Accept: application/json",
                      asserts: [{ type: "status", op: "eq", expected: 200 }],
                    }),
                  )
                }
                title={refusal("apitesting") || "Send a REST call and assert on its response"}
              >
                ⇄ API request
              </button>
            </div>
            <div style={REC.paletteRow}>
              <button
                style={{ ...REC.paletteBtn, color: "var(--tr-move)", borderColor: "color-mix(in srgb, var(--tr-move) 34%, transparent)" }}
                onClick={() => insertStep({ action: "scroll", direction: "up", amount: scrollPx })}
              >
                ↑ Scroll up
              </button>
              <button
                style={{ ...REC.paletteBtn, color: "var(--tr-move)", borderColor: "color-mix(in srgb, var(--tr-move) 34%, transparent)" }}
                onClick={() => insertStep({ action: "scroll", direction: "down", amount: scrollPx })}
              >
                ↓ Scroll down
              </button>
            </div>
            <div style={REC.paletteRow}>
              <button
                style={{ ...REC.paletteBtn, color: "var(--tr-nav)", borderColor: "color-mix(in srgb, var(--tr-nav) 34%, transparent)" }}
                onClick={() => insertStep({ action: "reload" })}
                title="Reload the current page — proves what was just saved really persisted, rather than only living in React state"
              >
                ⟳ Refresh
              </button>
              <button
                style={{
                  ...REC.paletteBtn,
                  color: hoverPick ? "#1f0a17" : "var(--tr-pick)",
                  background: hoverPick ? "#f9a8d4" : REC.paletteBtn.background,
                  borderColor: "color-mix(in srgb, var(--tr-pick) 34%, transparent)",
                }}
                onClick={() => setHoverPick((p) => !p)}
                title={
                  hoverPick
                    ? "Click the element to hover over — or press this again to cancel"
                    : "Mouse hover: click this, then click the element in the page that has to be hovered (a menu that reveals a submenu, a row that reveals its buttons)"
                }
              >
                {hoverPick ? "◎ Pick target…" : "🖐 Mouse hover"}
              </button>
            </div>
            <div style={REC.paletteRow}>
              <label style={REC.paletteLabel}>
                wait
                <input
                  type="number"
                  min={0}
                  step={500}
                  value={waitMs}
                  onChange={(e) => setWaitMs(Number(e.target.value) || 0)}
                  style={REC.paletteInput}
                />
                ms
              </label>
              <label style={REC.paletteLabel}>
                scroll
                <input
                  type="number"
                  min={50}
                  step={100}
                  value={scrollPx}
                  onChange={(e) => setScrollPx(Number(e.target.value) || 0)}
                  style={REC.paletteInput}
                />
                px
              </label>
            </div>
          </div>
        )}

        <div style={REC.foot}>
          {/* What stands between here and a saved test takes precedence over any
              tip — it is the thing the user is stuck on. */}
          {mode === "record" && saveBlockedReason ? (
            <span style={{ fontSize: 12, color: "var(--tr-warn)", fontWeight: 700 }}>
              ⚠ {saveBlockedReason}
            </span>
          ) : (
            <span style={{ fontSize: 12, color: "var(--tr-dim)" }}>
              {mode === "record"
                ? mobile
                  ? "Tip: tap and type in the live view above — the device's own window is not recorded."
                  : "Tip: if you see the login page, sign in inside the frame first."
                : "Playback drives the real page in the frame above."}
            </span>
          )}
          <div style={{ display: "flex", gap: 8 }}>
            <button style={{ ...S.btn, ...S.btnGhost }} onClick={onClose}>
              Close
            </button>
            {mode === "record" && (
              <button
                style={{ ...S.btn, ...S.btnRun, opacity: canSave ? 1 : 0.4 }}
                disabled={!canSave}
                onClick={save}
                title={saveBlockedReason || (initialTest ? "Save your changes" : "Save this test")}
              >
                {initialTest ? "✓ Save changes" : "✓ Save test"}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ---- action → color used for the step's action tag ----------------------
const ACTION_COLORS = {
  goto: "#a78bfa",
  fill: "var(--tr-info)",
  select: "var(--tr-info)",
  click: "#f472b6",
  check: "#f472b6",
  upload: "#fbbf24",
  expect: "var(--tr-pass)",
  wait: "#fbbf24",
  timeout: "#a78bfa",
  scroll: "#22d3ee",
  reload: "#a78bfa",
  // A shade off click's pink: hovering is the same pointer aimed at the same
  // kind of target, so it should read as a relative of click, not a new family.
  hover: "#f9a8d4",
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export default function TestRunner() {
  // Who is recording. Tolerates being mounted outside the provider — the same
  // allowance UserMenu makes — in which case tests are simply saved unowned.
  const user = (useAuth() || {}).user || null;
  const branding = useBranding();
  const navigate = useNavigate();
  const [recorded, setRecorded] = useState(loadRecorded);
  const [projects, setProjects] = useState(loadProjects);
  // Faces for the owner stamps. Re-read on the storage event, which is how the
  // registration screen announces a change — so a photo added there appears
  // here without a reload.
  const [ownerDir, setOwnerDir] = useState(loadOwnerDirectory);
  const [collapsed, setCollapsed] = useState(() => new Set()); // ids of folded projects/suites
  const [pages, setPages] = useState({}); // container id -> page of test cases on show
  const [drag, setDrag] = useState(null); // the row currently in flight
  const [dropAt, setDropAt] = useState(null); // { id, pos: before|after|into }
  const [recorder, setRecorder] = useState(null); // { mode, test, suiteId } | null
  // The "web or mobile?" step that precedes a new recording. Held separately
  // from `recorder` because until it is answered there is nothing to record
  // against — a mobile test needs a device and an installed app first.
  const [newTest, setNewTest] = useState(null); // { suiteId } | null
  const [selectedId, setSelectedId] = useState(() => loadRecorded()[0]?.id || null);
  // Which main view the left nav has on show. The dashboard is the landing
  // view; the explorer is the Project › Suite tree beside the selected test.
  // A shared plan link (/TestRunner?plan=<id>) opens Test Plans on that plan.
  // Read once and then dropped from the URL, so a reload or coming back to
  // Test Plans later lands on the list, not the linked plan again.
  const [linkedPlanId, setLinkedPlanId] = useState(() => new URLSearchParams(window.location.search).get("plan"));
  const [view, setView] = useState(() => (linkedPlanId ? "plans" : "dashboard")); // dashboard | explorer | results | cases | plans | sources | mapping | coverage | defects | files | git | reports
  // The filter Results opens with: set by a dashboard tile, cleared by every
  // other way in, so the side nav never reopens a filter nobody asked for.
  const [resultsPreset, setResultsPreset] = useState({});
  const openResults = (preset = {}) => {
    setResultsPreset(preset);
    setView("results");
  };
  // Lifted out of UserMenu so the nav's Settings link can open the same modal.
  // false when closed, otherwise the section to open on ("account" for Profile).
  const [settingsOpen, setSettingsOpen] = useState(false);
  // Which AI writes, plans and heals tests, for the side nav. Re-read when
  // Settings closes: that is where a key is connected or changed.
  const [llm, setLlm] = useState(null);
  useEffect(() => {
    if (settingsOpen) return undefined;
    let live = true;
    getLlmInfo()
      .then((d) => live && setLlm(d))
      .catch(() => live && setLlm(null));
    return () => {
      live = false;
    };
  }, [settingsOpen, user]);
  const [runs, setRuns] = useState(loadRuns); // testId -> playback reports, newest first
  const [runIdx, setRunIdx] = useState(0); // which run of the selected test is on show
  const [notice, setNotice] = useState(null); // storage / import-export feedback
  const [schedules, setSchedules] = useState(loadSchedules);
  const [headless, setHeadless] = useState(loadHeadless);
  const [selfHeal, setSelfHeal] = useState(loadSelfHeal);
  const [parallel, setParallel] = useState(loadParallel); // generated pipelines only
  const [browser, setBrowser] = useState(loadBrowser); // real-browser engine only
  const [device, setDevice] = useState(loadDevice); // real-browser engine only
  const [queue, setQueue] = useState([]); // test ids waiting to run in a suite pass
  // The suite pass `queue` belongs to: { id, label, size, source }. Stamped on
  // each report the pass produces, so the dashboard can show the pass as one
  // execution. Kept after the queue drains, because the last test is still
  // running then; the next pass replaces it.
  const [batch, setBatch] = useState(null);
  // `themeChoice` is what the settings control shows selected -- possibly
  // "auto" -- and `theme` is what the runner paints.
  const { choice: themeChoice, theme, setTheme: applyTheme } = useAppTheme();
  const [railOpen, setRailOpen] = useState(loadRailOpen); // projects rail expanded?
  // The phone-width action drawer. Unused on a wide screen, where the actions
  // sit in the top bar and the toggle is hidden by CSS.
  const [navOpen, setNavOpen] = useState(false);
  // Whether the selected test's details are expanded. Only a phone can
  // collapse them (the toggle and the rule that hides them are both inside the
  // phone media query); there the stacked detail pane is long, and folding it
  // away is how you get back to the tree without scrolling past every step.
  const [detailOpen, setDetailOpen] = useState(true);
  // Picking a test is asking to see it, so a new selection always opens.
  useEffect(() => setDetailOpen(true), [selectedId]);

  const [testData, setTestData] = useState(loadTestData);
  const [dataOpen, setDataOpen] = useState(false); // the test data editor
  const [cicdOpen, setCicdOpen] = useState(false); // the CI pipeline generator
  const [perfOpen, setPerfOpen] = useState(false); // the performance-testing panel (k6)
  // The engines in Settings → Skills and their versions: New Test shows which
  // one each kind of test runs on, and every run records the one it used.
  const engines = useLoaded(getEngines);

  // How many tests are red as of their last run. On the Reports button itself,
  // because a badge you have to open a modal to see is a badge that tells you
  // nothing — the point is noticing without looking.
  const failingCount = useMemo(
    () => recorded.filter((t) => lastRun(runs[t.id] || [])?.status === "failed").length,
    [recorded, runs],
  );
  // What the signed-in account's plan does not include. Held here and passed
  // down rather than each control importing the check for itself: the plan is
  // one fact about one session, and a control that asked its own question
  // could be told something different from the control beside it.
  const refusal = useCallback((capability) => refusalFor(user, capability), [user]);

  // index.js fetches the catalogue once, at the very first load of the whole
  // app -- a tab left open across a plan edit in Super Admin goes on reading
  // whatever it fetched then. Re-fetching on mount here means opening (or
  // returning to) the recorder is enough to pick up a capability an
  // administrator just added, without asking anyone to reload the page.
  const [, forceRefusalRecompute] = useState(0);
  useEffect(() => {
    let alive = true;
    refreshPlans().then(() => {
      if (alive) forceRefusalRecompute((n) => n + 1);
    });
    return () => {
      alive = false;
    };
  }, []);

  // Whether this account is an organisation rather than a person. Drawn from
  // the plan's own kind rather than from a capability: "can hold seats" and
  // "is a company" are different facts, and only one of them belongs in a
  // header.
  const corporate = planKind(planOfUser(user)) === "corporate" && can(user, "team");
  const [teamOpen, setTeamOpen] = useState(false);

  const [, setTick] = useState(0); // bumped on a timer purely to refresh countdowns
  const importRef = useRef(null);

  // Every write starts from what is stored, not from this render's `schedules`.
  // A copy held in a closure (a run that finishes long after it started) or in
  // another tab is stale, and writing it back whole re-enabled a schedule the
  // tester had just turned off.
  const updateSchedules = (change) => {
    const next = change(loadSchedules());
    persistSchedules(next);
    setSchedules(next);
  };

  // Another tab changed the schedules: adopt them, so its Off is not undone by
  // this tab's next tick.
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === SCHEDULES_KEY) setSchedules(loadSchedules());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  // Preferences are settable from two places now — the top-bar toggles and the
  // settings modal — so persisting them lives here rather than in either
  // caller. One route in means the two can never disagree about what was saved.
  const applyRailOpen = (next) => {
    persistRailOpen(next);
    setRailOpen(next);
  };
  const applyHeadless = (next) => {
    persistHeadless(next);
    setHeadless(next);
  };
  const applySelfHeal = (next) => {
    persistSelfHeal(next);
    setSelfHeal(next);
  };
  const applyParallel = (next) => {
    persistParallel(next);
    setParallel(next);
  };
  const applyBrowser = (next) => {
    persistBrowser(next);
    setBrowser(next);
  };
  const applyDevice = (next) => {
    persistDevice(next);
    setDevice(next);
  };

  // ---- test data ---------------------------------------------------------
  // One route in, like saveProjects: the editor, the per-test picker and the
  // recorder's "use test data" button all change the same store, and a second
  // write path is how two of them end up disagreeing about what was saved.
  const saveTestData = (next) => {
    setNotice(persistTestData(next));
    setTestData(next);
  };

  // The set the selected test will actually resolve against — its pinned one, or
  // the live one.
  const dataSetFor = (test) => setFor(testData, test || {});

  // Define (or overwrite) a value in the set a test runs against, and answer with
  // the key it ended up under. Called from the recorder when a literal is lifted
  // out of a step, which is why it has to cope with there being no set at all
  // yet: the first value anyone names is also the moment the first set is needed,
  // and making them stop to create one first would be a pointless detour.
  const defineVar = (rawKey, value) => {
    const key = normKey(rawKey);
    if (!key) return null;
    const sets = testData.sets.length
      ? testData.sets
      : [{ id: `ds-${Date.now()}`, name: "Default", vars: [] }];
    const targetId = setFor({ ...testData, sets }, {})?.id || sets[0].id;
    const next = {
      sets: sets.map((s) => {
        if (s.id !== targetId) return s;
        const vars = varsOf(s);
        const at = vars.findIndex((v) => v.key === key);
        // Reusing a name is how two steps come to share one value, so an
        // existing key is updated rather than duplicated — and its secret flag
        // survives, because re-recording a password field must not unmask it.
        const row = { key, value: String(value == null ? "" : value) };
        return {
          ...s,
          vars: at >= 0 ? vars.map((v, i) => (i === at ? { ...v, ...row } : v)) : [...vars, row],
        };
      }),
      activeId: testData.activeId || targetId,
    };
    saveTestData(next);
    return key;
  };

  // Which set a test pins, or null for "whatever is live".
  const pinDataSet = (testId, setId) => {
    const next = recorded.map((t) => (t.id === testId ? { ...t, dataSetId: setId || null } : t));
    setNotice(persistRecorded(next));
    setRecorded(next);
  };

  const setSchedule = (testId, presetId) => {
    const preset = SCHEDULE_PRESETS.find((p) => p.id === presetId);
    if (!preset || preset.id === "off") {
      // Kept as a disabled entry rather than deleted. A deleted key is one this
      // browser has never seen as far as dbSync is concerned, so a copy still
      // enabled in another browser was pulled back in on the next load — Off
      // that turned itself back on. A key held locally is never overwritten.
      updateSchedules((all) => ({ ...all, [testId]: { ...(all[testId] || {}), enabled: false, nextRunAt: null } }));
      return;
    }
    updateSchedules((all) => {
      const sched = {
        mode: preset.mode,
        minutes: preset.minutes,
        time: all[testId]?.time || preset.time,
        enabled: true,
      };
      return { ...all, [testId]: { ...sched, nextRunAt: computeNextRun(sched) } };
    });
  };

  const setScheduleTime = (testId, time) =>
    updateSchedules((all) => {
      const sched = { ...(all[testId] || {}), mode: "daily", time, enabled: true };
      return { ...all, [testId]: { ...sched, nextRunAt: computeNextRun(sched) } };
    });

  // Pushes an enabled schedule's next window on from now. A no-op for one
  // turned off meanwhile, so a run finishing late cannot switch it back on.
  const rearmSchedule = (testId) =>
    updateSchedules((all) =>
      all[testId]?.enabled ? { ...all, [testId]: { ...all[testId], nextRunAt: computeNextRun(all[testId]) } } : all,
    );

  // Drive the countdown text once a minute without touching stored state.
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 30_000);
    return () => clearInterval(id);
  }, []);

  // Pick up a profile picture edited in another tab. Cheap — it only re-reads a
  // list this browser already holds, and only when something wrote to storage.
  useEffect(() => {
    const reload = () => setOwnerDir(loadOwnerDirectory());
    window.addEventListener("storage", reload);
    return () => window.removeEventListener("storage", reload);
  }, []);

  /**
   * The directory record for a test's owner, for drawing their face.
   *
   * Falls back to a stand-in carrying only the name, which is all AvatarFace
   * needs to draw initials — so an owner this browser has never heard of still
   * gets a monogram rather than a blank circle.
   */
  const ownerUser = (owner) =>
    (owner && owner.email && ownerDir.get(String(owner.email).trim().toLowerCase())) || {
      name: (owner && owner.name) || "",
    };

  // Looking at a different test means looking at its latest run, not at
  // whatever position in history the previous test happened to be showing.
  useEffect(() => setRunIdx(0), [selectedId]);

  // ---- the Project › Suite › Test case tree ------------------------------
  const saveProjects = (next) => {
    setNotice(persistProjects(next));
    setProjects(next);
  };

  const toggleFold = (id) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  // Where every suite sits, by suite id. Also the membership test used
  // everywhere else: a suiteId this map doesn't know is a dangling reference,
  // and its test is treated as unfiled.
  const suiteIndex = useMemo(() => {
    const map = new Map();
    projects.forEach((p) => p.suites.forEach((s) => map.set(s.id, { project: p, suite: s })));
    return map;
  }, [projects]);

  const suitePathOf = (suiteId) => {
    const at = suiteIndex.get(suiteId);
    return at ? `${at.project.name} › ${at.suite.name}` : null;
  };

  /** Where a new test in this suite starts: its project's URL, or "" when it has none. */
  const projectUrlOf = (suiteId) => {
    const at = suiteIndex.get(suiteId);
    return (at && at.project.url) || "";
  };

  // Memoised so the dashboard's per-suite figures are not recounted on every render.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const suiteNameOf = useCallback((suiteId) => suitePathOf(suiteId) || "Unfiled", [suiteIndex]);

  const testsInSuite = (suiteId) => recorded.filter((t) => t.suiteId === suiteId);
  const testsInProject = (p) => p.suites.flatMap((s) => testsInSuite(s.id));
  const isUnfiled = (t) => !t.suiteId || !suiteIndex.has(t.suiteId);
  const unfiled = recorded.filter(isUnfiled);

  // ---- paging the test cases inside a container --------------------------
  // Which page each suite (and Unfiled) is showing. Absent means the first
  // page, which is the overwhelmingly common case — so a fresh session stores
  // nothing, and this is deliberately not persisted: it is where you happen to
  // be looking right now, not a setting.
  const pageCount = (n) => Math.max(1, Math.ceil(n / TESTS_PER_PAGE));
  // Clamped on read rather than corrected on write. Deleting the last test on
  // the last page, or dragging one to another suite, changes the count without
  // going anywhere near this state — correcting it at every such site is how
  // you end up with a container stuck on an empty page.
  const pageOf = (id, total) => Math.min(pages[id] || 0, pageCount(total) - 1);
  const setPage = (id, n) => setPages((prev) => ({ ...prev, [id]: Math.max(0, n) }));

  // Turn to the page a given test is on. A recording that has just been saved
  // or moved must not land silently on a page nobody is looking at — from the
  // rail that is indistinguishable from it having been lost.
  const revealTest = (list, test) => {
    const containerId = isUnfiled(test) ? UNFILED_ID : test.suiteId;
    const siblings = list.filter((t) =>
      containerId === UNFILED_ID ? isUnfiled(t) : t.suiteId === containerId,
    );
    const idx = siblings.findIndex((t) => t.id === test.id);
    if (idx >= 0) setPage(containerId, Math.floor(idx / TESTS_PER_PAGE));
  };

  // The project being created ({ project: null }) or edited, while its
  // dialog is open.
  const [projectDialog, setProjectDialog] = useState(null);
  const addProject = () => setProjectDialog({ project: null });
  const renameProject = (project) => setProjectDialog({ project });
  const saveProjectFields = ({ name, url }) => {
    const editing = projectDialog && projectDialog.project;
    saveProjects(
      editing
        ? projects.map((p) => (p.id === editing.id ? { ...p, name, url } : p))
        : [...projects, { id: `proj-${Date.now()}`, name, url, suites: [] }],
    );
    setProjectDialog(null);
  };

  // Deleting a suite never deletes recordings — they are the expensive thing
  // here, and a suite is cheap to recreate. The tests fall back to Unfiled,
  // where they can be filed somewhere else. Deleting a *project* is the
  // deliberate exception: it takes its tests down with it.
  const unfileTests = (suiteIds) => {
    const dropped = new Set(suiteIds);
    if (!recorded.some((t) => dropped.has(t.suiteId))) return;
    const next = recorded.map((t) => (dropped.has(t.suiteId) ? { ...t, suiteId: null } : t));
    persistRecorded(next);
    setRecorded(next);
  };

  // Deletes the whole subtree: the project, its suites, and every test case
  // filed under them along with that test's run history and screenshots.
  // None of it is recoverable, so the confirm spells out the test count.
  const deleteProject = (project) => {
    const doomed = testsInProject(project);
    const warning = doomed.length
      ? `\n\nIts ${doomed.length} test case${doomed.length === 1 ? "" : "s"} will be deleted too, ` +
        `along with their run history. This cannot be undone.`
      : "";
    if (!window.confirm(`Delete project "${project.name}" and its ${project.suites.length} suite(s)?${warning}`))
      return;
    deleteRecordedTests(doomed.map((t) => t.id));
    saveProjects(projects.filter((p) => p.id !== project.id));
  };

  const addSuite = (project) => {
    const name = (window.prompt(`Name the new suite in "${project.name}" — e.g. Booking`) || "").trim();
    if (!name) return;
    const suite = { id: `suite-${Date.now()}`, name };
    saveProjects(projects.map((p) => (p.id === project.id ? { ...p, suites: [...p.suites, suite] } : p)));
    // A suite you just made is a suite you want to see into.
    setCollapsed((prev) => {
      const next = new Set(prev);
      next.delete(project.id);
      return next;
    });
  };

  // The two suite edits, shared by Test Explorer's tree and the Test Cases
  // folder list (a folder is a suite), so both rename and delete the same way.
  const setSuiteName = (suiteId, name) =>
    saveProjects(
      projects.map((p) => ({ ...p, suites: p.suites.map((s) => (s.id === suiteId ? { ...s, name } : s)) })),
    );
  // The suite's recorded tests are kept, moved to Unfiled, never deleted with it.
  // Takes a list and writes once: calling a single-suite version in a loop
  // would have each call save from the same stale `projects`, so only the last
  // deletion would survive.
  const removeSuites = (suiteIds) => {
    const gone = new Set(suiteIds);
    if (!gone.size) return;
    unfileTests(suiteIds);
    saveProjects(projects.map((p) => ({ ...p, suites: p.suites.filter((s) => !gone.has(s.id)) })));
  };

  const renameSuite = (project, suite) => {
    const name = (window.prompt("Rename suite", suite.name) || "").trim();
    if (!name || name === suite.name) return;
    setSuiteName(suite.id, name);
  };

  const deleteSuite = (project, suite) => {
    const count = testsInSuite(suite.id).length;
    const warning = count
      ? `\n\nIts ${count} test case${count === 1 ? "" : "s"} will be kept and moved to Unfiled.`
      : "";
    if (!window.confirm(`Delete suite "${suite.name}"?${warning}`)) return;
    removeSuites([suite.id]);
  };

  // File (or re-file) an existing recording, landing it at the bottom of the
  // destination. This is how tests recorded before there were projects get into
  // one, and where a drop on a suite header (rather than between two rows) ends
  // up — bottom is where the eye looks for something just dropped onto a group.
  const fileTest = (testId, suiteId) => {
    const moved = recorded.find((t) => t.id === testId);
    if (!moved) return;
    const list = recorded.filter((t) => t.id !== testId);
    const inDest = (t) => (suiteId ? t.suiteId === suiteId : !t.suiteId || !suiteIndex.has(t.suiteId));
    let at = list.length;
    for (let i = list.length - 1; i >= 0; i--) {
      if (inDest(list[i])) {
        at = i + 1;
        break;
      }
    }
    const filed = { ...moved, suiteId: suiteId || null };
    list.splice(at, 0, filed);
    setNotice(persistRecorded(list));
    setRecorded(list);
    // It lands at the bottom of the destination, which on a paged suite is a
    // page you are almost certainly not on.
    revealTest(list, filed);
  };

  // Dropping a test case on a project. A project has no test cases of its own,
  // so it lands in the project's last suite — the bottom of the project, which
  // is where everything else in this tree appends to. A project with no suites
  // yet gets one, because the alternative is refusing a drop whose intent is
  // not in any doubt.
  const fileTestInProject = (testId, projectId) => {
    const project = projects.find((p) => p.id === projectId);
    if (!project) return;
    if (project.suites.length) {
      fileTest(testId, project.suites[project.suites.length - 1].id);
      return;
    }
    const suite = { id: `suite-${Date.now()}`, name: "General" };
    saveProjects(projects.map((p) => (p.id === projectId ? { ...p, suites: [suite] } : p)));
    fileTest(testId, suite.id);
    // Creating a container the user did not ask for is worth one line of
    // explanation, so it does not look like the tree invented a suite by itself.
    setNotice(`Added a "General" suite to ${project.name} — a project holds suites, not test cases.`);
  };

  // Drop between two test cases: take the target's position, and its suite with
  // it. Order within a suite is just the order of `recorded`, since the tree
  // renders each suite by filtering that one list.
  const reorderTest = (testId, targetId, pos) => {
    const moved = recorded.find((t) => t.id === testId);
    const target = recorded.find((t) => t.id === targetId);
    if (!moved || !target) return;
    const list = recorded.filter((t) => t.id !== testId);
    const idx = list.findIndex((t) => t.id === targetId);
    if (idx < 0) return;
    list.splice(pos === "after" ? idx + 1 : idx, 0, { ...moved, suiteId: target.suiteId || null });
    setNotice(persistRecorded(list));
    setRecorded(list);
  };

  // Move a suite within its project, or into another one. Its test cases need
  // no touching — they point at the suite, and the suite is what moved.
  const moveSuite = (suiteId, toProjectId, targetSuiteId, pos) => {
    let moved = null;
    const stripped = projects.map((p) => ({
      ...p,
      suites: p.suites.filter((s) => {
        if (s.id !== suiteId) return true;
        moved = s;
        return false;
      }),
    }));
    if (!moved) return;
    saveProjects(
      stripped.map((p) => {
        if (p.id !== toProjectId) return p;
        const suites = [...p.suites];
        const idx = targetSuiteId ? suites.findIndex((s) => s.id === targetSuiteId) : -1;
        suites.splice(idx < 0 ? suites.length : pos === "after" ? idx + 1 : idx, 0, moved);
        return { ...p, suites };
      }),
    );
  };

  const moveProject = (projectId, targetId, pos) => {
    const moved = projects.find((p) => p.id === projectId);
    if (!moved) return;
    const list = projects.filter((p) => p.id !== projectId);
    const idx = list.findIndex((p) => p.id === targetId);
    list.splice(idx < 0 ? list.length : pos === "after" ? idx + 1 : idx, 0, moved);
    saveProjects(list);
  };

  // Run a set of tests through the existing suite queue, in listed order, as
  // one batch named `label`. A test may carry `runFrom`, an address this run
  // starts at instead of its own (a test case's URL); the saved test is not changed.
  const runTests = (tests, label, source = "Manual") => {
    if (!tests.length || recorder || queue.length) return;
    setBatch({ id: `batch-${Date.now()}`, label, size: tests.length, source });
    setQueue(tests.map((t) => ({ id: t.id, runFrom: t.runFrom || null })));
  };

  // ---- dragging rows around the tree --------------------------------------
  // Native HTML5 drag and drop rather than a library: three levels and a
  // handful of rules do not justify the dependency. What is in flight lives in
  // `drag` rather than in dataTransfer, because dataTransfer is deliberately
  // unreadable during dragover — and dragover is exactly where a target has to
  // decide whether it will accept the drop.
  //
  // Rows describe themselves to these handlers as a target descriptor:
  //   { kind: "project" | "suite" | "test" | "unfiled", id, projectId? }

  // What would happen if the thing in flight were dropped here — or null for
  // "this is not a target", which is what makes the cursor show "no drop".
  const dropRule = (target) => {
    if (!drag || drag.id === target.id) return null;
    if (drag.kind === "test") {
      if (target.kind === "test") return "reorder";
      // Including a project: it holds suites rather than test cases, but
      // dropping one on it plainly means "put it in here", and refusing was
      // indistinguishable from the feature being broken. See fileTestInProject.
      return "into";
    }
    if (drag.kind === "suite") {
      if (target.kind === "suite") return "reorder";
      if (target.kind === "project") return "into";
      return null;
    }
    if (drag.kind === "project") return target.kind === "project" ? "reorder" : null;
    return null;
  };

  // Above or below the midline decides which side of the target it lands on.
  const edgeOf = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    return e.clientY - r.top < r.height / 2 ? "before" : "after";
  };

  // Spring-loaded folders: hover a folded project or suite for a moment while
  // dragging and it opens, so a drop deep in the tree doesn't need a separate
  // click to get there first.
  const spring = useRef({ id: null, timer: null });
  const cancelSpring = () => {
    clearTimeout(spring.current.timer);
    spring.current = { id: null, timer: null };
  };
  const springOpen = (id) => {
    if (spring.current.id === id || !collapsed.has(id)) return;
    clearTimeout(spring.current.timer);
    spring.current = {
      id,
      timer: setTimeout(() => {
        setCollapsed((prev) => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
      }, 550),
    };
  };
  useEffect(() => () => clearTimeout(spring.current.timer), []);

  const startDrag = (item) => (e) => {
    // Rows are siblings, not ancestors of one another, but the buttons and
    // labels inside them are — without this a drag begun on a row's ✎ would
    // report the button as the source.
    e.stopPropagation();
    e.dataTransfer.effectAllowed = "move";
    // Some browsers refuse to start a drag with an empty payload.
    e.dataTransfer.setData("text/plain", item.id);
    setDrag(item);
  };

  const endDrag = () => {
    cancelSpring();
    setDrag(null);
    setDropAt(null);
  };

  const overRow = (target) => (e) => {
    if (!drag) return;
    if (target.kind === "project" || target.kind === "suite") springOpen(target.id);
    const rule = dropRule(target);
    // No preventDefault means no drop here, which is how the cursor learns to
    // say so.
    if (!rule) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = "move";
    setDropAt({ id: target.id, pos: rule === "into" ? "into" : edgeOf(e) });
  };

  const dropOn = (target) => (e) => {
    const rule = dropRule(target);
    const moving = drag;
    const pos = rule === "into" ? "into" : dropAt && dropAt.id === target.id ? dropAt.pos : edgeOf(e);
    endDrag();
    if (!rule || !moving) return;
    e.preventDefault();
    e.stopPropagation();
    if (moving.kind === "test") {
      if (target.kind === "test") reorderTest(moving.id, target.id, pos);
      else if (target.kind === "project") fileTestInProject(moving.id, target.id);
      else fileTest(moving.id, target.kind === "unfiled" ? null : target.id);
    } else if (moving.kind === "suite") {
      if (target.kind === "suite") moveSuite(moving.id, target.projectId, target.id, pos);
      else moveSuite(moving.id, target.id, null, "after");
    } else if (moving.kind === "project") {
      moveProject(moving.id, target.id, pos);
    }
  };

  // Everything a draggable row needs, so the three row types cannot drift out
  // of step with each other.
  const rowDnd = (target) => ({
    draggable: true,
    onDragStart: startDrag(target),
    onDragEnd: endDrag,
    onDragOver: overRow(target),
    onDrop: dropOn(target),
  });

  // The insertion line, or the outline of the group being dropped into. An
  // inset shadow rather than a border: it cannot shift the row it marks.
  const dropStyle = (id) => {
    if (!dropAt || dropAt.id !== id) return null;
    if (dropAt.pos === "into") return { boxShadow: "inset 0 0 0 2px var(--tr-accent)", borderRadius: 9 };
    return dropAt.pos === "before"
      ? { boxShadow: "inset 0 2px 0 0 var(--tr-accent)" }
      : { boxShadow: "inset 0 -2px 0 0 var(--tr-accent)" };
  };

  const dragStyle = (id) => (drag && drag.id === id ? S.dragging : null);

  // The scheduler. Only ever launches one run at a time, and never while the
  // recorder is already open — a scheduled run must not interrupt you mid-edit.
  useEffect(() => {
    const id = setInterval(() => {
      if (recorder || queue.length) return; // already busy
      if (!can(user, "schedule")) return; // not on this plan — see ./plans
      const now = Date.now();

      // Suite schedule wins: it enqueues every test and re-arms immediately, so
      // the next window is measured from the start of the run, not the end.
      const all = schedules[ALL_TESTS_ID];
      if (all?.enabled && all.nextRunAt && all.nextRunAt <= now && recorded.length) {
        runTests(recorded, "All tests", "Scheduled");
        rearmSchedule(ALL_TESTS_ID);
        return;
      }

      const dueId = Object.keys(schedules).find(
        (tid) =>
          tid !== ALL_TESTS_ID &&
          schedules[tid]?.enabled &&
          schedules[tid].nextRunAt &&
          schedules[tid].nextRunAt <= now &&
          recorded.some((t) => t.id === tid),
      );
      if (!dueId) return;
      const test = recorded.find((t) => t.id === dueId);
      setRecorder({ mode: "replay", test, autoPlay: true });
    }, 10_000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schedules, recorder, recorded, queue]);

  // Drain the suite queue one test at a time. Kept separate from the tick so a
  // long suite isn't at the mercy of the 10s interval between tests.
  useEffect(() => {
    if (recorder || !queue.length) return;
    const [next, ...rest] = queue;
    const test = recorded.find((t) => t.id === next.id);
    setQueue(rest);
    if (test) setRecorder({ mode: "replay", test, runFrom: next.runFrom, autoPlay: true, queued: true });
  }, [queue, recorder, recorded]);

  // A scheduled run finished: close the player, and re-arm — but only for a run
  // that fired from this test's own schedule. A test swept up in a suite pass
  // hasn't consumed its own window, so pushing it back would silently starve it.
  const finishScheduledRun = (testId, queued) => {
    if (!queued) rearmSchedule(testId);
    setRecorder(null);
  };

  // Closing the player by hand abandons the rest of the suite pass — otherwise
  // it would reopen a moment later and look broken.
  const closeRecorder = () => {
    setQueue([]);
    setRecorder(null);
  };

  // Recorded tests live in this origin's localStorage, so they vanish if the
  // dev server comes back on a different port or the profile is cleared.
  // Exporting writes them to a file that outlives all of that.
  // Exports carry the Project › Suite tree alongside the tests, so a list moved
  // to another origin arrives organised rather than as a flat pile. Older
  // exports are a bare array; importTests still reads those.
  // v3 adds `data`. A test referring to {{email}} is not portable without the
  // set that gives it a value, so the two travel together — an export that
  // carried only the steps would import as a workspace full of tests that fail
  // on their first fill.
  const exportTests = () =>
    download(
      JSON.stringify({ version: 3, projects, tests: recorded, data: testData }, null, 2),
      "testrunner-tests.json",
      "application/json",
    );

  // Lift a recording out of the browser so it can run anywhere. The data set goes
  // with it: {{email}} has to become something the runner can evaluate, and only
  // the set knows what.
  //
  // Which runner depends on what recorded it. A native test has no page to goto
  // and no CSS to select with, so it exports as Mobilewright rather than as
  // a Playwright spec that could never run.
  //
  // Exported as a Page Object Model: the locators live on a class per page and
  // the spec names only methods. A flat spec puts every selector inline, so the
  // same button recorded in six tests is six copies of one selector and a repair
  // is six edits that have to be found first.
  //
  // One file rather than the conventional pages/ directory, because a browser
  // download is one file — a POM arriving as four separate downloads, each
  // needing its own click and landing wherever the browser puts it, is worse
  // than one file that compiles. `pom.pages` and `pom.spec` hold the split
  // layout for scripts/review-tests.js, which has a filesystem to write it to.
  const exportSpec = (t) =>
    isMobileTest(t)
      ? download(
          toMobilewrightPom(t, t.startUrl, dataSetFor(t)).bundle,
          mobileSpecName(t.name),
          "text/plain;charset=utf-8",
        )
      : download(
          toPlaywrightPom(t, START_URL, dataSetFor(t)).bundle,
          specName(t.name),
          "text/plain;charset=utf-8",
        );

  // The tests as project files, for Explorer and Git. Generated only while one
  // of those is open: it renders every test through the POM generator, which is
  // wasted work on every keystroke anywhere else.
  const workspaceFiles = useMemo(
    () =>
      view === "files" || view === "git"
        ? buildWorkspaceFiles({ tests: recorded, projects, startUrl: START_URL, dataSetFor: (t) => setFor(testData, t || {}) })
        : [],
    [view, recorded, projects, testData],
  );

  const importTests = async (file) => {
    try {
      const data = JSON.parse(await file.text());
      // v2 is { projects, tests }; a bare array is a pre-hierarchy export.
      const list = Array.isArray(data) ? data : data && data.tests;
      if (!Array.isArray(list)) throw new Error("expected a JSON array of tests, or { projects, tests }");
      // Merge by id so an import tops up the list rather than replacing it.
      const byId = new Map(recorded.map((t) => [t.id, t]));
      list.forEach((t) => t && t.id && byId.set(t.id, t));
      const next = [...byId.values()];
      const err = persistRecorded(next);
      setRecorded(next);

      // Same merge for the tree, so imported tests land in the suites they were
      // exported from. A project already here keeps its name and gains any
      // suites it was missing — nothing local is overwritten.
      const incoming = Array.isArray(data && data.projects) ? data.projects : [];
      let addedSuites = 0;
      if (incoming.length) {
        const byProject = new Map(projects.map((p) => [p.id, { ...p, suites: [...p.suites] }]));
        incoming.forEach((p) => {
          if (!p || !p.id) return;
          const mine = byProject.get(p.id) || { ...p, suites: [] };
          const have = new Set(mine.suites.map((s) => s.id));
          (Array.isArray(p.suites) ? p.suites : []).forEach((s) => {
            if (!s || !s.id || have.has(s.id)) return;
            mine.suites.push(s);
            addedSuites++;
          });
          byProject.set(p.id, mine);
        });
        saveProjects([...byProject.values()]);
      }

      // Test data (v3+). Merged by set id and, within a set, by key — so
      // importing somebody's suite tops up your data rather than replacing it,
      // and a value you have already corrected locally is not undone by theirs.
      // The live set is deliberately not adopted from the file: which set is
      // active is a choice about the machine you are sitting at.
      let addedVars = 0;
      let dataErr = null;
      const incomingData = data && data.data;
      if (incomingData && Array.isArray(incomingData.sets) && incomingData.sets.length) {
        const bySet = new Map(testData.sets.map((s) => [s.id, { ...s, vars: [...varsOf(s)] }]));
        incomingData.sets.forEach((s) => {
          if (!s || !s.id) return;
          const mine = bySet.get(s.id) || { ...s, name: s.name || "Untitled", vars: [] };
          const have = new Set(mine.vars.map((v) => v.key));
          varsOf(s).forEach((v) => {
            const key = normKey(v && v.key);
            if (!key || have.has(key)) return;
            mine.vars.push({ key, value: v.value == null ? "" : String(v.value), secret: !!v.secret });
            have.add(key);
            addedVars++;
          });
          bySet.set(s.id, mine);
        });
        const sets = [...bySet.values()];
        const merged = { sets, activeId: testData.activeId || sets[0].id };
        // Persisted directly rather than through saveTestData: that helper posts
        // its own notice, and the summary below would overwrite it — quietly
        // turning "storage is full" into "Imported 9 tests."
        dataErr = persistTestData(merged);
        setTestData(merged);
      }

      if (!selectedId && next.length) setSelectedId(next[0].id);
      setNotice(
        err ||
          dataErr ||
          `Imported ${list.length} test${list.length === 1 ? "" : "s"}` +
            (addedSuites ? ` and ${addedSuites} suite${addedSuites === 1 ? "" : "s"}` : "") +
            (addedVars ? ` and ${addedVars} test data value${addedVars === 1 ? "" : "s"}` : "") +
            ".",
      );
    } catch (err) {
      setNotice(`Import failed — ${err.message}`);
    }
  };

  // Adopt tests found under some other storage key back into the real one.
  const recoverTests = (tests) => {
    const byId = new Map(recorded.map((t) => [t.id, t]));
    tests.forEach((t, i) => byId.set(t.id || `rec-recovered-${i}`, t));
    const next = [...byId.values()];
    const err = persistRecorded(next);
    setRecorded(next);
    if (next.length) setSelectedId(next[0].id);
    setNotice(err || `Recovered ${tests.length} test${tests.length === 1 ? "" : "s"}.`);
  };

  /**
   * Takes a colleague's recording into this workspace, as a copy.
   *
   * A new id and a new owner, deliberately: the same id would make dbSync push
   * this browser's copy over theirs on the next tick, and the two people would
   * take turns overwriting one test. The suite is dropped for the same reason a
   * copy is not filed automatically — their tree is not this browser's tree.
   *
   * @param {object} test the recording, in full, from the team library.
   */
  const importTeamTest = (test) => {
    const copy = {
      ...test,
      id: `rec-${Date.now()}`,
      name: test.name + " (copy)",
      suiteId: null,
      owner: ownerFrom(user),
      // Where it came from, because a copy with no provenance is a test nobody
      // can ask a question about six months later.
      copiedFrom: { id: test.id, owner: test.owner || null, at: Date.now() },
    };
    const next = [...recorded, copy];
    setNotice(persistRecorded(next));
    setRecorded(next);
    setSelectedId(copy.id);
    revealTest(next, copy);
    setTeamOpen(false);
    setNotice(
      `Copied "${test.name}" from ${(test.owner && (test.owner.name || test.owner.email)) || "your team"} — it is yours to edit now.`,
    );
  };

  const saveRecordedTest = (incoming) => {
    // Ownership is settled here rather than in the recorder, because this is the
    // one function every save goes through. An existing owner always wins: an
    // edit is not a transfer.
    const prior = recorded.find((r) => r.id === incoming.id);
    const t = { ...incoming, owner: ownerOf(prior) || ownerOf(incoming) || ownerFrom(user) };
    // Replace in place. Position in this list is the order the tree shows, and
    // it is now something you can arrange by hand — editing a test must not
    // silently kick it to the bottom of its suite.
    const known = !!prior;
    const next = known ? recorded.map((r) => (r.id === t.id ? t : r)) : [...recorded, t];
    const reason = persistRecorded(next);
    setNotice(reason);
    setRecorded(next);
    setSelectedId(t.id);
    // A recording started from a test case reports back and stays on Test
    // Cases, where its case now shows it as Automated by.
    if (recorder && recorder.onSaved) {
      if (!reason) recorder.onSaved(t);
      setRecorder(null);
      return;
    }
    // A test just saved is what you want to look at, even from the dashboard.
    setView("explorer");
    revealTest(next, t);
    setRecorder(null);
  };
  /**
   * Files tests written elsewhere (Automate with AI on Test Cases), owned by
   * whoever is signed in. Unlike saveRecordedTest it stays on the current view:
   * a batch would otherwise yank you into the Explorer after the first test.
   * Appends to what storage holds, not to `recorded`, because the batch calls
   * this once per test and a list captured when it started would drop the rest.
   * Answers why they could not be saved, or null.
   */
  /**
   * Sets recorded tests' start pages, by test id ({ [id]: startUrl }): a test
   * case's URL is where its test begins, wherever the test is opened from.
   * Mobile tests are left alone (their start is an app package, not a page),
   * and nothing is written when every start page already matches.
   */
  const setTestStartUrls = (byId) => {
    const current = loadRecorded();
    let changed = false;
    const next = current.map((t) => {
      const url = byId[t.id];
      if (url === undefined || t.startUrl === url || isMobileTest(t)) return t;
      changed = true;
      return { ...t, startUrl: url };
    });
    if (!changed) return;
    setNotice(persistRecorded(next));
    setRecorded(next);
  };
  // A test whose id is already filed replaces it in place (a case regenerated
  // from edited steps) and keeps its owner, position and runs; any other is added.
  const addGeneratedTests = (tests) => {
    const current = loadRecorded();
    const byId = new Map(current.map((t) => [t.id, t]));
    const incoming = new Map(tests.map((t) => [t.id, { ...t, owner: ownerOf(byId.get(t.id)) || ownerFrom(user) }]));
    const next = [...current.map((t) => incoming.get(t.id) || t), ...[...incoming.values()].filter((t) => !byId.has(t.id))];
    const reason = persistRecorded(next);
    if (reason) return reason;
    setRecorded(next);
    return null;
  };
  // Tags, changed from the details panel rather than by reopening the recorder.
  // Written straight through — like a schedule, and unlike a step edit: labelling
  // a test is not authoring it, and making someone re-enter the recorder and
  // press Save to add "@smoke" is how tests end up untagged.
  //
  // Owner is deliberately untouched here. Tagging somebody else's test is not
  // taking it over, and saveRecordedTest's rule (an existing owner always wins)
  // would say the same thing.
  // Test case folders are the suites, named "Project › Suite", so a written
  // case and the recorded test that automates it are filed in the same place.
  const caseFolders = useMemo(
    () => projects.flatMap((p) => p.suites.map((st) => ({ id: st.id, name: `${p.name} › ${st.name}`, project: p.name, suite: st.name }))),
    [projects],
  );
  // Import from Qase files cases into folders, and folders are this component's
  // projects, so the project half of the import is done here.
  const qaseFolders = (qaseProject, suites, only) => {
    const { projects: next, folderOf } = upsertQaseFolders(projects, qaseProject, suites, Date.now(), only);
    saveProjects(next);
    return folderOf;
  };
  // Test Cases' "New folder": a suite in an existing project, or in a new one.
  // The same records addProject / addSuite make, so the folder shows in Test
  // Explorer too and recorded tests can be filed beside the cases.
  const createCaseFolder = ({ projectId, projectName, name }) => {
    const now = Date.now();
    const suite = { id: `suite-${now}`, name };
    saveProjects(
      projectId
        ? projects.map((p) => (p.id === projectId ? { ...p, suites: [...p.suites, suite] } : p))
        : [...projects, { id: `proj-${now}`, name: projectName, suites: [suite] }],
    );
    return suite.id;
  };
  // Opens a test in Test Explorer from another view, expanding the tree to it.
  const openTest = (test) => {
    setSelectedId(test.id);
    setView("explorer");
    revealTest(recorded, test);
  };
  // The batch still running, if any: shared by the Dashboard and Results so a
  // pass in progress shows as running in both rather than as stopped.
  const activeBatchId = batch && (queue.length || (recorder && recorder.queued)) ? batch.id : null;
  const setTestTags = (id, tags) => updateTest(id, { tags });
  // Lifecycle status is metadata in the same sense as tags, so it is written
  // straight through the same way.
  const setTestLifecycle = (id, lifecycle) => updateTest(id, { lifecycle });
  const updateTest = (id, patch) => {
    const next = recorded.map((r) => (r.id === id ? { ...r, ...patch } : r));
    setNotice(persistRecorded(next));
    setRecorded(next);
  };
  // Write a run's repaired locators back into the recording. This is the auto
  // in auto-fix: the next run finds the element by a verified selector again
  // instead of limping through the same escalation every time, and the run
  // after that is a normal green run rather than a repair.
  //
  // The old selectors are kept behind the new ones rather than thrown away. A
  // repair is a well-founded guess, not a certainty, and markup that comes back
  // — a reverted deploy, a flag flipped off — then matches again on its own.
  //
  // Written straight through, like a schedule and unlike a step edit: the run
  // that produced it has already finished, and asking someone to confirm a
  // repair they cannot see the page for is a dialog nobody can answer.
  /**
   * Replaces a test's steps with an accepted AI heal. Read from storage, not
   * `recorded`, because the heal dialog can outlive the render it opened in.
   */
  const updateTestSteps = (testId, steps, note) => {
    const next = loadRecorded().map((t) => (t.id === testId ? { ...t, steps } : t));
    const err = persistRecorded(next);
    setRecorded(next);
    setNotice(err || `${note} — saved. Run the test again to confirm the fix.`);
  };
  const applyHeals = (testId, heals) => {
    const byIndex = new Map(heals.map((h) => [h.index, h]));
    const test = recorded.find((t) => t.id === testId);
    if (!test) return;
    const next = recorded.map((t) =>
      t.id !== testId
        ? t
        : {
            ...t,
            steps: t.steps.map((st, i) => {
              const h = byIndex.get(i);
              if (!h) return st;
              const kept = (st.selectors && st.selectors.length ? st.selectors : [st.selector]).filter(
                Boolean,
              );
              return {
                ...st,
                selector: h.selector,
                selectors: [...h.selectors, ...kept.filter((sel) => !h.selectors.includes(sel))],
                // Re-picked with the selectors, unless it was written by hand.
                pw: st.pwManual ? st.pw : h.pw || st.pw || null,
                tag: h.tag || st.tag,
                text: h.text || st.text,
                // Provenance, so a step that healed can be told from one that
                // was recorded that way — by a reviewer, and by anyone
                // wondering why the exported spec no longer matches the app's
                // markup from six months ago.
                healedAt: Date.now(),
                healedFrom: h.from || st.selector || null,
              };
            }),
          },
    );
    const err = persistRecorded(next);
    setRecorded(next);
    setNotice(
      err ||
        `Healed ${heals.length} step${heals.length === 1 ? "" : "s"} in "${test.name}" — ` +
          `the repaired locators are saved, and the old ones kept behind them.`,
    );
  };

  // Batch rather than a loop over the single-test delete: each removal has to
  // rewrite the whole recorded list, the whole run map and re-prune the shot
  // store, so doing it per test would persist N times and, worse, read a stale
  // `recorded` from this closure on every pass but the first.
  const deleteRecordedTests = (ids) => {
    const doomed = new Set(ids);
    if (!doomed.size) return;
    const next = recorded.filter((r) => !doomed.has(r.id));
    persistRecorded(next);
    setRecorded(next);
    setSelectedId((cur) => (cur && doomed.has(cur) ? next[0]?.id || null : cur));
    setRuns((prev) => {
      const rest = Object.fromEntries(Object.entries(prev).filter(([id]) => !doomed.has(id)));
      persistRuns(rest);
      // The next run would prune these anyway, but a deleted test should give
      // its space back now rather than whenever something else happens to run.
      pruneShots(shotRunIds(rest));
      return rest;
    });
  };

  const deleteRecordedTest = (id) => deleteRecordedTests([id]);
  const recordRun = (testId, rawReport, shots) => {
    // Only a run the suite queue launched belongs to the batch; a test opened
    // and played by hand mid-way is its own execution.
    const queued = recorder && recorder.queued && batch ? { ...rawReport, batch } : rawReport;
    // Which engine and version played it, so a run that starts failing after an
    // engine update can be traced to that update. Taken now, at save time: the
    // installed version is a fact about this moment, not about the test.
    const test = recorded.find((t) => t.id === testId);
    const engine = runEngine({ mobile: !!test && isMobileTest(test), browser: queued.browser }, engines.data);
    const report = engine ? { ...queued, engine } : queued;
    setRuns((prev) => {
      // Newest first, oldest evicted. Prepending rather than appending keeps
      // "the last run" at a fixed index no matter how deep the history is.
      const next = { ...prev, [testId]: [report, ...(prev[testId] || [])].slice(0, RUN_HISTORY) };
      persistRuns(next);
      // Evidence goes to IndexedDB, keyed by run. Pruning against the runs that
      // survived the cap is what stops the store growing without bound; it runs
      // after the save because `next` includes the run just added.
      if (shots && report.id) saveShots(report.id, shots);
      pruneShots(shotRunIds(next));
      return next;
    });
    setSelectedId(testId);
    setRunIdx(0); // a fresh run is what you want to be looking at
  };

  const current = recorded.find((t) => t.id === selectedId) || null;
  const history = (current && runs[current.id]) || [];
  // Clamped on read: history shortens when a run is evicted at the cap, and
  // switching tests can land on an index the new test has no run for.
  const shownIdx = Math.min(runIdx, Math.max(0, history.length - 1));
  const report = history[shownIdx] || null;

  // One test case in the tree. Identical under a suite and under Unfiled,
  // except that an unfiled one also offers somewhere to file it.
  //
  // `num`/`of` are the row's position within its container, counted across
  // pages rather than within the visible slice — the second page starts at 11,
  // not at 1 again. Numbers are positional on purpose: they are how you refer
  // to a case out loud ("case 4 fails"), so they must match what the rail shows
  // after a drag, which a stored id never would.
  const renderTestRow = (t, showAssign = false, num = null, of = null) => {
    const past = runs[t.id] || [];
    const latest = lastRun(past);
    const stats = runStats(past);
    const kind = testType(t);
    return (
    <div
      key={t.id}
      className={`tr-row tr-test${selectedId === t.id ? " is-selected" : ""}`}
      onClick={() => setSelectedId(t.id)}
      {...rowDnd({ kind: "test", id: t.id, suiteId: t.suiteId })}
      title="Drag to reorder, or onto another suite to move it there"
      style={{
        ...S.suiteRow,
        ...S.testRow,
        ...dragStyle(t.id),
        ...dropStyle(t.id),
      }}
    >
      {/* Case number, ahead of the icon so a column of them lines up down the
          rail. Fixed width and tabular figures, so 9 → 10 doesn't shift the
          names one pixel right. */}
      {num != null && (
        <span style={S.testNum} title={of ? `Test case ${num} of ${of}` : `Test case ${num}`}>
          {num}
        </span>
      )}
      {/* Replaces the old REC text badge. Under a suite every leaf is a
          recording, so the word was redundant, and a 300px rail wants those
          30px back for the name.

          The colour carries the last run's verdict — green passed, red failed —
          because the rail is scanned down a column and a colour is read before
          any text is. A test that has never run is neither: it is grey, not
          red, since "nobody has tried this yet" and "this is broken" are
          different facts and only one of them needs looking at. The verdict is
          also written out beside the name, so this is never the only place it
          is said. */}
      <span
        style={{ ...S.testIcon, color: verdictColor(latest) }}
        title={
          latest
            ? `Last run ${latest.status} in ${fmtMs(latest.durationMs)}`
            : "Recorded test case — not run yet"
        }
      >
        <BeakerIcon size={14} />
      </span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={S.suiteName} title={t.name}>
          {t.name}
        </div>
        <div style={S.suiteDesc}>
          {t.steps.length} steps
          {latest ? (
            <span style={{ color: latest.status === "failed" ? "var(--tr-rec)" : "var(--tr-pass)" }}>
              {" · "}
              {latest.status === "failed" ? "✕ failed" : "✓ passed"} in {fmtMs(latest.durationMs)}
            </span>
          ) : (
            " · not run"
          )}
          {/* A test that both passes and fails on the same recording is a
              different problem from one that is simply broken, and the last
              run alone can never tell you which you have. */}
          {stats.flaky && (
            <span style={S.flakyChip} title={`${stats.failed} of the last ${stats.total} runs failed`}>
              flaky
            </span>
          )}
          {schedules[t.id]?.enabled && (
            <span style={{ color: "var(--tr-info)", display: "inline-flex", alignItems: "center", gap: 3, marginLeft: 5 }}>
              <ClockIcon size={10} />
              {schedules[t.id].mode === "daily"
                ? `daily ${schedules[t.id].time}`
                : `every ${schedules[t.id].minutes}m`}
            </span>
          )}
        </div>
        {/* The type, then the tags, on their own line. Inlined after "17 steps
            · failed in 47.1s" they were the first thing the ellipsis ate, which
            is backwards — these are how you will look this test up.

            The type chip is always drawn, unlike the tags: "no tags" is a fine
            thing for a row to say by staying quiet, but every test has a type,
            and one that appeared only on mobile recordings would leave a web
            test looking like a test whose type nobody had established. It is
            deliberately not styled as a tag — tags are accent-coloured and are
            something you wrote, this is neutral and is something the recording
            simply is. */}
        <div style={S.tagRow}>
          {/* One chip: the word says the type, the glyph says the browser.
              Spelling the browser out took a second chip, which wrapped onto a
              line of its own in a 300px rail — and "WEB · IN-PAGE" was the same
              fact twice, since every browser name already means web. The mark
              carries it instead: Chromium, Firefox and WebKit are each
              recognisable down a column at no extra width, and the tooltip
              names the one under the pointer.

              A mobile recording keeps its own glyph and word — its engine is a
              device driven through Mobilewright, not a browser. */}
          {(() => {
            const mobileTest = isMobileTest(t);
            // Where it ran, when that is known; otherwise the engine selected
            // in User Settings, which is where a real-browser run would go.
            // Only the tooltip separates the two — a mark on its own is a hint,
            // and must not be read as a claim that the test has run.
            const ran = latest && latest.browser ? latest.browser : null;
            const id = mobileTest ? null : ran || browser;
            const Glyph = id ? browserIconFor(id) : kind.Glyph;
            const where = id === "in-page" ? "this browser, in-page" : id ? browserLabel(id) : null;
            return (
              <span
                style={S.typeChip}
                title={
                  mobileTest
                    ? kind.title
                    : ran
                      ? `${kind.title}\n\n${runBrowserTitle(ran)}`
                      : `${kind.title}\n\nNot run yet — a real-browser run would use ${where}`
                }
              >
                <Glyph size={9} /> {kind.label}
              </span>
            );
          })()}
          {tagsOf(t).map((tag) => (
            <span key={tag} style={S.tagChipSm} title={tagsOf(t).map(tagLabel).join(" ")}>
              {tagLabel(tag)}
            </span>
          ))}
        </div>
        {/* The keyboard route to the same thing dragging does. Always on an
            unfiled test, and on whichever test is selected — dragging is
            mouse-only, so there has to be a way in without one. */}
        {(showAssign || selectedId === t.id) && suiteIndex.size > 0 && (
          <select
            value=""
            draggable={false}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => fileTest(t.id, e.target.value === UNFILED_ID ? null : e.target.value)}
            style={S.assignSelect}
            title="File this test case under a suite"
            aria-label={`File ${t.name} under a suite`}
          >
            <option value="">file under…</option>
            {projects.map((p) =>
              p.suites.map((s) => (
                <option key={s.id} value={s.id}>
                  {p.name} › {s.name}
                </option>
              )),
            )}
            {!showAssign && <option value={UNFILED_ID}>— take out of its suite —</option>}
          </select>
        )}
      </div>
      {/* Who owns it, as their face. A 330px rail has no room for a name beside
          everything else on the row, and a photograph answers the question you
          actually ask of a list — "which of these are mine" — faster than any
          text, because it is recognised rather than read.

          The picture is looked up, not stored on the test: see loadOwnerDirectory
          for why an owner record deliberately carries no image. An owner with no
          photo, or one this browser has never seen, falls back to initials and
          then to a generic figure — all three handled by AvatarFace, which is
          the same component the account menu uses, so a face is drawn one way
          everywhere. The full name and email stay in the tooltip, and are
          spelled out in the header of whichever test is selected. */}
      {ownerOf(t) && (
        <span
          style={{ ...S.ownerDot, ...(isMine(ownerOf(t), user) ? S.ownerDotMine : {}) }}
          title={`Owner: ${ownerLabel(ownerOf(t))}${isMine(ownerOf(t), user) ? " (you)" : ""}`}
          aria-label={`Owner: ${ownerOf(t).name}`}
        >
          <AvatarFace user={ownerUser(ownerOf(t))} size={S.ownerDot.width} />
        </span>
      )}
      <span className="tr-fade">
        <button
          style={S.suiteEdit}
          onClick={(e) => {
            e.stopPropagation();
            setRecorder({ mode: "record", test: t });
          }}
          title="Edit this test — rename, reorder, retype values, append steps"
          aria-label={`Edit recorded test ${t.name}`}
        >
          <PencilIcon />
        </button>
        <button
          style={S.suiteDelete}
          onClick={(e) => {
            e.stopPropagation();
            if (window.confirm(`Delete recorded test "${t.name}"?`)) deleteRecordedTest(t.id);
          }}
          title="Delete this recorded test"
          aria-label={`Delete recorded test ${t.name}`}
        >
          <TrashIcon />
        </button>
      </span>
      {/* The recent past as five bars. Too small to read a number off, which
          is the point — it answers "has this been steady?" at a glance, and
          the history strip in the report answers everything else. */}
      {past.length > 1 && <Sparkline runs={past} />}
      <button
        style={S.suiteRun}
        onClick={(e) => {
          e.stopPropagation();
          setRecorder({ mode: "replay", test: t });
        }}
        title="Play back this recorded test"
        aria-label={`Play back ${t.name}`}
      >
        Run
        <PlayIcon size={11} />
      </button>
    </div>
    );
  };

  // The test cases of one container, one page at a time. Shared by every suite
  // and by Unfiled, so a page of tests behaves identically wherever it appears.
  const renderTestList = (containerId, tests, showAssign = false) => {
    const page = pageOf(containerId, tests.length);
    const from = page * TESTS_PER_PAGE;
    return (
      <>
        {tests
          .slice(from, from + TESTS_PER_PAGE)
          .map((t, i) => renderTestRow(t, showAssign, from + i + 1, tests.length))}
        {/* Shown for any non-empty container, not only ones that overflow a
            page. The count is worth reading on its own, and a control that
            appears once a suite crosses ten tests is a control you have to
            notice arriving — whereas one that is always in the same place
            below the last row is one you already know how to use. Its buttons
            simply sit disabled while everything fits. */}
        <TreePager
          page={page}
          pages={pageCount(tests.length)}
          from={from + 1}
          to={Math.min(from + TESTS_PER_PAGE, tests.length)}
          total={tests.length}
          onPage={(n) => setPage(containerId, n)}
        />
      </>
    );
  };

  return (
    <div style={S.page} data-tr-theme={theme}>
      {/* Top bar */}
      <header className="tr-topbar" style={S.topbar}>
        <button
          type="button"
          className="tr-navtoggle"
          style={{ ...S.btn, ...S.btnGhost, ...S.btnIcon, display: "none" }}
          onClick={() => setNavOpen((o) => !o)}
          aria-expanded={navOpen}
          aria-controls="tr-sidenav"
          aria-label={navOpen ? "Close menu" : "Open menu"}
        >
          <Icon size={18}>
            <path d="M4 7h16M4 12h16M4 17h16" />
          </Icon>
        </button>
        <button
          onClick={() => navigate("/HomePage")}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            background: "transparent",
            border: "none",
            padding: 0,
            margin: 0,
            font: "inherit",
            color: "inherit",
            textAlign: "left",
            cursor: "pointer",
          }}
          title="Go to the homepage"
          aria-label={`${branding.name} home`}
        >
          <TestExpressMark />
          <div className="tr-brandtext">
            <div style={S.wordmark}>{branding.name}</div>
            <div className="tr-subtitle" style={S.subtitle}>{branding.tagline}</div>
          </div>
        </button>
        {/* On a phone this becomes the left drawer (see the media rules in
            the trspin-kf stylesheet). Any click inside closes it: every item
            either opens a modal or starts a download, and the drawer left
            open would sit over whatever that produced. */}
        <div
          id="tr-actions"
          className={`tr-actions${navOpen ? " is-open" : ""}`}
          style={{ display: "flex", alignItems: "center", gap: 8, marginLeft: "auto" }}
          onClick={() => setNavOpen(false)}
        >
          {/* Restoring this needs its suite back with it, which is why the
              derivation lives in here rather than above as an unused const. A
              new test recorded from the top bar lands beside the one you are
              looking at, which is nearly always the suite you are working in:

                const currentSuiteId =
                  current && suiteIndex.has(current.suiteId) ? current.suiteId : null;

          <button
            style={{ ...S.btn, ...S.btnRec }}
            onClick={() => setNewTest({ suiteId: currentSuiteId })}
            title={
              currentSuiteId
                ? `Record a new test case into ${suitePathOf(currentSuiteId)}`
                : "Record a new test — it lands in Unfiled until you file it under a suite"
            }
          >
            <span style={S.recDotSm} /> + New Test
          </button> */}
          <input
            ref={importRef}
            type="file"
            accept="application/json,.json"
            style={{ display: "none" }}
            onChange={(e) => {
              const file = e.target.files && e.target.files[0];
              if (file) importTests(file);
              e.target.value = ""; // allow re-importing the same file
            }}
          />
          {/* <button style={{ ...S.btn, ...S.btnGhost }} onClick={() => navigate("/HomePage")}>
            ↗ Open app
          </button> */}
          <span className="tr-topbar-divider" style={S.topbarDivider} />
        </div>
        {navOpen && (
          <div className="tr-navbackdrop" onClick={() => setNavOpen(false)} aria-hidden="true" />
        )}
        {/* Outside the actions, like the menu after it, so the connection state
            stays visible on a phone instead of going into the drawer. */}
        <TopBarTools theme={theme} onTheme={applyTheme} />
        {/* Outside the actions so it stays in the bar on a phone instead of
            going into the drawer: who is signed in should be visible without
            opening anything. */}
        <UserMenu
            refusal={refusal}
            themeChoice={themeChoice}
            theme={theme}
            onTheme={applyTheme}
            headless={headless}
            onHeadless={applyHeadless}
            selfHeal={selfHeal}
            onSelfHeal={applySelfHeal}
            parallel={parallel}
            onParallel={applyParallel}
            browser={browser}
            onBrowser={applyBrowser}
            device={device}
            onDevice={applyDevice}
            settingsOpen={settingsOpen}
            onSettingsOpen={setSettingsOpen}
          />
      </header>

      {notice && (
        // Everything that is not a report of something going wrong reads as
        // good news. "Recovered …" was being shown in the failure colour.
        <div style={{ ...S.notice, ...(/^(Imported|Recovered|Added|Healed)/.test(notice) ? S.noticeOk : S.noticeBad) }}>
          <span style={{ flex: 1 }}>{notice}</span>
          <button style={S.noticeClose} onClick={() => setNotice(null)} aria-label="Dismiss">
            ✕
          </button>
        </div>
      )}

      <div className="tr-body" style={S.body}>
        <SideNav
          open={navOpen}
          onNavigate={() => setNavOpen(false)}
          groups={[
            {
              title: "Test Automation",
              items: [
                {
                  key: "dashboard",
                  label: "Dashboard",
                  icon: <Icon size={15}><rect x="3" y="3" width="7" height="9" /><rect x="14" y="3" width="7" height="5" /><rect x="14" y="12" width="7" height="9" /><rect x="3" y="16" width="7" height="5" /></Icon>,
                  active: view === "dashboard",
                  hint: "The workspace at a glance: pass/fail, test status, trend and recent executions",
                  onClick: () => setView("dashboard"),
                },
                {
                  key: "explorer",
                  label: "Test Explorer",
                  icon: <LayersIcon size={15} />,
                  active: view === "explorer",
                  hint: "Projects, suites and test cases, and the selected test's steps and runs",
                  onClick: () => setView("explorer"),
                },
                {
                  key: "cicd",
                  label: "CI/CD Pipelines",
                  icon: <PipelineIcon size={15} />,
                  hint: "Generate a pipeline that runs your suite in CI, or schedule it here",
                  onClick: () => setCicdOpen(true),
                },
                {
                  key: "results",
                  label: "Results",
                  icon: <ChartIcon size={15} />,
                  active: view === "results",
                  disabled: !recorded.length,
                  hint: "Run history across every test: what is failing, what is flaky, what has never run",
                  onClick: () => openResults(),
                },
                {
                  key: "performance",
                  label: "Performance",
                  icon: <Icon size={15}><path d="M3 17l6-6 4 4 8-8" /><path d="M17 7h4v4" /></Icon>,
                  hint: "Load-test URLs with k6: virtual users, ramp-up and iterations, no code",
                  onClick: () => setPerfOpen(true),
                },
              ],
            },
            {
              title: "Test Management",
              items: [
                {
                  key: "cases",
                  label: "Test Cases",
                  icon: <Icon size={15}><rect x="6" y="4" width="12" height="17" rx="2" /><path d="M9 4h6v3H9z" /><path d="M9 12h6M9 16h4" /></Icon>,
                  active: view === "cases",
                  hint: "Every test case in one searchable, sortable table",
                  onClick: () => setView("cases"),
                },
                {
                  key: "plans",
                  label: "Test Plans",
                  icon: <LayersIcon size={15} />,
                  active: view === "plans",
                  hint: "Named sets of tests that run together as one execution",
                  onClick: () => setView("plans"),
                },
                {
                  key: "sources",
                  label: "Sources",
                  icon: <Icon size={15}><path d="M4 5a2 2 0 0 1 2-2h12v16H6a2 2 0 0 0-2 2z" /><path d="M4 19V5" /><path d="M9 7h6" /></Icon>,
                  active: view === "sources",
                  hint: "Coming soon",
                  onClick: () => setView("sources"),
                },
                {
                  key: "mapping",
                  label: "Script Mapping",
                  icon: <Icon size={15}><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></Icon>,
                  active: view === "mapping",
                  hint: "Coming soon",
                  onClick: () => setView("mapping"),
                },
                {
                  key: "coverage",
                  label: "Coverage",
                  icon: <Icon size={15}><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" /></Icon>,
                  active: view === "coverage",
                  hint: "How much of each suite and tag has run, and how much passes",
                  onClick: () => setView("coverage"),
                },
                {
                  key: "defects",
                  label: "Defects",
                  icon: <Icon size={15}><rect x="8" y="6" width="8" height="13" rx="4" /><path d="M9 6a3 3 0 0 1 6 0" /><path d="M4 10h4M16 10h4M4 15h4M16 15h4M12 10v9" /></Icon>,
                  active: view === "defects",
                  hint: "Tests failing on their latest run, with the step and error",
                  badge: failingCount > 0 ? <span style={{ color: "var(--tr-rec)", fontWeight: 800 }}>{failingCount}</span> : null,
                  onClick: () => setView("defects"),
                },
                {
                  key: "data",
                  label: "Test Data",
                  icon: <DatabaseIcon size={15} />,
                  disabled: !!refusal("data"),
                  hint: refusal("data") || "Named values your tests use instead of hard-coded text: logins, emails, dates",
                  onClick: () => setDataOpen(true),
                },
              ],
            },
            {
              title: "Project",
              items: [
                {
                  key: "files",
                  label: "Explorer",
                  icon: <Icon size={15}><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /></Icon>,
                  active: view === "files",
                  hint: "Your tests as project files: shared page objects and one spec per test",
                  onClick: () => setView("files"),
                },
                {
                  key: "git",
                  label: "Git",
                  icon: <Icon size={15}><circle cx="6" cy="5" r="2" /><circle cx="6" cy="19" r="2" /><circle cx="18" cy="8" r="2" /><path d="M6 7v10" /><path d="M18 10c0 4-6 3-12 7" /></Icon>,
                  active: view === "git",
                  hint: "Push the generated tests to your GitHub repository and browse its commits",
                  onClick: () => setView("git"),
                },
                {
                  key: "reports",
                  label: "Reports",
                  icon: <Icon size={15}><path d="M6 3h9l4 4v14H6z" /><path d="M14 3v5h5" /><path d="M9 13h7M9 17h5" /></Icon>,
                  active: view === "reports",
                  hint: "Reports from templates: save them, narrow them to a suite, download as CSV",
                  onClick: () => setView("reports"),
                },
                {
                  key: "spec",
                  label: "Download Spec",
                  icon: <FileCodeIcon size={15} />,
                  // The open test in Test Explorer only: elsewhere nothing is
                  // on screen, so "the selected test" would be a guess.
                  disabled: !(view === "explorer" && current),
                  hint:
                    view === "explorer" && current
                      ? `Download "${current.name}" as a Page Object Model: page objects plus a spec that runs headless in CI`
                      : "Open a test in Test Explorer to download its spec",
                  onClick: () => current && exportSpec(current),
                },
                {
                  key: "export",
                  label: "Export",
                  icon: <DownloadIcon size={15} />,
                  disabled: !recorded.length,
                  hint: "Save all projects, suites and recorded tests to a JSON file",
                  onClick: exportTests,
                },
                {
                  key: "import",
                  label: "Import",
                  icon: <UploadIcon size={15} />,
                  hint: "Load tests from a previously exported JSON file",
                  onClick: () => importRef.current && importRef.current.click(),
                },
                // Corporate only, and absent rather than disabled otherwise: it is
                // a view of an organisation that does not exist for an individual.
                ...(corporate
                  ? [
                      {
                        key: "team",
                        label: "Team",
                        icon: <UsersIcon size={15} />,
                        hint: "Your team: the seats, what they have recorded, and what they have been doing",
                        onClick: () => setTeamOpen(true),
                      },
                    ]
                  : []),
              ],
            },
            {
              title: "Viewer",
              items: [
                {
                  key: "settings",
                  label: "Settings",
                  icon: <GearIcon size={15} />,
                  hint: "Appearance, headed or headless runs, self-healing, browser",
                  onClick: () => setSettingsOpen("preferences"),
                },
              ],
            },
          ]}
          // Pinned apart from the page links: it opens the outside services
          // (Claude, Qase, Google Sheets), not a page of this workspace.
          footer={[
            {
              key: "llm",
              // The model's name, so which AI answers is visible without opening
              // Settings. "Connected" means a key is configured, not that the
              // provider accepted it — a rejected key only shows on first use.
              label: !llm ? "AI model" : llm.configured ? llm.model : "No AI connected",
              badgeInline: true,
              badge: llm ? (
                <span
                  aria-hidden="true"
                  style={{ width: 8, height: 8, borderRadius: 4, flexShrink: 0, background: llm.configured ? "var(--tr-pass)" : "var(--tr-muted)" }}
                />
              ) : null,
              // The provider's own logo once one is connected; a generic AI mark until then.
              icon:
                llm && llm.configured && llm.providerId ? (
                  <ConnectorIcon id={llm.providerId} name={llm.provider} size={18} />
                ) : (
                  <Icon size={15}>
                    <path d="M12 3l1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9z" />
                    <path d="M19 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z" />
                  </Icon>
                ),
              hint: !llm
                ? "AI model: unavailable. Open Settings → LLM"
                : llm.configured
                  ? `${llm.provider} · ${llm.model}${llm.source ? ` (${llm.source} key)` : ""} — plans, generates and heals tests. Open Settings → LLM`
                  : "No AI is connected for you, your team or the server. Connect one in Settings",
              onClick: () => setSettingsOpen("llm"),
            },
          ]}
        />
        {/* Sidebar: the Project › Suite › Test case tree. Collapsible, so a
            wide report can have the window. Hidden rather than unmounted:
            re-opening should put you back where you were in a long tree, and
            an unmounted <aside> loses its scroll position. */}
        {view === "explorer" && !railOpen && (
          <RailStub
            projects={projects.length}
            tests={recorded.length}
            onExpand={() => applyRailOpen(true)}
          />
        )}
        <aside
          className="tr-sidebar"
          style={{ ...S.sidebar, display: view === "explorer" && railOpen ? "block" : "none" }}
          // Leaving the rail entirely drops the insertion marker. Rows keep
          // re-asserting it on dragover, so this only fires when there is
          // genuinely nothing under the pointer any more.
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) setDropAt(null);
          }}
        >
          <div style={S.sidebarHead}>
            <span>PROJECTS</span>
            {/* The rail scrolls; the counts do not, so the size of the tree
                stays legible from wherever you are inside it. */}
            {recorded.length > 0 && (
              <span style={S.sidebarCount}>
                {projects.length} · {recorded.length}
              </span>
            )}
            <span style={{ flex: 1 }} />
            <button onClick={addProject} style={S.addBtn} title="Create a project to group suites under">
              <PlusIcon size={11} />
              Project
            </button>
            <button
              onClick={() => applyRailOpen(false)}
              style={{ ...S.pagerBtn, cursor: "pointer" }}
              title="Hide the projects rail"
              aria-label="Hide the projects rail"
            >
              <CaretIcon dir="left" />
            </button>
          </div>

          {!projects.length && !unfiled.length && (
            <div style={S.treeHint}>
              Nothing here yet. Start with <b style={{ color: "var(--tr-accent)" }}>+ Project</b>, add a{" "}
              <b style={{ color: "var(--tr-text-2)" }}>suite</b> inside it, then record test cases
              into the suite.
            </div>
          )}

          {projects.map((project) => {
            const projectTests = testsInProject(project);
            const projectFolded = collapsed.has(project.id);
            return (
              <div key={project.id} style={S.treeGroup}>
                <div
                  className="tr-row tr-project"
                  {...rowDnd({ kind: "project", id: project.id })}
                  style={{ ...S.projectRow, ...dragStyle(project.id), ...dropStyle(project.id) }}
                  onClick={() => toggleFold(project.id)}
                  title={
                    drag
                      ? "Drop a suite or a test case here to move it into this project"
                      : `${projectFolded ? "Expand" : "Collapse"} — drag to reorder projects`
                  }
                >
                  <span style={S.caret}>
                    <ChevronIcon open={!projectFolded} />
                  </span>
                  <span style={S.projectIcon}>
                    <FolderIcon size={14} />
                  </span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={S.projectName} title={project.name}>
                      {project.name}
                    </div>
                    <div style={S.suiteDesc} title={project.url ? `New tests start at ${project.url}` : undefined}>
                      {project.suites.length} suite{project.suites.length === 1 ? "" : "s"} ·{" "}
                      {projectTests.length} test{projectTests.length === 1 ? "" : "s"}
                      {project.url ? ` · ${project.url.replace(/^https?:\/\//, "")}` : ""}
                    </div>
                  </div>
                  <button
                    style={S.addBtn}
                    onClick={(e) => {
                      e.stopPropagation();
                      addSuite(project);
                    }}
                    title={`Add a suite to "${project.name}"`}
                  >
                    <PlusIcon size={11} />
                    Suite
                  </button>
                  <span className="tr-fade">
                    <button
                      style={S.suiteEdit}
                      onClick={(e) => {
                        e.stopPropagation();
                        renameProject(project);
                      }}
                      title="Edit this project's name and URL"
                      aria-label={`Edit project ${project.name}`}
                    >
                      <PencilIcon />
                    </button>
                    <button
                      style={S.suiteDelete}
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteProject(project);
                      }}
                      title="Delete this project — its test cases are kept and moved to Unfiled"
                      aria-label={`Delete project ${project.name}`}
                    >
                      <TrashIcon />
                    </button>
                  </span>
                  <button
                    style={{ ...S.suiteRun, opacity: projectTests.length ? 1 : 0.35 }}
                    disabled={!projectTests.length || !!recorder || queue.length > 0}
                    onClick={(e) => {
                      e.stopPropagation();
                      runTests(projectTests, project.name);
                    }}
                    title={`Run every test case in "${project.name}"`}
                    aria-label={`Run every test case in project ${project.name}`}
                  >
                    Run
                    <PlayIcon size={11} />
                  </button>
                </div>

                {/* One continuous guide line down the children, rather than
                    indentation alone. At three levels in a 340px rail the eye
                    loses which suite a test case hangs off without it. */}
                {!projectFolded && (
                  <div style={S.treeChildren}>
                  {project.suites.length === 0 ? (
                    // An empty container has no rows to aim at, so the placeholder
                    // is the drop target. The outline still appears on the header
                    // above, which is what names the destination.
                    <div
                      style={S.treeEmpty}
                      onDragOver={overRow({ kind: "project", id: project.id })}
                      onDrop={dropOn({ kind: "project", id: project.id })}
                    >
                      No suites yet — add one with <b style={{ color: "var(--tr-text-2)" }}>+ Suite</b>.
                    </div>
                  ) : (
                    project.suites.map((suite) => {
                      const suiteTests = testsInSuite(suite.id);
                      const suiteFolded = collapsed.has(suite.id);
                      return (
                        <div key={suite.id}>
                          <div
                            className="tr-row tr-suite"
                            {...rowDnd({ kind: "suite", id: suite.id, projectId: project.id })}
                            style={{ ...S.suiteHeadRow, ...dragStyle(suite.id), ...dropStyle(suite.id) }}
                            onClick={() => toggleFold(suite.id)}
                            title={
                              drag
                                ? "Drop a test case here to move it into this suite"
                                : `${suiteFolded ? "Expand" : "Collapse"} — drag onto another project to move this suite`
                            }
                          >
                            <span style={S.caret}>
                              <ChevronIcon open={!suiteFolded} />
                            </span>
                            <span style={S.suiteIcon}>
                              <LayersIcon />
                            </span>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={S.suiteHeadName} title={suite.name}>
                                {suite.name}
                              </div>
                              <div style={S.suiteDesc}>
                                {suiteTests.length} test case{suiteTests.length === 1 ? "" : "s"}
                              </div>
                            </div>
                            {/* "+ New Test", matching "+ Project" and "+ Suite"
                                above it: the three are the same kind of action
                                at three levels of the tree, so they read as a
                                set. It is the only filled one of the three,
                                which is what still distinguishes it — this is
                                the only one that opens a recorder. */}
                            <button
                              style={{ ...S.addBtn, background: "var(--theme-500)", color: "#fff", borderColor: "var(--theme-500)" }}
                              onClick={(e) => {
                                e.stopPropagation();
                                setNewTest({ suiteId: suite.id });
                              }}
                              title={`Record a new test case into "${suite.name}"`}
                            >
                              <PlusIcon size={11} />
                              NEW TEST
                            </button>
                            <span className="tr-fade">
                              <button
                                style={S.suiteEdit}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  renameSuite(project, suite);
                                }}
                                title="Rename this suite"
                                aria-label={`Rename suite ${suite.name}`}
                              >
                                <PencilIcon />
                              </button>
                              <button
                                style={S.suiteDelete}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  deleteSuite(project, suite);
                                }}
                                title="Delete this suite — its test cases are kept and moved to Unfiled"
                                aria-label={`Delete suite ${suite.name}`}
                              >
                                <TrashIcon />
                              </button>
                            </span>
                            <button
                              style={{ ...S.suiteRun, opacity: suiteTests.length ? 1 : 0.35 }}
                              disabled={!suiteTests.length || !!recorder || queue.length > 0}
                              onClick={(e) => {
                                e.stopPropagation();
                                runTests(suiteTests, suitePathOf(suite.id) || suite.name);
                              }}
                              title={`Run every test case in "${suite.name}"`}
                              aria-label={`Run every test case in suite ${suite.name}`}
                            >
                              Run
                              <PlayIcon size={11} />
                            </button>
                          </div>

                          {!suiteFolded && (
                            <div style={S.treeChildren}>
                              {suiteTests.length === 0 ? (
                                <div
                                  style={S.treeEmpty}
                                  onDragOver={overRow({ kind: "suite", id: suite.id, projectId: project.id })}
                                  onDrop={dropOn({ kind: "suite", id: suite.id, projectId: project.id })}
                                >
                                  No test cases — hit <b style={{ color: "var(--tr-rec)" }}>+ New Test</b> to record one.
                                </div>
                              ) : (
                                renderTestList(suite.id, suiteTests)
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                  </div>
                )}
              </div>
            );
          })}

          {/* Tests that belong to no suite: everything recorded before there
              were projects, plus anything freed by deleting a container. */}
          {unfiled.length > 0 && (
            <div style={S.treeGroup}>
              <div
                className="tr-row tr-project"
                onDragOver={overRow({ kind: "unfiled", id: UNFILED_ID })}
                onDrop={dropOn({ kind: "unfiled", id: UNFILED_ID })}
                onClick={() => toggleFold(UNFILED_ID)}
                title={drag ? "Drop a test case here to take it out of its suite" : undefined}
                style={{ ...S.projectRow, ...dropStyle(UNFILED_ID) }}
              >
                <span style={S.caret}>
                  <ChevronIcon open={!collapsed.has(UNFILED_ID)} />
                </span>
                <span style={{ ...S.projectIcon, color: "var(--tr-soft)" }}>
                  <InboxIcon size={14} />
                </span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ ...S.projectName, color: "var(--tr-soft)" }}>Unfiled</div>
                  <div style={S.suiteDesc}>
                    {unfiled.length} test{unfiled.length === 1 ? "" : "s"} in no suite
                  </div>
                </div>
                <button
                  style={{ ...S.suiteRun, opacity: unfiled.length ? 1 : 0.35 }}
                  disabled={!!recorder || queue.length > 0}
                  onClick={(e) => {
                    e.stopPropagation();
                    runTests(unfiled, "Unfiled");
                  }}
                  title="Run every unfiled test case"
                  aria-label="Run every unfiled test case"
                >
                  Run
                  <PlayIcon size={11} />
                </button>
              </div>
              {!collapsed.has(UNFILED_ID) && (
                <div style={S.treeChildren}>{renderTestList(UNFILED_ID, unfiled, true)}</div>
              )}
            </div>
          )}
        </aside>

        {/* Center: the selected test's steps */}
        <main className={`tr-main${detailOpen ? "" : " is-collapsed"}`} style={S.main}>
          {/* Its own row rather than inside each view's header: the headers are
              built differently and several already carry actions on the right,
              so one row here is the same place on every page and collides with
              none of them. */}
          <div style={S.pageTools}>
            {view === "dashboard" && <EngineUpdatesNotice />}
            <button
              type="button"
              style={{ ...S.btn, ...S.btnAccent, ...S.btnIcon }}
              title="Record a new test — or switch to generating one from a user story"
              // Into the suite you are looking at, else Unfiled. Opens on
              // recording; the dialog's own toggle still offers the story route.
              onClick={() =>
                setNewTest({
                  suiteId: current && suiteIndex.has(current.suiteId) ? current.suiteId : null,
                  how: "record",
                })
              }
            >
              <Icon size={14}>
                <rect x="3" y="6" width="13" height="12" rx="2" />
                <path d="m16 10 5-3v10l-5-3z" />
              </Icon>
              AI Recorder
            </button>
          </div>
          {view === "cases" ? (
            <TestCasesView
              tests={recorded}
              runs={runs}
              folders={caseFolders}
              userEmail={user ? user.email : null}
              describeStep={describeStep}
              onOpenTest={openTest}
              onQaseFolders={qaseFolders}
              projects={projects}
              onCreateFolder={createCaseFolder}
              onRenameFolder={setSuiteName}
              onDeleteFolders={removeSuites}
              onAddTests={addGeneratedTests}
              onRun={(tests, label) => runTests(tests, label)}
              onRecord={(test, onSaved) => setRecorder({ mode: "record", test, onSaved })}
              onSetStartUrls={setTestStartUrls}
              onUpdateSteps={updateTestSteps}
              runBusy={!!recorder || queue.length > 0}
            />
          ) : view === "plans" ? (
            <TestPlansView
              tests={recorded}
              runs={runs}
              userEmail={user ? user.email : null}
              folders={caseFolders}
              suiteNameOf={suiteNameOf}
              onRun={(tests, name) => runTests(tests, `Plan: ${name}`)}
              busy={!!recorder || queue.length > 0}
              openPlanId={linkedPlanId}
              onLinkOpened={() => {
                setLinkedPlanId(null);
                navigate("/TestRunner", { replace: true });
              }}
            />
          ) : view === "coverage" ? (
            <CoverageView tests={recorded} runs={runs} suiteNameOf={suiteNameOf} />
          ) : view === "defects" ? (
            <DefectsView tests={recorded} runs={runs} suiteNameOf={suiteNameOf} onOpen={openTest} />
          ) : view === "sources" ? (
            <ComingSoon title="Sources" description="Where your test cases come from: requirements, stories and documents." />
          ) : view === "mapping" ? (
            <ComingSoon title="Script Mapping" description="Links between test cases and the automation scripts that run them." />
          ) : view === "files" ? (
            <FilesView files={workspaceFiles} tests={recorded} onOpenTest={openTest} onDownload={download} />
          ) : view === "git" ? (
            <GitView
              files={workspaceFiles}
              canConnect={roleAllowed(PRIVILEGED_ROLES, user && user.role)}
              onOpenConnectors={() => setSettingsOpen("tokens")}
              onCicd={() => setCicdOpen(true)}
              cicdRefusal={refusal("cicd")}
            />
          ) : view === "reports" ? (
            <ReportsView
              tests={recorded}
              runs={runs}
              suites={caseFolders}
              suiteNameOf={suiteNameOf}
              tagsOf={tagsOf}
              onDownload={download}
            />
          ) : view === "results" ? (
            <ResultsPage
              initialFilter={resultsPreset.filter}
              initialLifecycle={resultsPreset.lifecycle}
              runs={runs}
              tests={recorded}
              blocked={refusal("extent")}
              // The tree already knows how to name a suite; the page borrows it
              // rather than walking projects a second time and disagreeing.
              suiteNameOf={suiteNameOf}
              activeBatchId={activeBatchId}
              onOpenTest={(id) => {
                const test = recorded.find((t) => t.id === id);
                if (test) openTest(test);
              }}
            />
          ) : view === "dashboard" ? (
            <Dashboard
              tests={recorded}
              runs={runs}
              suiteNameOf={suiteNameOf}
              projectCount={projects.length}
              suiteCount={projects.reduce((n, p) => n + p.suites.length, 0)}
              activeBatchId={activeBatchId}
              onOpenResults={openResults}
            />
          ) : !recorded.length ? (
            <StorageDiagnostics onRecover={recoverTests} />
          ) : !current ? (
            <div style={S.emptyState}>
              <div style={{ fontSize: 15, fontWeight: 700, color: "var(--tr-text-2)", marginBottom: 6 }}>
                No test selected
              </div>
              <div style={{ fontSize: 13, color: "var(--tr-dim)", maxWidth: 380, lineHeight: 1.6 }}>
                Pick a test on the left, or hit <b style={{ color: "var(--tr-rec)" }}>Record</b> to make a
                new one.
              </div>
            </div>
          ) : (
            <>
              <div className="tr-mainhead" style={S.mainHead}>
                <div style={S.mainCrumb}>
                  {suitePathOf(current.suiteId) ? <FolderIcon size={12} /> : <InboxIcon size={12} />}
                  {suitePathOf(current.suiteId) || "Unfiled"}
                  {/* The face again, with the name spelled out beside it —
                      there is room for both here, and the header is the one
                      place that says who somebody is rather than assuming you
                      recognise them. An unowned test says so: silence would
                      read as "nobody has looked at whose this is", which is a
                      different thing. */}
                  <span style={S.crumbSep}>·</span>
                  {ownerOf(current) ? (
                    <span style={S.ownerChip} title={ownerLabel(ownerOf(current))}>
                      <span
                        style={{
                          ...S.ownerDotSm,
                          ...(isMine(ownerOf(current), user) ? S.ownerDotMine : {}),
                        }}
                      >
                        <AvatarFace user={ownerUser(ownerOf(current))} size={S.ownerDotSm.width} />
                      </span>
                      {ownerOf(current).name}
                      {isMine(ownerOf(current), user) && <span style={S.crumbSep}>(you)</span>}
                    </span>
                  ) : (
                    <span
                      style={{ ...S.ownerChip, color: "var(--tr-muted)" }}
                      title="Recorded before test cases carried an owner — whoever next saves it becomes one"
                    >
                      <UserIcon size={11} /> no owner
                    </span>
                  )}
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <div style={{ ...S.mainTitle, flex: 1, minWidth: 0 }}>{current.name}</div>
                  <button
                    type="button"
                    className="tr-detailtoggle"
                    style={{ ...S.pagerBtn, cursor: "pointer", display: "none" }}
                    onClick={() => setDetailOpen((o) => !o)}
                    aria-expanded={detailOpen}
                    aria-label={detailOpen ? "Collapse test details" : "Expand test details"}
                    title={detailOpen ? "Collapse" : "Expand"}
                  >
                    <CaretIcon dir={detailOpen ? "up" : "down"} />
                  </button>
                </div>
                <div className="tr-collapsible" style={S.mainDesc}>
                  {current.steps.length} step{current.steps.length === 1 ? "" : "s"} · starts at{" "}
                  <span style={{ fontFamily: mono }}>{current.startUrl || START_URL}</span>
                </div>
                <div
                  className="tr-collapsible"
                  style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}
                >
                  <label
                    style={S.dataSetPill}
                    title="Where this test is in its life: Active, In Review, Draft or Deprecated"
                  >
                    <span
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: 4,
                        background: LIFECYCLE.find((l) => l.value === lifecycleOf(current)).color,
                      }}
                    />
                    <select
                      value={lifecycleOf(current)}
                      onChange={(e) => setTestLifecycle(current.id, e.target.value)}
                      style={S.dataSetSelect}
                      aria-label="Lifecycle status of this test case"
                    >
                      {LIFECYCLE.map((l) => (
                        <option key={l.value} value={l.value}>
                          {l.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <TagEditor
                    tags={tagsOf(current)}
                    onChange={(next) => setTestTags(current.id, next)}
                  />
                  {/* Pinning is for the test that only makes sense against one
                      set — a staging-only login flow. Everything else follows
                      whatever is live, which is why "Live set" is the default and
                      names the set it currently means. */}
                  {testData.sets.length > 0 && (
                    <label style={S.dataSetPill} title="Which test data this test resolves {{names}} against">
                      <DatabaseIcon size={11} />
                      <select
                        value={current.dataSetId || ""}
                        onChange={(e) => pinDataSet(current.id, e.target.value)}
                        style={S.dataSetSelect}
                        aria-label="Test data set for this test case"
                      >
                        <option value="">
                          Live set{setFor(testData, {}) ? ` (${setFor(testData, {}).name})` : ""}
                        </option>
                        {testData.sets.map((s) => (
                          <option key={s.id} value={s.id}>
                            Always {s.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
              </div>

              <div className="tr-collapsible">
                {history.length > 0 && (
                  <RunHistoryStrip history={history} shownIdx={shownIdx} onPick={setRunIdx} />
                )}
                <Report test={current} report={report} />
              </div>
            </>
          )}
        </main>
      </div>

      {newTest && (
        <NewTestDialog
          mobileBlocked={refusal("android")}
          apiBlocked={refusal("apitesting")}
          loadBlocked={refusal("performance")}
          engines={engines.data}
          suitePath={suitePathOf(newTest.suiteId)}
          projectUrl={projectUrlOf(newTest.suiteId)}
          initialHow={newTest.how}
          onCancel={() => setNewTest(null)}
          onStart={({ engine, app, udid, apiOnly }) => {
            setNewTest(null);
            // A load test is a k6 run against URLs, not a recording, so it
            // opens the load test form rather than the recorder.
            if (engine === "load") return setPerfOpen(true);
            setRecorder({
              mode: "record",
              test: null,
              suiteId: newTest.suiteId,
              engine,
              app,
              udid,
              apiOnly,
              // The project's URL, so the recording opens on the app it tests.
              startAt: projectUrlOf(newTest.suiteId),
            });
          }}
          // A generated test is filed straight away, like a saved recording,
          // then opened in the recorder on its code view: the page objects it
          // exports are the first thing worth reading, and running it is one
          // click from there.
          onGenerated={(draft) => {
            const test = {
              id: `rec-${Date.now()}`,
              name: draft.name,
              tags: draft.tags,
              steps: draft.steps,
              startUrl: draft.startUrl,
              // A mobile test says so, as a recorded one does: export and replay
              // both choose their engine from it.
              ...(draft.engine ? { engine: draft.engine, platform: draft.platform } : {}),
              // Written from a Jira issue: the recorder shows the run → report →
              // pull request steps for it.
              ...(draft.jira ? { jira: draft.jira } : {}),
              suiteId: newTest.suiteId || null,
            };
            setNewTest(null);
            saveRecordedTest(test);
            setRecorder({ mode: "record", test, sideView: "code", udid: draft.udid || null });
          }}
        />
      )}

      {recorder && (
        <Recorder
          mode={recorder.mode}
          initialTest={recorder.test}
          runFrom={recorder.runFrom}
          suiteId={recorder.suiteId}
          // Chosen in the dialog above, before there was a recorder to ask.
          initialEngine={recorder.engine}
          initialApp={recorder.app}
          initialUdid={recorder.udid}
          initialApiOnly={recorder.apiOnly}
          initialSideView={recorder.sideView}
          initialUrl={recorder.startAt}
          suitePath={suitePathOf(recorder.test ? recorder.test.suiteId : recorder.suiteId)}
          onSave={saveRecordedTest}
          onRunComplete={recordRun}
          onHeal={applyHeals}
          onAiHeal={updateTestSteps}
          refusal={refusal}
          selfHeal={selfHeal && can(user, "heal")}
          autoPlay={recorder.autoPlay}
          headless={headless}
          browser={browser}
          onBrowser={applyBrowser}
          device={device}
          onDevice={applyDevice}
          onAutoDone={() => finishScheduledRun(recorder.test.id, recorder.queued)}
          onClose={closeRecorder}
          dataSet={dataSetFor(recorder.test)}
          onDefineVar={defineVar}
        />
      )}

      {teamOpen && (
        <TeamWorkspace user={user} onImport={importTeamTest} onClose={() => setTeamOpen(false)} />
      )}

      {dataOpen && (
        <TestDataModal
          data={testData}
          onChange={saveTestData}
          tests={recorded}
          onClose={() => setDataOpen(false)}
        />
      )}


      {cicdOpen && (
        <CicdModal
          testData={testData}
          tests={recorded}
          parallel={parallel}
          // One object rather than eight props: the modal depends on "a suite
          // that can be scheduled and run", not on the runner internals that
          // happen to implement it today.
          suite={{
            schedule: schedules[ALL_TESTS_ID],
            onPreset: (presetId) => setSchedule(ALL_TESTS_ID, presetId),
            onTime: (time) => setScheduleTime(ALL_TESTS_ID, time),
            onRunAll: () => runTests(recorded, "All tests"),
            onStop: () => setQueue([]),
            total: recorded.length,
            remaining: queue.length,
            running: queue.length > 0 || !!(recorder && recorder.queued),
            // A run already under way, or a recorder open over the top of one.
            busy: !!recorder || queue.length > 0,
          }}
          onClose={() => setCicdOpen(false)}
        />
      )}

      {perfOpen && <PerformanceModal onClose={() => setPerfOpen(false)} />}

      {projectDialog && (
        <ProjectDialog value={projectDialog.project} onSave={saveProjectFields} onClose={() => setProjectDialog(null)} />
      )}

      <footer style={S.footer}>
        <span style={S.footerText}>
          © {new Date().getFullYear()} {branding.name}. All rights reserved.
        </span>
        <a href={SITE_URL} target="_blank" rel="noreferrer" style={S.footerSite}>
          {SITE_LABEL}
        </a>
        {/* Sample URLs — swap for the real profiles once they exist. */}
        <div style={S.footerSocial}>
          <a
            href="https://twitter.com/testexpress"
            target="_blank"
            rel="noreferrer"
            aria-label="Twitter"
            className="tr-social-link"
            style={S.footerSocialLink}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
            </svg>
          </a>
          <a
            href="https://www.linkedin.com/in/test-express-b365b2438/"
            target="_blank"
            rel="noreferrer"
            aria-label="LinkedIn"
            className="tr-social-link"
            style={S.footerSocialLink}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 1 1 0-4.124 2.062 2.062 0 0 1 0 4.124zM7.114 20.452H3.558V9h3.556v11.452z" />
            </svg>
          </a>
          <a
            href="https://github.com/testexpress"
            target="_blank"
            rel="noreferrer"
            aria-label="GitHub"
            className="tr-social-link"
            style={S.footerSocialLink}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M12 .5C5.73.5.5 5.73.5 12c0 5.09 3.29 9.39 7.86 10.91.57.1.79-.25.79-.55v-2.15c-3.2.7-3.87-1.36-3.87-1.36-.53-1.34-1.29-1.7-1.29-1.7-1.05-.72.08-.71.08-.71 1.17.08 1.78 1.2 1.78 1.2 1.03 1.77 2.71 1.26 3.37.96.1-.75.4-1.26.73-1.55-2.56-.29-5.26-1.28-5.26-5.7 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11.1 11.1 0 0 1 5.79 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.18 1.84 1.18 3.1 0 4.43-2.7 5.4-5.28 5.69.42.36.78 1.07.78 2.15v3.19c0 .31.21.66.8.55A10.51 10.51 0 0 0 23.5 12C23.5 5.73 18.27.5 12 .5z" />
            </svg>
          </a>
        </div>
      </footer>
    </div>
  );
}

// ---- new test: what am I testing? ----------------------------------------
// Asked before the recorder opens rather than inside it, because the answer
// decides what the recorder needs to have ready: a web recording starts against
// this origin immediately, while a mobile one cannot start until there is a
// device and an app on it. Choosing after the fact would mean opening a browser
// frame and then throwing it away.
// One of the two answers to "what am I testing?". Declared out here rather than
// inside NewTestDialog: a component defined in a render body is a new type on
// every render, so React unmounts and remounts it each time — which throws away
// keyboard focus the moment the async device probe resolves.
function KindRadio({ value, title, blurb, engine, kind, onPick, blocked }) {
  const on = kind === value;
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      // A radiogroup is one tab stop, and the arrow keys move within it — so the
      // unchecked option is reachable by arrow but skipped by Tab.
      tabIndex={on ? 0 : -1}
      disabled={!!blocked}
      title={blocked || undefined}
      onClick={() => onPick(value)}
      style={{
        opacity: blocked ? 0.55 : 1,
        cursor: blocked ? "not-allowed" : "pointer",
        ...REC.paletteBtn,
        // paletteBtn is sized for a one-word palette key: it has no display, so
        // flexDirection/gap would be inert, and its nowrap would push this
        // button's sentence-long blurb out past the card's edge.
        display: "flex",
        flex: "0 0 auto",
        flexDirection: "column",
        alignItems: "flex-start",
        gap: 4,
        padding: "12px 14px",
        textAlign: "left",
        whiteSpace: "normal",
        borderColor: on ? "var(--tr-accent-line)" : undefined,
        background: on ? "var(--tr-accent-bg)" : undefined,
      }}
    >
      {/* The accent stays on the dial, not the label: accent-on-accent-wash
          measures 3.1:1 in the light theme, and the border, the wash and the
          filled dial already say which one is chosen. */}
      <span style={{ fontWeight: 800, fontSize: 13 }}>
        <span aria-hidden="true" style={{ color: on ? "var(--tr-accent)" : "var(--tr-dim)" }}>
          {on ? "◉" : "○"}
        </span>{" "}
        {title}
      </span>
      <span style={{ fontSize: 11.5, color: "var(--tr-soft)", lineHeight: 1.5, fontWeight: 500 }}>{blurb}</span>
      {/* Which Skills engine this kind runs on, and its version. */}
      {engine && (
        <span style={{ fontSize: 11, color: blocked ? "var(--tr-rec)" : "var(--tr-dim)", fontWeight: 600 }}>⚙ {engine}</span>
      )}
    </button>
  );
}

// The no-device case, with the fix attached to it.
//
// The diagnostic this replaces ended in "start an emulator (Android Studio >
// Device Manager)", which is wrong in two ways on a machine that is not the
// author's. It names an IDE that need not be installed — adb, the emulator and
// a system image all come from the command-line SDK and work without it — and
// it is a detour even where Studio *is* installed, since an AVD that already
// exists can be booted from here in one press.
//
/**
 * Booting one AVD, as both device starters drive it: the phase, a seconds
 * counter while it runs, and the emulator's output if it fails.
 *
 * @param {(avd: string) => Promise<void>} onStarted called once the device has
 *   booted. A booted device is not the whole story — Mobilewright still has to
 *   see it — so callers re-run the capability probe rather than assume success.
 * @returns {{phase: "idle"|"starting"|"failed", secs: number, err: string|null,
 *            boot: (avd: string) => Promise<void>}}
 */
function useEmulatorBoot(onStarted) {
  const [phase, setPhase] = useState("idle");
  const [err, setErr] = useState(null);
  const [secs, setSecs] = useState(0);

  // A cold boot runs into minutes. A number that is visibly moving is the
  // difference between "slow" and "hung" for whoever is watching it.
  useEffect(() => {
    if (phase !== "starting") return undefined;
    const t = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [phase]);

  const boot = async (avd) => {
    setErr(null);
    setSecs(0);
    setPhase("starting");
    try {
      await startEmulator(avd);
      await onStarted(avd);
      setPhase("idle");
    } catch (e) {
      setErr(e.message);
      setPhase("failed");
    }
  };

  return { phase, secs, err, boot };
}

/** A failed boot: the emulator's own output, and a retry. */
function BootFailure({ err, onRetry }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <div style={{ fontSize: 11.5, color: "var(--tr-rec)", fontWeight: 700 }}>The device did not start.</div>
      {/* The emulator's own output, which is the only thing that explains a
          refusal like "HAXM is not installed" or a full disk. */}
      <pre
        style={{
          margin: 0,
          maxHeight: 160,
          overflow: "auto",
          fontFamily: mono,
          fontSize: 10.5,
          lineHeight: 1.5,
          color: "var(--tr-text-2)",
          background: "var(--tr-sunken)",
          border: "1px solid var(--tr-border)",
          borderRadius: 8,
          padding: 10,
          whiteSpace: "pre-wrap",
        }}
      >
        {err}
      </pre>
      <button type="button" onClick={onRetry} style={{ ...S.btn, ...S.btnGhost, alignSelf: "flex-start" }}>
        Try again
      </button>
    </div>
  );
}

// So: list the AVDs this machine has, boot one, and fall back to instructions
// that never mention Studio when there is nothing to press.
function DeviceStarter({ caps, onStarted }) {
  // The probe's own answer is the starting point; re-asked after a boot so the
  // list is right if the tester created an AVD while this was open.
  const [setup, setSetup] = useState(caps.deviceSetup || null);
  const [avd, setAvd] = useState((caps.deviceSetup?.avds || [])[0] || "");
  const { phase, secs, err, boot } = useEmulatorBoot(onStarted);
  const go = () => boot(avd);

  useEffect(() => {
    let alive = true;
    if (!caps.deviceSetup) {
      emulatorOptions().then((next) => {
        if (!alive) return;
        setSetup(next);
        setAvd((cur) => cur || (next.avds || [])[0] || "");
      });
    }
    return () => {
      alive = false;
    };
  }, [caps.deviceSetup]);

  const avds = (setup && setup.avds) || [];
  const canStart = !!(setup && setup.canStart);

  // Waits for `avd` as well as for `canStart`: the AVD list arrives from a
  // second request, and arming before it lands would count down to a boot with
  // no device chosen. Because the hook fires once per mount rather than once
  // per arming, the countdown simply begins when the list does.
  const { left, cancel } = useAutoStart({
    armed: canStart && !!avd && phase === "idle",
    run: go,
  });

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {phase === "starting" ? (
        <div style={{ ...S.dataWarn, margin: 0, alignItems: "flex-start", ...S.setupStarting }}>
          <span
            style={{ ...S.icon, ...S.spin, width: 12, height: 12, borderTopColor: "var(--tr-info)", marginTop: 2 }}
          />
          <span>
            Booting {avd || "the emulator"} — a cold start takes a few minutes. This waits for
            Android to finish starting, not just for the device to appear, so nothing here needs
            watching.
          </span>
        </div>
      ) : left !== null ? (
        <div style={{ ...S.dataWarn, margin: 0, alignItems: "flex-start", ...S.setupStarting }}>
          <span style={{ marginTop: 1 }}>⏳</span>
          <span>
            No device attached — booting {(avd || "").replace(/_/g, " ") || "the emulator"} in{" "}
            {left}s.{" "}
            <button type="button" onClick={cancel} style={AUTO_CANCEL_BTN}>
              Not now
            </button>
          </span>
        </div>
      ) : (
        <div style={{ ...S.dataWarn, margin: 0, whiteSpace: "pre-wrap", alignItems: "flex-start" }}>
          <span>⚠</span>
          <span>{caps.reason}</span>
        </div>
      )}

      {canStart ? (
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          {/* Only worth a picker when there is a choice — one AVD and a
              dropdown holding it is a control that cannot be used. */}
          {avds.length > 1 && (
            <select
              value={avd}
              onChange={(e) => setAvd(e.target.value)}
              disabled={phase === "starting"}
              style={S.dataSetSelect}
              aria-label="Which virtual device to start"
            >
              {avds.map((name) => (
                <option key={name} value={name}>
                  {name.replace(/_/g, " ")}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            disabled={phase === "starting"}
            onClick={go}
            style={{
              ...S.btn,
              ...S.btnIcon,
              background: "var(--tr-accent-bg-2)",
              color: "var(--tr-accent)",
              border: "1px solid var(--tr-accent-line)",
              cursor: phase === "starting" ? "progress" : "pointer",
            }}
            title={`Runs the SDK's own emulator binary here — no Android Studio involved`}
          >
            {phase === "starting" ? (
              <>
                <span
                  style={{ ...S.icon, ...S.spin, width: 13, height: 13, borderTopColor: "var(--tr-accent)" }}
                />{" "}
                Booting… {secs}s
              </>
            ) : (
              <>▶ Start {avds.length > 1 ? "this device" : avds[0]?.replace(/_/g, " ") || "emulator"}</>
            )}
          </button>
        </div>
      ) : (
        // Nothing to press. Each missing piece carries its own sdkmanager line,
        // which is the route that exists on every machine — including the ones
        // that will never have an IDE on them.
        setup &&
        setup.missing &&
        setup.missing.length > 0 && (
          <div
            style={{
              fontSize: 11.5,
              color: "var(--tr-soft)",
              lineHeight: 1.6,
              whiteSpace: "pre-wrap",
              display: "flex",
              flexDirection: "column",
              gap: 8,
            }}
          >
            {setup.missing.map((m) => (
              <div key={m}>{m}</div>
            ))}
            <div style={{ color: "var(--tr-dim)" }}>
              A physical phone is the shorter path: enable USB debugging on it, plug it in, and adb
              alone is enough — no emulator and no system image.
            </div>
          </div>
        )
      )}

      {err && <BootFailure err={err} onRetry={go} />}
    </div>
  );
}

/**
 * "Start device" beside the device list, for booting another virtual device
 * while one is already attached (DeviceStarter covers the none-attached case).
 *
 * Offers only AVDs that are not already running: launching one twice makes the
 * emulator refuse. Closed until pressed, because asking the backend for the
 * AVD list costs an emulator-binary call that most dialogs never need.
 *
 * @param {{onStarted: (avd: string) => Promise<void>}} props `onStarted`
 *   receives the AVD name, which is also the device id Mobilewright lists it by.
 */
function DeviceAdder({ onStarted }) {
  const [setup, setSetup] = useState(null); // null = closed
  const [avd, setAvd] = useState("");
  const { phase, secs, err, boot } = useEmulatorBoot(async (name) => {
    await onStarted(name);
    setSetup(null);
  });

  const open = async () => {
    const next = await emulatorOptions();
    const idle = (next.avds || []).filter((a) => !(next.running || []).includes(a));
    setSetup({ ...next, idle });
    setAvd(idle[0] || "");
  };

  if (!setup) {
    return (
      <button type="button" onClick={open} style={REC.paceBtn} title="Boot another virtual device">
        ＋ Start device
      </button>
    );
  }

  const starting = phase === "starting";
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8, width: "100%", marginTop: 6 }}>
      {!setup.canStart ? (
        <div style={{ fontSize: 11.5, color: "var(--tr-soft)", lineHeight: 1.6, whiteSpace: "pre-wrap" }}>
          {(setup.missing || []).join("\n\n") || "No emulator is available on this machine."}
        </div>
      ) : setup.idle.length === 0 ? (
        <div style={{ fontSize: 11.5, color: "var(--tr-soft)" }}>
          Every virtual device on this machine is already running.
        </div>
      ) : (
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <select
            value={avd}
            onChange={(e) => setAvd(e.target.value)}
            disabled={starting}
            style={S.dataSetSelect}
            aria-label="Which virtual device to start"
          >
            {setup.idle.map((name) => (
              <option key={name} value={name}>
                {name.replace(/_/g, " ")}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={starting || !avd}
            onClick={() => boot(avd)}
            style={{
              ...S.btn,
              ...S.btnIcon,
              background: "var(--tr-accent-bg-2)",
              color: "var(--tr-accent)",
              border: "1px solid var(--tr-accent-line)",
              cursor: starting ? "progress" : "pointer",
            }}
            title="Runs the SDK's own emulator binary here — no Android Studio involved"
          >
            {starting ? (
              <>
                <span style={{ ...S.icon, ...S.spin, width: 13, height: 13, borderTopColor: "var(--tr-accent)" }} />{" "}
                Booting… {secs}s
              </>
            ) : (
              <>▶ Start</>
            )}
          </button>
        </div>
      )}
      {!starting && (
        <button
          type="button"
          onClick={() => setSetup(null)}
          style={{ ...S.btn, ...S.btnGhost, alignSelf: "flex-start" }}
        >
          Close
        </button>
      )}
      {err && <BootFailure err={err} onRetry={() => boot(avd)} />}
    </div>
  );
}

// ---- user story -> test ---------------------------------------------------
// The fourth way to start a test: describe it instead of recording it.
//
// The server opens the start page in a real browser first and lets Claude use
// only elements that are actually there, by the recorder's own selectors, so a
// generated step is indistinguishable from a recorded one. The result is shown
// here before anything is saved, because a generated test is a draft: what it
// guessed, what it left out and what it does not cover are things to read
// before it lands in a suite, not discover on its first red run.
const STORY_FIELD = {
  width: "100%",
  boxSizing: "border-box",
  background: "var(--tr-sunken)",
  color: "var(--tr-text)",
  border: "1px solid var(--tr-border-strong)",
  borderRadius: 8,
  padding: "8px 10px",
  fontSize: 13,
  fontFamily: "inherit",
  lineHeight: 1.5,
};

// What differs between the three kinds of generated test, as far as the panel
// is concerned: what grounds it and what to call the thing that can be guessed.
// One table rather than a branch per kind in the markup, so a fourth kind is a
// row, not a hunt through the JSX.
const STORY_KIND = {
  web: {
    placeholder:
      "As a registered user, I want to sign in with my email and password so that I land on my dashboard.\n\n" +
      "Acceptance criteria:\n- A correct email and password opens the dashboard\n- The dashboard greets me by name",
    grounded: (r) => `Selectors taken from ${r.inventorySize} elements found on the start page.`,
    ungrounded: "Not checked against a live page",
    noun: "selector",
    guessed: "Guessed, on pages after the first",
    exported: "page objects plus a spec",
  },
  api: {
    placeholder:
      "As an API client, I want to sign in and fetch my orders so that I can show them.\n\n" +
      "Acceptance criteria:\n- POST /auth/login with valid credentials returns a token\n- GET /orders with that token returns my orders",
    grounded: (r) => `Endpoints checked against ${r.specPaths} paths in the OpenAPI document.`,
    ungrounded: "Not checked against an OpenAPI document",
    noun: "endpoint",
    guessed: "Not in the OpenAPI document",
    exported: "Playwright request calls",
  },
  mobile: {
    placeholder:
      "As a user, I want to turn on Wi-Fi from Settings so that I can get online.\n\n" +
      "Acceptance criteria:\n- Network & internet opens\n- The Wi-Fi switch can be turned on",
    grounded: (r) => `Locators taken from ${r.inventorySize} elements on the app's first screen.`,
    ungrounded: "Not checked against the app",
    noun: "locator",
    guessed: "Guessed, on screens after the first",
    exported: "screen objects plus a spec",
  },
};

/**
 * Which kind of test an issue's title names, or null when it names none.
 *
 * Only the title, and only an explicit word: a description mentions every
 * platform in passing ("unlike the web app…"), and a suggestion from it would
 * be wrong as often as right. Web is the default kind, so it is never suggested.
 *
 * @param {string} summary the Jira issue's title.
 * @returns {"mobile"|"api"|null}
 */
const kindNamedIn = (summary) => {
  const s = String(summary || "");
  if (/\b(mobile|android|ios|apk|emulator)\b/i.test(s)) return "mobile";
  if (/\b(api|endpoint|rest)\b/i.test(s)) return "api";
  return null;
};

const KIND_LABEL = { web: "Web app", api: "API", mobile: "Mobile app" };

/**
 * The story form, the generated draft, and the button that files it.
 *
 * @param {"web"|"api"|"mobile"} kind what the test is for; chooses the fields.
 * @param {{app: string, udid: string|null}} mobileTarget the device and app
 *   chosen above, for a mobile test. Generating needs the app; the device is
 *   what lets its first screen be read.
 * @param {(stage: string|null) => void} onBusy tells the dialog a request is in
 *   flight, so Escape and a backdrop click do not throw away a paid-for answer.
 * @param {() => void} onCancel closes the dialog.
 * @param {(draft: object) => void} onOpen saves the draft as a test and opens it
 *   in the recorder.
 * @param {(kind: string) => void} onSwitchKind changes the kind above, when a
 *   loaded issue names a different one.
 * @param {object} kindBlocked per kind, why the plan refuses it, or null.
 */
function StoryTestPanel({ kind, defaultStart, projectName, mobileTarget, onBusy, onCancel, onOpen, onSwitchKind, kindBlocked }) {
  const cfg = STORY_KIND[kind];
  const [story, setStory] = useState("");
  // The Jira issue the story was loaded from. The story stays editable after
  // loading; the issue is kept so the saved test can link back to it and
  // offer the run → report → pull request steps.
  const [jiraKey, setJiraKey] = useState("");
  const [issue, setIssue] = useState(null);
  const [loadingIssue, setLoadingIssue] = useState(false);
  // The project's URL, so a story is checked against the real page unless the
  // tester clears it or names another one.
  const [start, setStart] = useState(defaultStart || "");
  const [baseUrl, setBaseUrl] = useState("");
  const [specUrl, setSpecUrl] = useState("");
  const [specFile, setSpecFile] = useState(null); // { name, text }
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const [result, setResult] = useState(null);

  // Same StrictMode-safe guard as the dialog: a generation can take a while,
  // and the dialog may be gone by the time it answers.
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // A draft belongs to the kind it was written for; switching kind must not
  // offer to save a web test as a mobile one.
  useEffect(() => {
    setResult(null);
    setErr(null);
  }, [kind]);

  const loadIssue = async (raw) => {
    const key = String(raw || "").trim();
    if (!key || loadingIssue) return;
    setLoadingIssue(true);
    setErr(null);
    try {
      const found = await getJiraIssue(key);
      if (!alive.current) return;
      setIssue(found);
      setJiraKey(found.key);
      setStory(found.story);
      setResult(null);
    } catch (e) {
      if (alive.current) setErr(e.message);
    } finally {
      if (alive.current) setLoadingIssue(false);
    }
  };

  // Offered, never applied: switching to mobile also needs a device and an app
  // chosen, so the tester has to see that it happened.
  const namedKind = issue ? kindNamedIn(issue.summary) : null;
  const suggestKind = namedKind && namedKind !== kind ? namedKind : null;

  const page = startPageOf(start, window.location.origin);
  const badStart = kind === "web" && !!start.trim() && !page;
  const needsApp = kind === "mobile" && !(mobileTarget && mobileTarget.app);
  // A web test is never written blind: without a page to read, every selector
  // is invented and the test fails on its first step. Required rather than
  // warned about after the fact, which is where the warning used to live.
  const needsStart = kind === "web" && !page;
  const canGenerate = !!story.trim() && !busy && !badStart && !needsApp && !needsStart;

  // Read in the browser and sent as text: the server never sees a path on this
  // machine, and a YAML or JSON document is text either way.
  const pickSpec = (file) => {
    if (!file) return setSpecFile(null);
    const reader = new FileReader();
    reader.onload = () => setSpecFile({ name: file.name, text: String(reader.result || "") });
    reader.onerror = () => setErr(`Could not read ${file.name}.`);
    reader.readAsText(file);
  };

  const inputFor = () => {
    if (kind === "api") {
      return {
        story,
        baseUrl: baseUrl.trim(),
        ...(specFile ? { specText: specFile.text } : specUrl.trim() ? { specUrl: specUrl.trim() } : {}),
      };
    }
    if (kind === "mobile") return { story, app: mobileTarget.app, udid: mobileTarget.udid };
    return { story, ...(page || {}) };
  };

  const generate = async () => {
    setBusy(true);
    setErr(null);
    setResult(null);
    onBusy("Writing the test…");
    try {
      const r = await generateTestFromStory(kind, inputFor());
      if (!alive.current) return;
      if (!r.steps || !r.steps.length) {
        throw new Error("No runnable steps came back. Say what is done and what is expected in the story, and try again.");
      }
      setResult(r);
    } catch (e) {
      if (alive.current) setErr(e.message);
    } finally {
      if (alive.current) {
        setBusy(false);
        onBusy(null);
      }
    }
  };

  // What the saved test needs beyond its steps, per kind: where it starts, and
  // for mobile the engine and device it was written against.
  const draftOf = (r) => {
    const base = {
      name: r.name,
      tags: r.tags,
      steps: r.steps,
      ...(issue ? { jira: { key: issue.key, url: issue.url, summary: issue.summary } } : {}),
    };
    if (kind === "mobile") {
      return { ...base, startUrl: mobileTarget.app, engine: "mobile", platform: "Android", udid: mobileTarget.udid };
    }
    if (kind === "api") return { ...base, startUrl: "" };
    return { ...base, startUrl: page ? page.startPath : "" };
  };

  const guessed = result ? result.steps.filter((st) => st.unverified).map((st) => st.label) : [];
  const hint = { fontSize: 11, color: "var(--tr-dim)", lineHeight: 1.5 };
  const field = (label, control, help) => (
    <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <span style={REC.tagBarLabel}>{label}</span>
      {control}
      {help && <span style={hint}>{help}</span>}
    </label>
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {field(
        "JIRA ISSUE",
        <div style={{ display: "flex", gap: 8 }}>
          <input
            value={jiraKey}
            onChange={(e) => {
              setJiraKey(e.target.value);
              // A different key is a different issue; the old link must not
              // ride along on a story it no longer describes.
              if (issue && e.target.value.trim().toUpperCase() !== issue.key) setIssue(null);
            }}
            // Pasting is the expected way in, so it loads without a second click.
            onPaste={(e) => {
              const pasted = e.clipboardData.getData("text");
              if (pasted.trim()) {
                e.preventDefault();
                setJiraKey(pasted.trim());
                loadIssue(pasted);
              }
            }}
            onKeyDown={(e) => e.key === "Enter" && loadIssue(jiraKey)}
            disabled={busy || loadingIssue}
            placeholder="PROJ-123   or   https://your-team.atlassian.net/browse/PROJ-123"
            style={{ ...STORY_FIELD, flex: 1 }}
          />
          <button
            type="button"
            style={{ ...S.btn, ...S.btnGhost }}
            disabled={busy || loadingIssue || !jiraKey.trim()}
            onClick={() => loadIssue(jiraKey)}
          >
            {loadingIssue ? "Loading…" : "Load"}
          </button>
        </div>,
        issue ? (
          <span>
            ✓ Loaded{" "}
            <a href={issue.url} target="_blank" rel="noreferrer" style={{ color: "var(--tr-accent)" }}>
              {issue.key}
            </a>
            {issue.type ? ` (${issue.type}${issue.status ? `, ${issue.status}` : ""})` : ""}. Edit the story below if it needs it.
          </span>
        ) : (
          "Paste an issue key to write the test from it. Or leave it empty and type the story yourself."
        ),
      )}
      {suggestKind && (
        <div style={{ ...S.dataWarn, margin: 0, alignItems: "center", flexWrap: "wrap" }}>
          <span>⚠</span>
          <span style={{ flex: 1, minWidth: 200 }}>
            {issue.key}'s title names a {KIND_LABEL[suggestKind].toLowerCase()} test, but {KIND_LABEL[kind]} is selected.
            {kindBlocked && kindBlocked[suggestKind] ? ` ${kindBlocked[suggestKind]}` : ""}
          </span>
          {!(kindBlocked && kindBlocked[suggestKind]) && (
            <button type="button" style={{ ...S.btn, ...S.btnGhost }} disabled={busy} onClick={() => onSwitchKind(suggestKind)}>
              Switch to {KIND_LABEL[suggestKind]}
            </button>
          )}
        </div>
      )}
      {field(
        "USER STORY",
        <textarea
          value={story}
          onChange={(e) => setStory(e.target.value)}
          disabled={busy}
          rows={7}
          placeholder={cfg.placeholder}
          style={{ ...STORY_FIELD, resize: "vertical" }}
        />,
      )}

      {kind === "web" &&
        field(
          "START PAGE",
          <input
            value={start}
            onChange={(e) => setStart(e.target.value)}
            disabled={busy}
            placeholder="/login   or   https://staging.example.com/login"
            style={STORY_FIELD}
          />,
          defaultStart
            ? "Opened in a real browser first, so every step on this page uses an element that is actually there. Filled in from the project's URL."
            : `Required. Opened in a real browser first, so every step uses an element that is actually there. ${projectName ? `The ${projectName} project has no URL: add one with ✎ beside its name` : "Give the project a URL (✎ beside its name)"} and this fills in for every new test.`,
        )}

      {kind === "api" && (
        <>
          {field(
            "OPENAPI / SWAGGER",
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <input
                value={specUrl}
                onChange={(e) => setSpecUrl(e.target.value)}
                disabled={busy || !!specFile}
                placeholder="https://api.example.com/openapi.json"
                style={STORY_FIELD}
              />
              <input
                className="tr-file"
                type="file"
                accept=".json,.yaml,.yml,application/json,application/yaml,text/yaml"
                disabled={busy}
                onChange={(e) => pickSpec(e.target.files && e.target.files[0])}
                style={{ fontSize: 12.5, color: "var(--tr-text-2)", maxWidth: "100%" }}
              />
            </div>,
            specFile
              ? `Using ${specFile.name}. Requests are checked against the paths it declares.`
              : "A URL or a file (JSON or YAML). Requests are checked against the paths it declares; without one every endpoint is a guess.",
          )}
          {field(
            "BASE URL",
            <input
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              disabled={busy}
              placeholder="https://api.example.com   (empty: this app's own server)"
              style={STORY_FIELD}
            />,
          )}
        </>
      )}

      {kind === "mobile" && (
        <span style={hint}>
          {needsApp
            ? "Choose a device and an app above first: the test is written for that app."
            : mobileTarget.udid
              ? `The app opens on the chosen device first, so every step on its first screen uses an element that is actually there.`
              : "No device is attached, so every locator is written from the story alone."}
        </span>
      )}

      {badStart && (
        <div style={{ ...S.dataWarn, margin: 0 }}>
          <span>⚠</span>
          <span>That start page is not an address that can be opened.</span>
        </div>
      )}
      {busy && (
        <div style={{ fontSize: 12, color: "var(--tr-info)", fontWeight: 700 }}>
          ⏳ {kind === "api" ? "Reading the spec" : kind === "mobile" ? "Reading the app's screen" : "Reading the page"} and
          writing the test — this can take a minute.
        </div>
      )}
      {err && (
        <div style={{ ...S.dataWarn, margin: 0, whiteSpace: "pre-wrap", alignItems: "flex-start" }}>
          <span>⚠</span>
          <span>{err}</span>
        </div>
      )}

      {result && (
        <div
          style={{
            border: "1px solid var(--tr-accent-line)",
            background: "var(--tr-accent-bg)",
            borderRadius: 10,
            padding: "10px 12px",
            display: "flex",
            flexDirection: "column",
            gap: 6,
            fontSize: 12.5,
            lineHeight: 1.5,
          }}
        >
          <div style={{ fontWeight: 800 }}>✓ {result.name}</div>
          <div style={{ color: "var(--tr-soft)" }}>
            {result.steps.length} step{result.steps.length === 1 ? "" : "s"}
            {result.tags.length ? ` · ${result.tags.map(tagLabel).join(" ")}` : ""}
            {` · exported as ${cfg.exported}`}
          </div>
          <div style={{ fontWeight: 600, color: result.grounded ? "var(--tr-accent)" : "var(--tr-rec)" }}>
            {result.grounded
              ? cfg.grounded(result)
              : `${cfg.ungrounded}${result.groundNote ? ` (${result.groundNote})` : ""}. Every ${cfg.noun} is a guess.`}
          </div>
          {guessed.length > 0 && result.grounded && (
            <div style={{ color: "var(--tr-soft)" }}>
              {cfg.guessed}: {guessed.join(", ")}. Run the test and fix these
              {kind === "api" ? "." : ", or let self-healing repair them."}
            </div>
          )}
          {result.dropped.length > 0 && (
            <div style={{ color: "var(--tr-soft)" }}>Left out: {result.dropped.join("; ")}.</div>
          )}
          {result.coverageNotes && (
            <details>
              <summary style={{ cursor: "pointer", fontWeight: 700 }}>Not covered by this test</summary>
              <div style={{ whiteSpace: "pre-wrap", color: "var(--tr-soft)", marginTop: 4 }}>
                {result.coverageNotes}
              </div>
            </details>
          )}
        </div>
      )}

      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 4, flexWrap: "wrap" }}>
        <button type="button" style={{ ...S.btn, ...S.btnGhost }} onClick={onCancel} disabled={busy}>
          Cancel
        </button>
        {result && (
          <button type="button" style={{ ...S.btn, ...S.btnGhost }} onClick={generate} disabled={!canGenerate}>
            ↻ Regenerate
          </button>
        )}
        <button
          type="button"
          style={{
            ...S.btn,
            ...S.btnAccent,
            opacity: result || canGenerate ? 1 : 0.45,
            cursor: result || canGenerate ? "pointer" : "not-allowed",
          }}
          disabled={result ? busy : !canGenerate}
          onClick={() => (result ? onOpen(draftOf(result)) : generate())}
          title={
            result
              ? "Save this test in the suite and open it in the Studio"
              : needsApp
                ? "Choose a device and an app first"
                : needsStart
                  ? "Enter the start page first, so the test is written against the real page"
                  : "Write a test from this story"
          }
        >
          {result ? "Save & open in Studio" : busy ? "Generating…" : "✨ Generate test"}
        </button>
      </div>
    </div>
  );
}

function NewTestDialog({ suitePath, projectUrl, mobileBlocked, apiBlocked, loadBlocked, engines, onCancel, onStart, onGenerated, initialHow }) {
  const [kind, setKind] = useState("web");
  // How the test is created, a separate question from what it tests: record it
  // by hand, or describe it and have it written. Kept per dialog, not per kind,
  // so switching kinds does not silently flip it back.
  const [how, setHow] = useState(initialHow || "record");
  const [caps, setCaps] = useState(null); // null until the backend answers
  const [udid, setUdid] = useState(null);
  // "upload" installs an APK from this machine; "installed" picks one already on
  // the device. Upload is the default because a test usually targets the build
  // you have just produced, not something already sitting on the emulator.
  const [source, setSource] = useState("upload");
  const [pkg, setPkg] = useState("");
  const [apk, setApk] = useState(null); // { label, package, fileName, versionName }
  const [busy, setBusy] = useState(null); // human-readable stage while working
  const [pct, setPct] = useState(0);
  const [err, setErr] = useState(null);
  // The APK a refusal could be cured for by replacing the installed copy. Held
  // so the Replace button can resend it: the file input cannot be refilled.
  const [replaceable, setReplaceable] = useState(null);
  const fileRef = useRef(null);

  // Closing the dialog mid-probe must not write to a component that is gone.
  // Re-armed on the way in, not just cleared on the way out: StrictMode mounts,
  // unmounts and remounts, so a flag only ever set to false would stay false for
  // the real mount and silently discard the answer.
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // Re-runnable rather than a bare on-mount effect: booting an emulator
  // changes the answer, and so does attaching a device, so the dialog has to be
  // able to ask again without being closed and reopened.
  const probe = useCallback(async () => {
    const c = await mobileCapabilities();
    if (!alive.current) return c;
    setCaps(c);
    setUdid((cur) => cur || (c.devices && c.devices[0] ? c.devices[0].udid : null));
    return c;
  }, []);

  useEffect(() => {
    probe();
  }, [probe]);

  // Escape closes it, as it does every other overlay in here. Not while an APK
  // is uploading, though: the install is already running on the device and
  // closing would only lose the progress report for it.
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && !busy && onCancel();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [busy, onCancel]);

  // The probe lists apps for the first device only, so any other selected
  // device has its own list fetched. Keyed by device so a slow answer for one
  // that is no longer selected cannot show up under another.
  //
  // Read again, past the server's cache, whenever "Already on the device" is
  // chosen or ↻ is pressed: an app installed after this dialog opened (adb, the
  // Play Store, another tool) is exactly the one the tester is looking for.
  const [deviceApps, setDeviceApps] = useState(null); // { udid, apps }
  const [loadingApps, setLoadingApps] = useState(false);
  const firstUdid = caps && caps.devices && caps.devices[0] ? caps.devices[0].udid : null;
  const loadApps = useCallback((forUdid, fresh) => {
    if (!forUdid) return;
    setLoadingApps(true);
    mobileApps(forUdid, { fresh })
      .then((apps) => alive.current && setDeviceApps({ udid: forUdid, apps }))
      .catch(() => alive.current && setDeviceApps({ udid: forUdid, apps: [] }))
      .finally(() => alive.current && setLoadingApps(false));
  }, []);
  useEffect(() => {
    if (!udid || udid === firstUdid) return;
    loadApps(udid, false);
  }, [udid, firstUdid, loadApps]);

  const devices = (caps && caps.devices) || [];
  const appsForDevice =
    deviceApps && deviceApps.udid === udid ? deviceApps.apps : udid === firstUdid ? (caps && caps.apps) || [] : [];
  const installedApps = appsForDevice.filter(
    (a) => a.kind === "app" || /settings|calculator|contacts|clock/i.test(a.name),
  );

  // Upload, install, and read back what was installed. The package name comes
  // from the APK's own manifest — see the /apk route for why it cannot come from
  // the device.
  const chooseApk = async (file, replace = false) => {
    if (!file) return;
    setErr(null);
    setReplaceable(null);
    setApk(null);
    setPct(0);
    setBusy(`Uploading ${file.name}…`);
    try {
      const info = await installApk(
        file,
        udid,
        (p) => {
          setPct(p);
          // The install itself happens after the last byte lands, and on a large
          // APK that is the slower half — say so rather than sitting at 100%.
          if (p >= 100) setBusy(replace ? "Replacing the app on the device…" : "Installing on the device…");
        },
        { replace },
      );
      setApk(info);
      setPkg(info.package);
    } catch (e) {
      setErr(e.message);
      if (e.code === "replace-needed" && !replace) setReplaceable(file);
    } finally {
      setBusy(null);
      setPct(0);
    }
  };

  // Each source owns its own answer to "which app", so switching between them
  // has to drop the other one's. Otherwise picking an installed app and then
  // switching back to upload leaves Start enabled while the visible control
  // shows nothing selected.
  const pickSource = (next) => {
    setSource(next);
    setPkg(next === "upload" && apk ? apk.package : "");
    if (next !== "upload") loadApps(udid, true);
  };

  // An app picked from one device's list may not exist on another, and the
  // picker would go on showing it as chosen; an uploaded APK went to the old
  // device only. Either way the choice has to be made again.
  const pickDevice = (next) => {
    if (next === udid) return;
    setUdid(next);
    setApk(null);
    setPkg("");
    setErr(null);
    setReplaceable(null);
  };

  const mobileReady = kind === "mobile" && caps && caps.available && !!pkg && !busy;
  const canStart = kind === "mobile" ? mobileReady : true;

  // Order the kinds cycle through and are focused in — matches the radios'
  // visual order below.
  const KIND_ORDER = ["web", "api", "mobile", "load"];
  // A kind is blocked by the plan first, then by its engine being missing from
  // the server (Settings → Skills); the plan's reason says how to get it.
  const engineOf = Object.fromEntries(KIND_ORDER.map((k) => [k, kindEngine(k, engines)]));
  const kindBlocked = {
    web: null,
    api: apiBlocked,
    mobile: mobileBlocked || engineOf.mobile.blocked,
    load: loadBlocked || engineOf.load.blocked,
  };
  // A load test is configured, not recorded or written from a story.
  const isLoad = kind === "load";
  const fromStory = how === "story" && !isLoad;

  const start = () => {
    if (isLoad) return onStart({ engine: "load" });
    if (kind === "mobile") return onStart({ engine: "mobile", app: pkg, udid });
    // An API-only test still runs through the web (iframe) engine — it wants
    // the same-origin session cookie a prior UI sign-in step left behind, not
    // a browser of its own. `apiOnly` only tells the recorder to open with one
    // API step already in place instead of an empty canvas.
    onStart({ engine: "web", apiOnly: kind === "api" });
  };

  return (
    // Same guard as Escape: an upload in flight is not something a stray click
    // outside the card should throw away.
    <div style={REC.backdrop} onClick={() => !busy && onCancel()}>
      <div
        style={{ ...REC.modal, width: 620, maxWidth: "94vw", height: "auto", maxHeight: "90vh", overflow: "auto" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ ...REC.head, flexWrap: "wrap" }}>
          <span style={REC.recDot} />
          <span style={{ fontWeight: 800 }}>New test</span>
          {suitePath && (
            <span style={S.crumbChip} title={`This test case will be filed under ${suitePath}`}>
              <LayersIcon size={11} /> {suitePath}
            </span>
          )}
        </div>

        <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ fontSize: 12, color: "var(--tr-muted)", fontWeight: 700, letterSpacing: "0.06em" }}>
            WHAT ARE YOU TESTING?
          </div>
          <div
            role="radiogroup"
            aria-label="What are you testing?"
            // Skip a blocked option rather than land the arrow key on a
            // radio nobody can pick.
            onKeyDown={(e) => {
              if (!/^Arrow(Up|Down|Left|Right)$/.test(e.key)) return;
              e.preventDefault();
              const dir = e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 1;
              const at = KIND_ORDER.indexOf(kind);
              // Steps past every blocked kind, not just one: Mobile and Load
              // sit side by side and can both be blocked.
              let next = kind;
              for (let i = 1; i < KIND_ORDER.length; i++) {
                const candidate = KIND_ORDER[(at + dir * i + KIND_ORDER.length * i) % KIND_ORDER.length];
                if (!kindBlocked[candidate]) {
                  next = candidate;
                  break;
                }
              }
              setKind(next);
              const radios = e.currentTarget.querySelectorAll('[role="radio"]');
              const target = radios[KIND_ORDER.indexOf(next)];
              if (target) target.focus();
            }}
            style={{ display: "flex", flexDirection: "column", gap: 10 }}
          >
            <KindRadio
              value="web"
              title="🌐 Web app"
              blurb="Record in this browser, or drive a real Chromium, Firefox or WebKit on the backend."
              engine={engineOf.web.line}
              kind={kind}
              onPick={setKind}
            />
            <KindRadio
              value="api"
              title="🔌 API"
              blurb={
                apiBlocked ||
                "Test REST endpoints directly — method, headers, body, checks and extracted values. No UI steps required."
              }
              blocked={apiBlocked}
              engine={engineOf.api.line}
              kind={kind}
              onPick={setKind}
            />
            <KindRadio
              value="mobile"
              title="📱 Mobile app"
              blurb={
                kindBlocked.mobile ||
                "Record against a native Android or iOS app on a connected device or emulator, through Mobilewright. iOS needs a Mac."
              }
              blocked={kindBlocked.mobile}
              engine={engineOf.mobile.line}
              kind={kind}
              onPick={setKind}
            />
            <KindRadio
              value="load"
              title="📈 Load test"
              blurb={
                kindBlocked.load ||
                "Put URLs under load with virtual users, ramp-up and iterations, and get response times, error rates and throughput per URL."
              }
              blocked={kindBlocked.load}
              engine={engineOf.load.line}
              kind={kind}
              onPick={setKind}
            />
          </div>

          {!isLoad && (
          <div>
            <div style={REC.tagBarLabel}>HOW</div>
            <div role="radiogroup" aria-label="How to create the test" style={{ ...REC.pace, marginTop: 6 }}>
              {[
                { id: "record", label: "● Record" },
                { id: "story", label: "✨ From a user story" },
              ].map((o) => (
                <button
                  key={o.id}
                  type="button"
                  role="radio"
                  aria-checked={how === o.id}
                  disabled={!!busy}
                  onClick={() => setHow(o.id)}
                  style={{ ...REC.paceBtn, ...(how === o.id ? REC.paceBtnActive : {}) }}
                >
                  {o.label}
                </button>
              ))}
            </div>
          </div>
          )}


          {kind === "mobile" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {/* Say plainly what is missing rather than showing a dead Start
                  button — each cause has a different fix. */}
              {/* A missing device is the one blocker with a fix this UI can
                  perform, so it gets its own component; the rest (Mobilewright
                  not installed, a Node too old for it) can only be explained. */}
              {caps && !caps.available && (caps.blocker === "device" || caps.blocker === "adb") && (
                <DeviceStarter caps={caps} onStarted={probe} />
              )}
              {caps && !caps.available && !["device", "adb"].includes(caps.blocker) && (
                // dataWarn carries the side margins of the steps list it was
                // written for; in this padded column they read as a misaligned
                // inset against everything else.
                <div style={{ ...S.dataWarn, margin: 0, whiteSpace: "pre-wrap", alignItems: "flex-start" }}>
                  <span>⚠</span>
                  <span>{caps.reason}</span>
                </div>
              )}
              {caps && !caps.available && (caps.blocker === "device" || caps.blocker === "agent") && (
                // The device list is the one thing that changes without any
                // action here — an emulator finishes booting a few seconds after
                // it is launched — so offer a re-check rather than a reopen.
                <button
                  type="button"
                  onClick={probe}
                  style={{ ...S.btn, ...S.btnGhost, ...S.btnIcon, alignSelf: "flex-start" }}
                >
                  ↻ Check again
                </button>
              )}
              {!caps && (
                <div style={{ fontSize: 12, color: "var(--tr-dim)" }}>Checking for a device…</div>
              )}

              {caps && caps.available && (
                <>
                  <div>
                    <div style={REC.tagBarLabel}>DEVICE</div>
                    <div style={{ ...REC.pace, marginTop: 6, flexWrap: "wrap" }}>
                      {devices.map((d) => (
                        <button
                          key={d.udid}
                          type="button"
                          onClick={() => pickDevice(d.udid)}
                          title={d.udid}
                          style={{ ...REC.paceBtn, ...(udid === d.udid ? REC.paceBtnActive : {}) }}
                        >
                          📱 {d.model || d.udid}
                        </button>
                      ))}
                      <DeviceAdder
                        onStarted={async (avd) => {
                          await probe();
                          // Mobilewright lists an emulator by its AVD name, so
                          // the device just booted can be selected by it.
                          pickDevice(avd);
                        }}
                      />
                    </div>
                  </div>

                  <div>
                    <div style={REC.tagBarLabel}>APP</div>
                    <div style={{ ...REC.pace, marginTop: 6 }}>
                      <button
                        type="button"
                        onClick={() => pickSource("upload")}
                        style={{ ...REC.paceBtn, ...(source === "upload" ? REC.paceBtnActive : {}) }}
                      >
                        From this machine
                      </button>
                      <button
                        type="button"
                        onClick={() => pickSource("installed")}
                        style={{ ...REC.paceBtn, ...(source === "installed" ? REC.paceBtnActive : {}) }}
                      >
                        Already on the device
                      </button>
                    </div>
                  </div>

                  {source === "upload" ? (
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      {/* The browser never exposes a picked file's real path, so
                          the APK is uploaded and installed with adb rather than
                          handed to the device as a path. */}
                      {/* The UA styles both halves of a file input for a light
                          page — near-black filename text, a grey button — so on
                          this panel it needs its own colours. The button half
                          can only be reached from a stylesheet. */}
                      <input
                        ref={fileRef}
                        className="tr-file"
                        type="file"
                        accept=".apk,application/vnd.android.package-archive"
                        disabled={!!busy}
                        onChange={(e) => chooseApk(e.target.files && e.target.files[0])}
                        style={{ fontSize: 12.5, color: "var(--tr-text-2)", maxWidth: "100%" }}
                      />
                      {busy && (
                        <div style={{ fontSize: 12, color: "var(--tr-info)", fontWeight: 700 }}>
                          ⏳ {busy}
                          {pct > 0 && pct < 100 ? ` ${pct}%` : ""}
                        </div>
                      )}
                      {apk && (
                        <div style={{ fontSize: 12, color: "var(--tr-accent)", fontWeight: 700, lineHeight: 1.6 }}>
                          ✓ Installed {apk.label || appLabel(apk.package)}
                          {apk.versionName ? ` ${apk.versionName}` : ""}
                          <div style={{ color: "var(--tr-dim)", fontWeight: 600 }}>{apk.package}</div>
                        </div>
                      )}
                      <div style={{ fontSize: 11, color: "var(--tr-dim)", lineHeight: 1.5 }}>
                        An .apk only — an .aab or .apks bundle has to be turned into a universal
                        APK before any device can install it.
                      </div>
                    </div>
                  ) : (
                    <div style={{ display: "flex", gap: 6 }}>
                    <select
                      value={pkg}
                      onChange={(e) => setPkg(e.target.value)}
                      // paceBtn is a transparent segment inside a bordered
                      // group; standing alone this needs its own ground, or the
                      // dropdown list renders as the UA's white-on-nothing.
                      style={{
                        ...REC.paceBtn,
                        width: "100%",
                        background: "var(--tr-sunken)",
                        color: "var(--tr-text)",
                        border: "1px solid var(--tr-border-strong)",
                        padding: "8px 9px",
                      }}
                    >
                      <option value="">{loadingApps ? "reading the device's apps…" : "choose an app…"}</option>
                      {installedApps.map((a) => (
                        <option key={a.name} value={a.name}>
                          {/* The device's own name for the app ("Noodle QA") beats one
                              guessed from the package's last segment ("stage"). */}
                          {a.label && a.label !== a.name ? a.label : appLabel(a.name)} — {a.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => loadApps(udid, true)}
                      disabled={loadingApps || !udid}
                      title="Read the device's installed apps again"
                      aria-label="Refresh the app list"
                      style={{ ...REC.paceBtn, border: "1px solid var(--tr-border-strong)", padding: "6px 10px", flex: "none" }}
                    >
                      {loadingApps ? "…" : "↻"}
                    </button>
                    </div>
                  )}
                </>
              )}

              {err && (
                <div style={{ ...S.dataWarn, margin: 0, whiteSpace: "pre-wrap", alignItems: "flex-start" }}>
                  <span>⚠</span>
                  <span>{err}</span>
                </div>
              )}
              {/* Never automatic: replacing uninstalls the copy on the device,
                  and with it whatever logins and data the tester set up there. */}
              {replaceable && !busy && (
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    onClick={() => chooseApk(replaceable, true)}
                    style={{ ...REC.paceBtn, border: "1px solid var(--tr-border-strong)", padding: "6px 10px" }}
                  >
                    Replace the installed app
                  </button>
                  <span style={{ fontSize: 11, color: "var(--tr-dim)", lineHeight: 1.5 }}>
                    Uninstalls the copy on the device first, which wipes its data there (logins, settings).
                  </span>
                </div>
              )}
            </div>
          )}

          {/* After the mobile section, so a mobile story is written for the device
              and app chosen there. It has its own footer: its main button changes
              from Generate to Save as the draft arrives. */}
          {fromStory && (
            <StoryTestPanel
              kind={kind}
              defaultStart={projectUrl}
              onSwitchKind={setKind}
              kindBlocked={kindBlocked}
              projectName={suitePath ? suitePath.split(" › ")[0] : null}
              mobileTarget={{ app: pkg, udid }}
              onBusy={setBusy}
              onCancel={onCancel}
              onOpen={onGenerated}
            />
          )}
          {!fromStory && (
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 4 }}>
            <button type="button" style={{ ...S.btn, ...S.btnGhost }} onClick={onCancel}>
              Cancel
            </button>
            <button
              type="button"
              style={{
                ...S.btn,
                ...S.btnRec,
                opacity: canStart ? 1 : 0.45,
                cursor: canStart ? "pointer" : "not-allowed",
              }}
              disabled={!canStart}
              onClick={start}
              title={
                canStart
                  ? isLoad
                    ? "Open the load test form"
                    : "Open the recorder"
                  : kind === "mobile"
                    ? "Choose a device and an app first"
                    : ""
              }
            >
              {isLoad ? (
                "Set up load test"
              ) : (
                <>
                  <span style={S.recDotSm} /> Start recording
                </>
              )}
            </button>
          </div>
          )}
        </div>
      </div>
    </div>
  );
}

// One-line summary of a recorded step, matching the recorder's own step list.
function describeStep(st) {
  if (st.action === "api") return describeApi(st);
  if (st.action === "fill") return `"${st.value}" → ${st.label}`;
  if (st.action === "navigate") return st.url;
  if (st.action === "wait") return `pause ${fmtMs(st.ms)}`;
  if (st.action === "implicitWait") return `auto-wait budget → ${fmtMs(st.ms)}`;
  if (st.action === "scroll") return `${st.direction} ${st.amount}px`;
  if (st.action === "reload") return `reload ${st.url || "the page"}`;
  if (st.action === "hover") return `over ${st.label || st.text || st.selector || "element"}`;
  if (st.action === "upload")
    return `${st.name}${st.truncated ? " (placeholder — too large to store)" : ""}`;
  if (st.action === "assert")
    return st.assertType === "exists" ? `exists: ${st.label}` : `has "${st.expected}"`;
  return st.label;
}

// ---- tag editor ----------------------------------------------------------
// Tags on the selected test case, editable in place. The recorder has its own
// tag row for a test being authored; this is the one for a test that already
// exists, where reopening the recorder to add "@smoke" — and having to press
// Save afterwards, on a recording you did not otherwise touch — is enough
// friction that tests simply stay untagged.
//
// Always rendered, even with no tags: a row that appears only once a test is
// tagged is a control you cannot find until you no longer need it.
//
// The recorder uses this too, for the test case being authored — so a tag is
// added the same way whether the test already exists or is being recorded right
// now. Every change is committed to the caller immediately; the only local
// state is the half-typed tag in the box.
//
// `draftRef` lets a caller with a Save button see that half-typed tag. Blur
// commits it anyway, but a save must not depend on the browser having
// dispatched blur before click — a tag typed and then saved must survive, and
// noticing later that it did not is exactly the kind of loss nobody catches.
function TagEditor({ tags, onChange, draftRef, style }) {
  const [draft, setDraft] = useState("");
  if (draftRef) draftRef.current = draft;

  const add = (text) => {
    const next = [...tags];
    parseTags(text).forEach((tag) => {
      if (!next.includes(tag)) next.push(tag);
    });
    if (next.length !== tags.length) onChange(next);
  };
  const commit = () => {
    if (!draft.trim()) return;
    add(draft);
    setDraft("");
  };
  // A separator ends a tag, so a whole line can be typed or pasted straight
  // through without knowing that Enter is expected between them.
  const onInput = (value) => {
    if (!/[\s,]/.test(value)) return setDraft(value);
    const parts = value.split(/[\s,]+/);
    const tail = parts.pop(); // may still be half-typed — leave it in the box
    add(parts.join(" "));
    setDraft(tail);
  };

  return (
    <div style={{ ...S.tagRow, marginTop: 8, alignItems: "center", gap: 5, ...style }}>
      {tags.map((tag) => (
        <span key={tag} style={{ ...S.tagChipMd, ...S.tagChipEditable }}>
          {tagLabel(tag)}
          <button
            type="button"
            // mousedown, not click: the input's onBlur fires first and can
            // re-flow this row as a chip is committed, which moves the button
            // out from under the pointer before a click would complete.
            onMouseDown={(e) => {
              e.preventDefault();
              onChange(tags.filter((t) => t !== tag));
            }}
            style={S.tagChipX}
            title={`Remove ${tagLabel(tag)}`}
            aria-label={`Remove tag ${tagLabel(tag)}`}
          >
            ✕
          </button>
        </span>
      ))}
      <input
        value={draft}
        onChange={(e) => onInput(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commit();
          } else if (e.key === "Backspace" && !draft && tags.length) {
            // Nothing left to delete in the box, so delete the thing before it —
            // what every tag field does.
            onChange(tags.slice(0, -1));
          }
        }}
        onBlur={commit}
        placeholder={tags.length ? "add tag…" : "+ tag  (@smoke @regression)"}
        spellCheck={false}
        style={S.tagAddInput}
        aria-label="Tags for this test case"
      />
    </div>
  );
}

// ---- the test data editor ------------------------------------------------
// Sets on the left, the selected set's values on the right. A modal for the same
// reason User Settings is one: sending someone to another screen would unmount
// an in-progress recording, and naming a value is exactly the sort of thing you
// do in the middle of recording.
//
// Every edit writes straight through to storage, like a schedule and unlike a
// step edit. There is no Save button because there is nothing to cancel back to:
// a data set is a handful of strings, and a half-finished edit is far more likely
// to be lost to a closed tab than regretted.
function TestDataModal({ data, onChange, tests, onClose }) {
  const sets = data.sets;
  const [pickedId, setPickedId] = useState(() => setFor(data, {})?.id || null);
  const picked = sets.find((s) => s.id === pickedId) || sets[0] || null;

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const write = (nextSets, activeId) =>
    onChange({ sets: nextSets, activeId: activeId === undefined ? data.activeId : activeId });

  const patchSet = (id, patch) =>
    write(sets.map((s) => (s.id === id ? { ...s, ...patch } : s)));

  const addSet = () => {
    const name = (window.prompt("Name this data set — e.g. Staging patient") || "").trim();
    if (!name) return;
    const set = { id: `ds-${Date.now()}`, name, vars: [] };
    // The first set anyone makes becomes the live one; later ones do not steal
    // the selection from under the tests already using it.
    write([...sets, set], data.activeId || set.id);
    setPickedId(set.id);
  };

  // Copying is how the second environment gets made: the keys are the same and
  // only the values differ, so starting from a blank set means retyping the
  // names of everything.
  const duplicateSet = (set) => {
    const copy = {
      id: `ds-${Date.now()}`,
      name: `${set.name} copy`,
      vars: varsOf(set).map((v) => ({ ...v })),
      // The table comes with it. A copy made to point at another environment
      // wants the same cases run against it — that is the whole reason for
      // copying — and a copy that silently dropped them would look like the
      // rows had been lost rather than never taken.
      rows: rowsOf(set).map((r) => ({ ...r, id: `dr-${Date.now()}-${r.id}`, values: { ...rowValues(r) } })),
    };
    write([...sets, copy]);
    setPickedId(copy.id);
  };

  // How many tests would change behaviour, spelled out before the fact. A set
  // can be referred to by name from any number of recordings, and deleting one
  // does not break them loudly — they quietly start typing "{{email}}" into
  // forms.
  const deleteSet = (set) => {
    const pinned = tests.filter((t) => t.dataSetId === set.id).length;
    const keys = varsOf(set).length;
    const warning = pinned
      ? `\n\n${pinned} test${pinned === 1 ? "" : "s"} pin this set and will fall back to whichever set is live.`
      : "";
    if (!window.confirm(`Delete data set "${set.name}" and its ${keys} value${keys === 1 ? "" : "s"}?${warning}`))
      return;
    const rest = sets.filter((s) => s.id !== set.id);
    write(rest, data.activeId === set.id ? rest[0]?.id || null : data.activeId);
    if (pickedId === set.id) setPickedId(rest[0]?.id || null);
  };

  const setVars = (id, vars) => patchSet(id, { vars });

  const addVar = () => {
    if (!picked) return;
    setVars(picked.id, [...varsOf(picked), { key: "", value: "", secret: false }]);
  };

  // The key is normalised only on blur, not on every keystroke: folding as you
  // type fights the person typing — "first name" becomes "first_name" before the
  // space has finished being a space.
  const editVar = (i, patch) =>
    setVars(
      picked.id,
      varsOf(picked).map((v, k) => (k === i ? { ...v, ...patch } : v)),
    );

  const removeVar = (i) =>
    setVars(
      picked.id,
      varsOf(picked).filter((_, k) => k !== i),
    );

  // ---- rows ---------------------------------------------------------------
  // The columns of the table are the values marked "varies", in the order the
  // set declares them. There is deliberately no separate column list to manage:
  // a name exists once, in the values above, and marking it is what promotes it
  // to a column. Two lists of names would be two places to rename something.
  const cols = useMemo(() => rowKeys(picked), [picked]);
  const rows = rowsOf(picked);

  const setRows = (next) => patchSet(picked.id, { rows: next });

  const addRow = () => setRows([...rows, { id: `dr-${Date.now()}`, label: "", enabled: true, values: {} }]);

  const editRow = (i, patch) => setRows(rows.map((r, k) => (k === i ? { ...r, ...patch } : r)));

  // Cells are stored under the normalised key so a row written here and a row
  // arriving from a hand-edited export index the same way.
  const editCell = (i, key, value) =>
    editRow(i, { values: { ...rowValues(rows[i]), [key]: value } });

  const removeRow = (i) => setRows(rows.filter((_, k) => k !== i));

  // Copying a row is how the next case gets written: a table exists to vary one
  // field at a time, so starting from the row above beats starting from blank.
  const duplicateRow = (i) => {
    const copy = { ...rows[i], id: `dr-${Date.now()}`, values: { ...rowValues(rows[i]) } };
    setRows([...rows.slice(0, i + 1), copy, ...rows.slice(i + 1)]);
  };

  const enabledCount = rows.filter((r) => r.enabled !== false).length;

  // Grid template shared by the header and every row, so the columns line up.
  // `minmax(0, 1fr)` rather than `1fr`: a long value in a text input would
  // otherwise push the grid wider than the modal and take the delete button off
  // the edge of it.
  const rowGrid = { ...S.dataRowGrid, gridTemplateColumns: `22px 26px 130px repeat(${cols.length}, minmax(0, 1fr)) 26px 26px` };

  // Which keys a duplicate name would collide with, so the editor can say so
  // rather than silently letting the first one win at run time (see varMap).
  const dupes = useMemo(() => {
    const seen = new Set();
    const bad = new Set();
    varsOf(picked).forEach((v) => {
      const k = normKey(v.key);
      if (!k) return;
      if (seen.has(k)) bad.add(k);
      seen.add(k);
    });
    return bad;
  }, [picked]);

  return (
    <div style={S.setBackdrop} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div style={S.setCard} role="dialog" aria-modal="true" aria-label="Test data">
        <div style={S.setHead}>
          <DatabaseIcon size={15} />
          <span style={S.setTitle}>Test Data</span>
          <button onClick={onClose} style={S.setClose} title="Close" aria-label="Close test data" autoFocus>
            <XIcon size={13} />
          </button>
        </div>

        <div style={S.setBody}>
          <section style={S.setSection}>
            <div style={S.setRowHint}>
              A step can refer to a value by name — <code>{"{{email}}"}</code> — instead of the text
              that was typed while recording. Playback substitutes whatever the live set says, so one
              edit here changes every test that uses it, and an exported Playwright spec carries the
              same values.
            </div>
          </section>

          <section style={S.setSection}>
            <div style={S.setSectionLabel}>Data sets</div>
            {!sets.length ? (
              <div style={S.setRow}>
                <div style={S.setRowText}>
                  <div style={S.setRowName}>No data sets yet</div>
                  <div style={S.setRowHint}>
                    One set per environment is the usual shape — a staging login and a local one,
                    holding the same names with different values.
                  </div>
                </div>
                <button style={{ ...S.btn, ...S.btnAccent, ...S.btnIcon }} onClick={addSet}>
                  <PlusIcon size={12} /> New data set
                </button>
              </div>
            ) : (
              <div style={S.dataLayout}>
                <div style={S.dataSetList}>
                  {sets.map((s) => (
                    <button
                      key={s.id}
                      onClick={() => setPickedId(s.id)}
                      style={{ ...S.dataSetRow, ...(picked && s.id === picked.id ? S.dataSetRowOn : {}) }}
                      title={
                        s.id === data.activeId
                          ? `"${s.name}" is live — tests use it unless they pin another`
                          : `Show the values in "${s.name}"`
                      }
                    >
                      {/* The live set is marked, because which one is live is the
                          single fact that decides what every unpinned test does. */}
                      <span
                        style={{
                          ...S.ownerDotSm,
                          width: 7,
                          height: 7,
                          padding: 0,
                          background: s.id === data.activeId ? "var(--tr-accent)" : "#334155",
                          border: "none",
                        }}
                      />
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {s.name}
                      </span>
                      {/* Marks the sets that are tables. Which set is live
                          decides how many times every unpinned test runs, so a
                          list that showed only value counts would hide the one
                          difference that changes a run from 1 pass to 12. */}
                      {hasRows(s) && (
                        <span style={{ ...S.iterPill, marginLeft: "auto" }} title={`Runs ${iterationsOf(s).length} times — one per enabled row`}>
                          ×{iterationsOf(s).length}
                        </span>
                      )}
                      <span style={{ ...S.dataSetCount, marginLeft: hasRows(s) ? 6 : "auto" }}>{varsOf(s).length}</span>
                    </button>
                  ))}
                  <button style={{ ...S.dataToolBtn, justifyContent: "center", marginTop: 4 }} onClick={addSet}>
                    <PlusIcon size={10} /> New set
                  </button>
                </div>

                {picked && (
                  <div style={S.dataGrid}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10, flexWrap: "wrap" }}>
                      <input
                        value={picked.name}
                        onChange={(e) => patchSet(picked.id, { name: e.target.value })}
                        style={{ ...S.dataInput, width: 190, fontFamily: "inherit", fontWeight: 700 }}
                        aria-label="Data set name"
                      />
                      {picked.id === data.activeId ? (
                        <span style={S.roleChip}>live</span>
                      ) : (
                        <button
                          style={S.dataToolBtn}
                          onClick={() => write(sets, picked.id)}
                          title="Make this the set every test uses unless it pins another"
                        >
                          Make live
                        </button>
                      )}
                      <span style={{ flex: 1 }} />
                      <button style={S.dataToolBtn} onClick={() => duplicateSet(picked)} title="Copy this set's names and values into a new set">
                        <CopyIcon size={10} /> Duplicate
                      </button>
                      <button
                        style={{ ...S.dataToolBtn, color: "var(--tr-rec)", borderColor: "rgba(248,113,113,0.4)" }}
                        onClick={() => deleteSet(picked)}
                      >
                        <TrashIcon size={10} /> Delete set
                      </button>
                    </div>

                    {varsOf(picked).length > 0 && (
                      <div style={S.dataHeadRow}>
                        <span>Name</span>
                        <span>Value</span>
                        <span />
                        <span />
                        <span />
                      </div>
                    )}
                    {varsOf(picked).map((v, i) => (
                      <div key={i}>
                        <div style={S.dataVarRow}>
                          <input
                            value={v.key}
                            placeholder="email"
                            spellCheck={false}
                            onChange={(e) => editVar(i, { key: e.target.value })}
                            onBlur={(e) => editVar(i, { key: normKey(e.target.value) })}
                            style={{
                              ...S.dataInput,
                              ...(dupes.has(normKey(v.key)) ? { borderColor: "rgba(248,113,113,0.6)" } : {}),
                            }}
                            aria-label="Value name"
                          />
                          <input
                            value={v.value}
                            placeholder="priya@example.com"
                            spellCheck={false}
                            // A masked value would be unreadable to whoever is
                            // fixing it, so a secret is hidden the way a password
                            // field is — by the browser, and revealable.
                            type={v.secret ? "password" : "text"}
                            onChange={(e) => editVar(i, { value: e.target.value })}
                            style={S.dataInput}
                            aria-label={`Value for ${v.key || "this entry"}`}
                          />
                          {/* Promotes this value to a column of the row table
                              below. The value above stays as the one used when
                              the set has no rows at all, so marking something
                              and then adding no rows changes nothing — which is
                              what makes this safe to press to find out. */}
                          <button
                            onClick={() => editVar(i, { perRow: !v.perRow })}
                            // A secret cannot be a column: a row cell has no
                            // environment variable to hide behind, so it could
                            // only be written into the exported spec in plain
                            // text. rowKeys refuses it anyway; this stops the
                            // press that would look like it had worked.
                            disabled={!!v.secret}
                            style={{
                              ...S.dataSecretBtn,
                              ...(v.perRow && !v.secret ? S.dataVariesOn : {}),
                              ...(v.secret ? { opacity: 0.45, cursor: "not-allowed" } : {}),
                            }}
                            title={
                              v.secret
                                ? "A secret cannot vary by row — a row cell would have to be written into the exported spec in plain text. Unmark secret first."
                                : v.perRow
                                  ? "A column of the row table — each row supplies its own value, and the test runs once per row"
                                  : "Shared by every row. Mark it to give each row its own value for this name."
                            }
                            aria-pressed={!!v.perRow && !v.secret}
                          >
                            {v.perRow && !v.secret ? "varies" : "shared"}
                          </button>
                          <button
                            // Marking something secret drops it out of the row
                            // table in the same press, so the two flags can
                            // never both be set — including on a set that
                            // arrived from a hand-edited import with both.
                            onClick={() => editVar(i, { secret: !v.secret, ...(v.secret ? {} : { perRow: false }) })}
                            style={{ ...S.dataSecretBtn, ...(v.secret ? S.dataSecretOn : {}) }}
                            title={
                              v.secret
                                ? "Hidden in the steps list and reports, and left out of exported specs. Not encrypted — it is in this browser's storage as typed."
                                : "Mark as a secret: hidden on screen and replaced by an environment variable in exported specs"
                            }
                            aria-pressed={!!v.secret}
                          >
                            {v.secret ? "secret" : "plain"}
                          </button>
                          <button
                            onClick={() => removeVar(i)}
                            style={{ ...REC.toolBtn, color: "var(--tr-rec)" }}
                            title="Delete this value"
                            aria-label={`Delete ${v.key || "this entry"}`}
                          >
                            <TrashIcon size={11} />
                          </button>
                        </div>
                        {dupes.has(normKey(v.key)) && (
                          <div style={{ ...S.dataMissing, margin: "-2px 0 6px" }}>
                            two entries are called {`{{${normKey(v.key)}}}`} — only the first will be
                            used
                          </div>
                        )}
                      </div>
                    ))}
                    <button style={{ ...S.dataToolBtn, marginTop: 4 }} onClick={addVar}>
                      <PlusIcon size={10} /> Add value
                    </button>

                    {/* ---- the row table ---------------------------------
                        Only offered once something is marked "varies". A table
                        with no columns is a table with nothing to say, and
                        showing an empty grid to everyone who opens this modal
                        would make the common case — one set of values, one run
                        — look unfinished. */}
                    <div style={{ ...S.setSectionLabel, marginTop: 18 }}>Rows</div>
                    {!cols.length ? (
                      <div style={S.setRowHint}>
                        Mark a value above as <b>varies</b> to turn this set into a table. The test
                        then runs once per row — twelve logins, twelve results — instead of once.
                        Everything left as <b>shared</b> keeps its single value across every row, so
                        a base URL is written once rather than twelve times.
                      </div>
                    ) : (
                      <>
                        <div style={{ ...rowGrid, marginBottom: 4 }}>
                          <span />
                          <span />
                          <span style={S.dataRowHead}>Label</span>
                          {cols.map((key) => (
                            <span key={key} style={{ ...S.dataRowHead, fontFamily: mono, textTransform: "none" }}>
                              {`{{${key}}}`}
                            </span>
                          ))}
                          <span />
                          <span />
                        </div>

                        {rows.map((r, i) => {
                          const values = rowValues(r);
                          const off = r.enabled === false;
                          return (
                            <div key={r.id} style={{ ...rowGrid, opacity: off ? 0.45 : 1 }}>
                              <span style={S.dataRowNum}>{i + 1}</span>
                              {/* Skipping a row without deleting it. The row that
                                  reproduces a bug is worth keeping while the bug
                                  is open, and re-typing it later is how it stops
                                  being kept. */}
                              <input
                                type="checkbox"
                                checked={!off}
                                onChange={(e) => editRow(i, { enabled: e.target.checked })}
                                title={off ? "Skipped — this row will not run" : "Runs"}
                                aria-label={`Run row ${i + 1}`}
                                style={{ accentColor: "var(--tr-accent)", cursor: "pointer" }}
                              />
                              <input
                                value={r.label || ""}
                                placeholder={rowLabel(picked, r, i)}
                                onChange={(e) => editRow(i, { label: e.target.value })}
                                style={S.dataInput}
                                // Optional: the placeholder shows what the row
                                // will be called if nothing is typed, which for
                                // most rows reads better than anything would.
                                title="What this row is called in the report. Left blank, its values name it."
                                aria-label={`Label for row ${i + 1}`}
                              />
                              {cols.map((key) => (
                                <input
                                  key={key}
                                  value={values[key] == null ? "" : values[key]}
                                  onChange={(e) => editCell(i, key, e.target.value)}
                                  spellCheck={false}
                                  style={S.dataInput}
                                  aria-label={`${key} for row ${i + 1}`}
                                />
                              ))}
                              <button
                                onClick={() => duplicateRow(i)}
                                style={{ ...REC.toolBtn }}
                                title="Copy this row"
                                aria-label={`Copy row ${i + 1}`}
                              >
                                <CopyIcon size={11} />
                              </button>
                              <button
                                onClick={() => removeRow(i)}
                                style={{ ...REC.toolBtn, color: "var(--tr-rec)" }}
                                title="Delete this row"
                                aria-label={`Delete row ${i + 1}`}
                              >
                                <TrashIcon size={11} />
                              </button>
                            </div>
                          );
                        })}

                        <button style={{ ...S.dataToolBtn, marginTop: 4 }} onClick={addRow}>
                          <PlusIcon size={10} /> Add row
                        </button>

                        <div style={{ ...S.setRowHint, marginTop: 10 }}>
                          {rows.length === 0 ? (
                            <>
                              No rows yet — the set still runs once, using the values above. Add one
                              per case you want covered.
                            </>
                          ) : (
                            <>
                              A test using this set runs <b>{enabledCount}</b>{" "}
                              time{enabledCount === 1 ? "" : "s"}, once per enabled row, and reports
                              each separately. A blank cell means an empty value, not the shared one
                              — which is how "submit with no email" is written as a row.
                            </>
                          )}
                        </div>
                      </>
                    )}

                    <div style={{ ...S.setRowHint, marginTop: 12 }}>
                      Secrets are hidden on screen and exported as an environment variable rather
                      than written into the spec file. They are <b>not encrypted</b> — like every
                      other thing here they sit in this browser's storage as typed, so treat this as
                      keeping a password off a shared screen, not as protecting it.
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>

          <section style={S.setSection}>
            <div style={S.setSectionLabel}>Generated values</div>
            <div style={S.setRowHint}>
              These need no entry above — they produce a new value on every run, which is what lets a
              signup test pass twice. One value per run: <code>{"{{$email}}"}</code> in a form and the
              same token in a later assertion resolve to the same address.
            </div>
            <div style={{ marginTop: 8 }}>
              {DYNAMIC_TOKENS.map((t) => (
                <div key={t.token} style={S.dataTokenRow}>
                  <span style={{ fontFamily: mono, color: "var(--tr-accent)", flexShrink: 0 }}>{t.ref}</span>
                  <span style={{ color: "var(--tr-muted)", textAlign: "right" }}>{t.hint}</span>
                </div>
              ))}
            </div>
          </section>
        </div>

        <div style={S.setFoot}>
          <button style={{ ...S.btn, ...S.btnGhost }} onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

// ---- test data, per field ------------------------------------------------
// The strip under a step's value box. Three jobs, all of them about the gap
// between what a step says and what it will do:
//   * a literal offers to become a named value;
//   * a reference shows what it currently resolves to, since "{{email}}" says
//     nothing about whether the live set still has an email in it;
//   * a reference to a key nothing provides is called out here, where it can be
//     fixed, rather than at run time where it looks like the app's fault.
function DataFieldTools({ text, dataSet, onExtract, onInsert }) {
  const raw = typeof text === "string" ? text : "";
  const refs = useMemo(() => auditSteps([{ value: raw }], dataSet), [raw, dataSet]);
  // Frozen: stored values are substituted, dynamic tokens are left standing.
  // Their value is genuinely unknown until the run, and showing a sample here
  // would be inventing one.
  const preview = useMemo(() => {
    if (!hasRef(raw)) return null;
    return resolveStep({ value: raw }, makeResolver(dataSet, { frozen: true })).value;
  }, [raw, dataSet]);

  return (
    <div style={S.dataTools}>
      {preview == null ? (
        <button
          style={S.dataToolBtn}
          onClick={onExtract}
          disabled={!raw}
          title={
            raw
              ? "Move this value into test data and refer to it by name, so other tests can use it and changing it is one edit"
              : "Nothing to name yet — type a value first"
          }
        >
          <DatabaseIcon size={10} /> Use test data
        </button>
      ) : (
        <span style={S.dataPreview} title="What this step will use when it runs">
          → <span style={{ fontFamily: mono }}>{preview}</span>
        </span>
      )}
      {onInsert && (
        <select
          value=""
          onChange={(e) => e.target.value && onInsert(e.target.value)}
          style={S.dataTokenSelect}
          title="Insert a value generated fresh on every run — what makes a signup test runnable twice"
        >
          <option value="">+ generated…</option>
          {DYNAMIC_TOKENS.map((t) => (
            <option key={t.token} value={t.ref}>
              {t.label}
            </option>
          ))}
        </select>
      )}
      {refs.missing.length > 0 && (
        <span style={S.dataMissing}>
          no value for {refs.missing.map((k) => `{{${k}}}`).join(", ")}
        </span>
      )}
    </div>
  );
}

// ---- empty-list diagnostics ---------------------------------------------
// Shown instead of a bare "nothing here": tests are scoped to one origin, so
// the two questions worth answering are "which origin am I on" and "is the data
// there but unreadable". Both are facts, not guesses.
function StorageDiagnostics({ onRecover }) {
  const info = storageReport();
  const unreadable = info.bytes > 0;

  return (
    <div style={S.emptyState}>
      <div style={{ fontSize: 15, fontWeight: 700, color: "var(--tr-text-2)", marginBottom: 6 }}>
        No recorded tests on this origin
      </div>
      <div style={{ fontSize: 13, color: "var(--tr-dim)", maxWidth: 460, lineHeight: 1.6, marginBottom: 14 }}>
        Tests are stored per origin. If you previously ran the app on a different
        port or host, they are still safe there — open it and use{" "}
        <b style={{ color: "var(--tr-text-2)" }}>Export</b>, then{" "}
        <b style={{ color: "var(--tr-text-2)" }}>Import</b> here.
      </div>

      <div style={S.diagBox}>
        <div>
          <span style={S.diagKey}>origin </span>
          {info.origin || "(unknown)"}
        </div>
        <div>
          <span style={S.diagKey}>key    </span>
          {RECORDED_KEY}
        </div>
        <div>
          <span style={S.diagKey}>value  </span>
          {info.error
            ? `unreadable — ${info.error}`
            : info.raw === null
              ? "not present"
              : `${info.bytes} bytes present but no tests parsed`}
        </div>
      </div>

      {unreadable && (
        <div style={{ fontSize: 12.5, color: "var(--tr-warn)", marginTop: 10, maxWidth: 460 }}>
          There is data under that key that didn't parse into a test list. It has
          not been overwritten — check the browser console for the parse error.
        </div>
      )}

      {info.candidates.length > 0 && (
        <div style={{ marginTop: 16, width: "100%", maxWidth: 460 }}>
          <div style={{ fontSize: 12, color: "var(--tr-soft)", marginBottom: 8 }}>
            Found test-shaped data under other keys:
          </div>
          {info.candidates.map((c) => (
            <div key={c.key} style={S.diagCandidate}>
              <span style={{ fontFamily: mono, fontSize: 11.5, color: "var(--tr-text)", flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}>
                {c.key}
              </span>
              <span style={{ fontSize: 11.5, color: "var(--tr-dim)" }}>
                {c.tests.length} test{c.tests.length === 1 ? "" : "s"}
              </span>
              <button style={{ ...S.btn, ...S.btnRun, padding: "5px 10px", fontSize: 12 }} onClick={() => onRecover(c.tests)}>
                Recover
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// Hand a string to the browser as a file. Module scope rather than inside the
// runner: the CI/CD modal needs it too, and a second copy is the drift that ends
// with one of them writing the wrong mime type.
const download = (text, filename, type) => {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
};

// ---- test generation -----------------------------------------------------
// Recordings become code in ./testrunner/pom, as a Page Object Model: locators
// on a class per page, specs that name only methods. That module in turn asks
// ./testrunner/spec and ./testrunner/mobileSpec what a single step compiles to,
// so there is exactly one step-to-code mapping per runner. Two would drift the
// first time a new step action was added — silently, as code missing that step.
//
// Three callers share it: "Export spec" here, the recorder's live CODE view,
// and scripts/review-tests.js, which writes the conventional multi-file layout
// from Node.

// ---- paging one container's test cases -----------------------------------
// Deliberately quiet: this is not an action you take, it is a note on where
// you are in a list. So it reads as a caption with two buttons rather than as
// another row of the tree competing with the suites around it.
function TreePager({ page, pages, from, to, total, onPage }) {
  // The rail's ancestors toggle folds on click; a page turn must not also
  // collapse the suite it belongs to.
  const step = (delta) => (e) => {
    e.stopPropagation();
    onPage(Math.min(pages - 1, Math.max(0, page + delta)));
  };
  const atStart = page === 0;
  const atEnd = page >= pages - 1;
  return (
    <div style={S.pager} onClick={(e) => e.stopPropagation()}>
      <span style={S.pagerLabel}>
        {from}–{to} of {total}
      </span>
      <span style={{ flex: 1 }} />
      <button
        style={{ ...S.pagerBtn, opacity: atStart ? 0.3 : 1, cursor: atStart ? "default" : "pointer" }}
        disabled={atStart}
        onClick={step(-1)}
        title="Previous page of test cases"
        aria-label="Previous page of test cases"
      >
        <CaretIcon dir="left" />
      </button>
      <button
        style={{ ...S.pagerBtn, opacity: atEnd ? 0.3 : 1, cursor: atEnd ? "default" : "pointer" }}
        disabled={atEnd}
        onClick={step(1)}
        title="Next page of test cases"
        aria-label="Next page of test cases"
      >
        <CaretIcon dir="right" />
      </button>
    </div>
  );
}

// ---- the report ---------------------------------------------------------
/**
 * The projects rail collapsed: a slim strip carrying the control that
 * restores it, plus the project and test counts.
 *
 * A strip rather than nothing at all. Collapsing to zero width and floating
 * a re-open button over the report was the alternative, but that button's
 * position then depends on what the report happens to be showing, and a
 * control that moves is a control people stop finding. The strip gives it a
 * fixed edge to live on.
 *
 * @param {number} projects how many projects exist
 * @param {number} tests how many test cases exist
 * @param {() => void} onExpand re-opens the rail
 */
function RailStub({ projects, tests, onExpand }) {
  return (
    <div className="tr-railstub" style={S.railStub}>
      <button
        onClick={onExpand}
        style={{ ...S.pagerBtn, cursor: "pointer" }}
        title="Show the projects rail"
        aria-label="Show the projects rail"
      >
        <CaretIcon dir="right" />
      </button>
      <span className="tr-railstub-label" style={S.railStubLabel}>
        PROJECTS {projects} · {tests}
      </span>
    </div>
  );
}

// A Playwright-HTML-report-style view of the last playback: overall verdict,
// step timings, and the failure that stopped the run. Before a test has ever
// been played this degrades to a plain listing of its steps.

const fmtMs = (ms) =>
  ms == null ? "" : ms < 1000 ? `${ms}ms` : `${(ms / 1000).toFixed(ms < 10000 ? 2 : 1)}s`;

const fmtWhen = (ts) => {
  const diff = Date.now() - ts;
  if (diff < 60_000) return "just now";
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} min ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  return new Date(ts).toLocaleString();
};

/**
 * A wall-clock run stamp: date on the first line, time on the second.
 *
 * The reports table wants the real date and time, not fmtWhen's relative age —
 * rows there are read against each other, and "19 min ago" next to a dated row
 * cannot be compared without doing the arithmetic yourself. Stacked rather than
 * one line because the WHEN column is under 90px, where a single
 * toLocaleString() truncates exactly at the seconds.
 */
function RunStamp({ ts }) {
  const d = new Date(ts);
  return (
    <>
      <span style={{ display: "block" }}>{d.toLocaleDateString()}</span>
      <span style={{ display: "block", color: "var(--tr-dim)" }}>{d.toLocaleTimeString()}</span>
    </>
  );
}

// ---- run history ---------------------------------------------------------
// The last few runs as bars: height is duration relative to the slowest of
// them, colour is the outcome. Oldest on the left, so the row reads as time
// passing rather than as an unordered set.
function Sparkline({ runs, count = 5, height = 16 }) {
  const recent = runs.slice(0, count).reverse();
  const slowest = Math.max(1, ...recent.map((r) => r.durationMs || 0));
  return (
    <span
      style={{ ...S.spark, height }}
      title={`last ${recent.length} run${recent.length === 1 ? "" : "s"}, oldest first`}
    >
      {recent.map((r, i) => (
        <span
          key={i}
          style={{
            ...S.sparkBar,
            // A floor, not a true zero: a run that took no measurable time
            // still happened, and an invisible bar reads as a gap in history.
            height: `${Math.max(20, ((r.durationMs || 0) / slowest) * 100)}%`,
            background: r.status === "failed" ? "#ef4444" : "var(--theme-500)",
          }}
        />
      ))}
    </span>
  );
}

// The full history for the selected test, and the way you get at an earlier
// report. Every bar is a run you can open — which is the point of keeping
// them: comparing today's failure against the last time it passed is how you
// find what changed.
function RunHistoryStrip({ history, shownIdx, onPick }) {
  const stats = runStats(history);
  const slowest = Math.max(1, ...history.map((r) => r.durationMs || 0));
  // Index is newest-first; render reversed so time runs left to right.
  const ordered = history.map((r, i) => ({ r, i })).reverse();
  return (
    <div style={S.histBar}>
      <span style={S.histLabel}>
        <HistoryIcon size={13} /> History
      </span>
      <div style={S.histTrack}>
        {ordered.map(({ r, i }) => (
          <button
            key={i}
            onClick={() => onPick(i)}
            style={{ ...S.histBtn, ...(i === shownIdx ? S.histBtnActive : {}) }}
            title={`${fmtWhen(r.startedAt)} — ${r.status} in ${fmtMs(r.durationMs)}${
              i === 0 ? " (latest)" : ""
            }`}
            aria-label={`Show the run from ${fmtWhen(r.startedAt)}, ${r.status}`}
            aria-pressed={i === shownIdx}
          >
            <span
              style={{
                ...S.histBarInner,
                height: `${Math.max(22, ((r.durationMs || 0) / slowest) * 100)}%`,
                background: r.status === "failed" ? "#ef4444" : "var(--theme-500)",
              }}
            />
          </button>
        ))}
      </div>
      <span style={{ flex: 1 }} />
      {stats.flaky && (
        <span style={S.flakyChip} title={`${stats.failed} of the last ${stats.total} runs failed`}>
          flaky
        </span>
      )}
      <span style={S.histStat}>
        {stats.passed}/{stats.total} passed
      </span>
      {/* Only offered when you have actually gone back — otherwise it is a
          button that does nothing, sitting next to one that does. */}
      {shownIdx > 0 && (
        <button style={{ ...S.btn, ...S.btnGhost, padding: "4px 10px", fontSize: 11.5 }} onClick={() => onPick(0)}>
          ↩ Latest
        </button>
      )}
    </div>
  );
}

// Where a run happened, spelled out. "" is not a Playwright engine — it
// is this very browser driving an iframe — and conflating the two would make a
// report claim a cross-browser result it never had.
const runBrowserTitle = (id) =>
  id === ""
    ? "Ran in this browser,  (iframe engine)"
    : `Ran in ${browserLabel(id)} on the backend (real browser engine)`;

function Report({ test, report }) {
  // Failure evidence is stored apart from the report (IndexedDB — see
  // trShots.js), so it is fetched when a report is actually looked at. null
  // means "still loading"; an empty bundle means "this run has none", which is
  // what every passing run looks like, along with runs from before this existed
  // and runs whose shot has since been pruned.
  const reportId = report ? report.id : null;

  // A data-driven run holds one set of step results per row rather than one for
  // the run — see the note where the report is built. Everything below renders
  // exactly one of them, which is what let the rest of this panel stay as it
  // was: the strip picks which, and the step list never learns that rows exist.
  const iterations = (report && report.iterations) || null;
  const [iterIdx, setIterIdx] = useState(0);

  // Open on the first row that failed. A twelve-row report is opened to find
  // out which input broke it, and landing on row 1 — green, like most of them —
  // hides that answer behind eleven clicks.
  useEffect(() => {
    if (!iterations) return;
    const firstBad = iterations.findIndex((it) => it.status === "failed");
    setIterIdx(firstBad >= 0 ? firstBad : 0);
    // Keyed on the run, not on `iterations`: a new array identity every render
    // would reset the selection the moment anyone clicked another row.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reportId]);

  // Clamped on read for the same reason the run history is: a report with fewer
  // rows than the one before it must not leave the selection past the end.
  const shownIter = iterations ? iterations[Math.min(iterIdx, iterations.length - 1)] : null;

  // Without a run, show the recorded steps as "not yet run".
  const rows = shownIter
    ? shownIter.steps
    : report
      ? report.steps
      : test.steps.map((st) => ({
          verb: stepVerb[st.action] || st.action,
          label: describeStep(st),
          status: "idle",
          durationMs: null,
          error: null,
        }));

  const [shots, setShots] = useState(null);
  const [zoom, setZoom] = useState(null); // { shot, css, title } shown full size
  useEffect(() => {
    setShots(null);
    if (!reportId) return undefined;
    let live = true;
    loadShots(reportId).then((bundle) => {
      if (live) setShots(bundle || { css: null, steps: {} });
    });
    return () => {
      live = false;
    };
  }, [reportId]);
  // Looking at a different run must not leave the previous run's picture open.
  useEffect(() => setZoom(null), [reportId]);

  const counts = rows.reduce((acc, r) => ({ ...acc, [r.status]: (acc[r.status] || 0) + 1 }), {});
  const slowest = Math.max(1, ...rows.map((r) => r.durationMs || 0));
  const failed = report && report.status === "failed";

  return (
    <>
      <div style={{ ...S.reportBar, borderColor: report ? (failed ? "#7f1d1d" : "var(--theme-900)") : "var(--tr-border)" }}>
        {report ? (
          <>
            <span style={{ ...S.verdict, background: failed ? "#ef4444" : "var(--theme-500)", color: "#fff" }}>
              {failed ? "✕ Failed" : "✓ Passed"}
            </span>
            <span style={S.reportStat}>
              <b style={{ color: "var(--tr-pass)" }}>{counts.passed || 0}</b> passed
            </span>
            {counts.failed > 0 && (
              <span style={S.reportStat}>
                <b style={{ color: "var(--tr-rec)" }}>{counts.failed}</b> failed
              </span>
            )}
            {counts.skipped > 0 && (
              <span style={S.reportStat}>
                <b style={{ color: "var(--tr-soft)" }}>{counts.skipped}</b> skipped
              </span>
            )}
            {/* Never folded into the pass count. A run that only stayed green
                because two locators rewrote themselves is a different thing
                from one that stayed green on its own, and the difference is
                exactly what a reviewer needs to see from here. */}
            {report.healed > 0 && (
              <span style={S.reportStat}>
                <b style={{ color: "var(--tr-pick)" }}>{report.healed}</b> healed
              </span>
            )}
            {/* How many rows passed, which for a data-driven run is the
                headline — the step counts beside it belong to whichever single
                row is open below. */}
            {iterations && (
              <span style={S.reportStat} title="Rows of the data set that passed">
                <b style={{ color: iterations.every((it) => it.status === "passed") ? "var(--tr-pass)" : "var(--tr-rec)" }}>
                  {iterations.filter((it) => it.status === "passed").length}/{iterations.length}
                </b>{" "}
                rows
              </span>
            )}
            <span style={{ flex: 1 }} />
            {/* Which browser produced this verdict. Absent on runs recorded
                before the report carried it — say nothing rather than guess
                Chromium, which would be a claim about a run nobody watched. */}
            {report.browser && (
              <span style={S.browserChip} title={runBrowserTitle(report.browser)}>
                {(() => {
                  const Glyph = browserIconFor(report.browser);
                  return <Glyph size={11} />;
                })()}
                {report.browser === "" ? "" : browserLabel(report.browser)}
              </span>
            )}
            <span style={S.reportStat}>{fmtMs(report.durationMs)}</span>
            <span style={{ ...S.reportStat, color: "var(--tr-muted)" }}>{fmtWhen(report.startedAt)}</span>
          </>
        ) : (
          <>
            <span style={{ ...S.verdict, background: "var(--tr-border)", color: "var(--tr-soft)" }}>◌ Not run</span>
            <span style={S.reportStat}>Press ▶ Play to run this test and produce a report.</span>
          </>
        )}
      </div>

      {/* One chip per row of the data set this run was driven by. The whole
          point of a table is comparing rows, so they are laid out side by side
          and the verdict travels with the label — which row failed is readable
          without opening any of them. */}
      {iterations && (
        <div style={S.iterStrip}>
          <span style={{ ...S.reportStat, color: "var(--tr-muted)", flexShrink: 0 }}>
            <DatabaseIcon size={11} />{" "}
            {report.dataSet ? report.dataSet : "rows"}
          </span>
          {iterations.map((it, k) => {
            const bad = it.status === "failed";
            return (
              <button
                key={it.index}
                onClick={() => setIterIdx(k)}
                style={{
                  ...S.iterChip,
                  ...(k === Math.min(iterIdx, iterations.length - 1) ? S.iterChipOn : {}),
                  ...(bad ? { borderColor: "rgba(248,113,113,0.5)" } : {}),
                }}
                title={`Row ${it.index + 1}: ${it.label} — ${bad ? "failed" : "passed"} in ${fmtMs(it.durationMs)}`}
              >
                <span style={{ color: bad ? "var(--tr-rec)" : "var(--tr-pass)", fontWeight: 800 }}>
                  {bad ? "✕" : "✓"}
                </span>
                <span
                  style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                >
                  {it.label}
                </span>
              </button>
            );
          })}
        </div>
      )}

      <div style={S.steps}>
        {rows.map((r, i) => {
          const color = ACTION_COLORS[r.verb] || "#94a3b8";
          return (
            <div key={i} style={S.stepRow}>
              <div style={S.stepGutter}>
                {report ? <StatusIcon status={r.status} /> : <span style={S.stepNum}>{String(i + 1).padStart(2, "0")}</span>}
                {i < rows.length - 1 && <div style={S.stepLine} />}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={S.stepTop}>
                  <span style={{ ...S.actionTag, color, borderColor: `color-mix(in srgb, ${color} 33%, transparent)` }}>{r.verb}</span>
                  <span
                    style={{
                      ...S.stepName,
                      opacity: r.status === "skipped" ? 0.45 : 1,
                      color: r.status === "failed" ? "var(--tr-rec)" : "var(--tr-text)",
                    }}
                  >
                    {r.label}
                  </span>
                  <span style={{ flex: 1 }} />
                  {r.healed && (
                    <span
                      style={S.healChip}
                      title={
                        `Self-healed: ${r.healed.why}` +
                        (r.healed.from ? `

was   ${r.healed.from}` : "") +
                        `
now   ${r.healed.to || r.healed.selector}` +
                        `

The repaired locator has been saved to this test, with the old one kept behind it.`
                      }
                    >
                      ✚ healed
                    </span>
                  )}
                  {r.holdMs > 0 && (
                    <span style={S.holdChip} title="Explicit hold after this step, excluded from the step time">
                      ⏳ +{fmtMs(r.holdMs)} hold
                    </span>
                  )}
                  {r.durationMs != null && (
                    <>
                      <span className="tr-durtrack" style={S.durTrack}>
                        <span
                          style={{
                            ...S.durBar,
                            width: `${Math.max(4, (r.durationMs / slowest) * 100)}%`,
                            background: r.status === "failed" ? "#ef4444" : "var(--tr-border-strong)",
                          }}
                        />
                      </span>
                      <span style={S.dur}>{fmtMs(r.durationMs)}</span>
                    </>
                  )}
                </div>
                {r.error && (
                  <div style={S.errBox}>
                    <span style={S.errText}>{r.error}</span>
                    <CopyButton text={r.error} title="Copy this error message" />
                  </div>
                )}
                {/* The page as it stood when this step failed — nothing here on
                    a step that passed. Below the error, not above: the message
                    says what went wrong, the picture says what it looked like. */}
                {/* Only the iteration that actually failed carries a shot —
                    the store holds one per run — and `r.shot` is how this row
                    knows whether it is that one. Reading shots.steps[i] alone
                    would show row 1 the picture row 7 produced. */}
                <StepShot
                  shot={r.shot && shots ? shots.steps[i] : null}
                  css={shots && shots.css}
                  loading={!!r.shot && shots === null}
                  expected={!!r.shot}
                  onOpen={() =>
                    setZoom({
                      shot: shots.steps[i],
                      css: shots.css,
                      title: `${String(i + 1).padStart(2, "0")} · ${r.verb} — ${r.label}`,
                    })
                  }
                />
              </div>
            </div>
          );
        })}
      </div>

      {zoom && (
        <ShotLightbox
          shot={zoom.shot}
          css={zoom.css}
          title={zoom.title}
          onClose={() => setZoom(null)}
        />
      )}
    </>
  );
}

// ---- copying text out ----------------------------------------------------

// A failure message is the one string in this UI nobody wants to retype — it
// goes into a ticket, a chat thread or a search box. Selecting it by hand means
// dragging across a pre-wrapped block that can be several lines tall, and
// catching the surrounding chrome along the way.
function CopyButton({ text, label = "Copy", title = "Copy to clipboard" }) {
  // "done" and "failed" are transient confirmations rather than state the rest
  // of the UI cares about, so they live here and clear themselves.
  const [result, setResult] = useState(null); // null | "done" | "failed"
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = async () => {
    const ok = await writeClipboard(text);
    setResult(ok ? "done" : "failed");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setResult(null), ok ? 1400 : 2600);
  };

  const tone =
    result === "done" ? "var(--tr-pass)" : result === "failed" ? "var(--tr-soft)" : "inherit";
  return (
    <button
      type="button"
      onClick={copy}
      // The row this sits in is not clickable, but the lightbox and step rows
      // around it are — a copy must never also open something.
      onMouseDown={(e) => e.stopPropagation()}
      style={{ ...S.copyBtn, color: tone, borderColor: result === "done" ? "color-mix(in srgb, var(--tr-pass) 34%, transparent)" : undefined }}
      title={result === "failed" ? "Could not reach the clipboard — select the text and copy it" : title}
      aria-label={title}
    >
      {result === "done" ? <CheckIcon size={11} /> : <CopyIcon size={11} />}
      {result === "done" ? "Copied" : result === "failed" ? "Blocked" : label}
    </button>
  );
}

// ---- failure evidence ----------------------------------------------------
// A thumbnail of the page as it stood when a step failed — the only step a run
// photographs. Two very different things arrive here looking the same: a JPEG
// from the real browser, and a DOM snapshot that has to be *rendered* to be seen
// (see trShots.js).
//
// A snapshot is an iframe carrying the app's entire stylesheet, so it is built
// only once scrolled near. One failure per run makes that cheap either way, but
// a report opened straight from a suite pass should not pay for it before anyone
// has scrolled down to look.
const THUMB_W = 280;

function StepShot({ shot, css, loading, expected, onOpen }) {
  const boxRef = useRef(null);
  const [near, setNear] = useState(false);

  useEffect(() => {
    const node = boxRef.current;
    if (!node || typeof IntersectionObserver !== "function") {
      setNear(true); // no observer — render everything rather than nothing
      return undefined;
    }
    const obs = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setNear(true)),
      { rootMargin: "300px" },
    );
    obs.observe(node);
    return () => obs.disconnect();
  }, []);

  // Nothing was captured (a passing step, a run recorded before shots existed,
  // an unreadable cross-origin frame). Say nothing rather than leave a gap.
  if (!expected && !shot) return null;

  const w = (shot && shot.w) || 1280;
  const h = (shot && shot.h) || 800;
  const scale = THUMB_W / w;
  const frame = { width: THUMB_W, height: Math.round(h * scale) };

  if (loading) return <div ref={boxRef} style={{ ...S.shotBox, ...frame }} />;
  if (!shot)
    return (
      <div ref={boxRef} style={S.shotNote} title="Screenshots are only kept for the newest few runs">
        screenshot no longer stored
      </div>
    );
  if (shot.tooBig)
    return (
      <div ref={boxRef} style={S.shotNote}>
        snapshot too large to store ({Math.round(shot.tooBig / 1024)}KB of markup)
      </div>
    );

  return (
    <button
      ref={boxRef}
      onClick={onOpen}
      style={{ ...S.shotBox, ...frame }}
      title={
        shot.kind === KIND_IMAGE
          ? "Screenshot of the real browser when this step failed — click to enlarge"
          : "DOM snapshot of the page when this step failed — click to enlarge and inspect"
      }
      aria-label="Show what the page looked like when this step failed"
    >
      {near &&
        (shot.kind === KIND_IMAGE ? (
          <img src={shot.dataUrl} alt="" style={S.shotImg} />
        ) : (
          <SnapshotFrame shot={shot} css={css} scale={scale} />
        ))}
      <span style={S.shotKind}>{shot.kind === KIND_IMAGE ? "screenshot" : "snapshot"}</span>
    </button>
  );
}

// A DOM snapshot, rendered at the size it was captured at and scaled down to
// fit. `sandbox="allow-same-origin"` and nothing else: no scripts, no forms, no
// navigation — but readable from here, which is how the scroll position the page
// had at capture time is put back.
function SnapshotFrame({ shot, css, scale, interactive = false }) {
  return (
    <iframe
      title="page snapshot"
      sandbox="allow-same-origin"
      srcDoc={snapshotSrcDoc(shot, css)}
      onLoad={(e) => {
        try {
          e.currentTarget.contentWindow.scrollTo(shot.sx || 0, shot.sy || 0);
        } catch {
          /* the snapshot is still worth showing unscrolled */
        }
      }}
      style={{
        width: shot.w || 1280,
        height: shot.h || 800,
        border: 0,
        background: "#fff",
        transform: `scale(${scale})`,
        transformOrigin: "top left",
        // A thumbnail is a picture; only the enlarged view is for scrolling
        // around in, and even there nothing inside can be clicked.
        pointerEvents: interactive ? "auto" : "none",
      }}
    />
  );
}

// One shot, as large as the window allows. Escape or a click outside closes it —
// the same two ways out as every other overlay in here.
function ShotLightbox({ shot, css, title, onClose }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const w = shot.w || 1280;
  // Fit the width, never magnify: a 900px screenshot blown up to 1600 is just
  // blur where detail is the entire point.
  const avail = Math.min(window.innerWidth - 80, w);
  const scale = Math.min(1, avail / w);

  return (
    <div style={S.lightbox} onClick={onClose}>
      <div style={S.lightboxPanel} onClick={(e) => e.stopPropagation()}>
        <div style={S.lightboxHead}>
          <span style={S.lightboxTitle} title={title}>
            {title}
          </span>
          <span style={S.lightboxMeta}>
            {shot.kind === KIND_IMAGE ? "screenshot" : "DOM snapshot"} · {w}×{shot.h || 800}
          </span>
          <button style={S.noticeClose} onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
        <div style={S.lightboxBody}>
          {shot.kind === KIND_IMAGE ? (
            <img src={shot.dataUrl} alt={title} style={{ width: Math.round(w * scale), display: "block" }} />
          ) : (
            <div
              style={{
                width: Math.round(w * scale),
                height: Math.round((shot.h || 800) * scale),
                overflow: "hidden",
              }}
            >
              <SnapshotFrame shot={shot} css={css} scale={scale} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ---- account -------------------------------------------------------------
// The signed-in user, top right. Their picture when the account has one,
// initials when it does not, and a generic figure when nobody is signed in.
// Everything comes from AuthContext, which is also what the rest of the app
// reads, so signing out anywhere updates this too.
const initialsOf = (name) =>
  String(name || "")
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

// The picture chosen at registration, kept as a data URL alongside the rest of
// the account (see NewRegistration). A hosted URL would work here too — this
// only ever becomes an <img src>.
const photoOf = (user) => (user && user.profilePicture) || null;

// The avatar circle, in px. One number rather than two, because the style and
// the face drawn inside it have to agree: the initials are scaled from it.
const AVATAR_PX = 48;

/**
 * What goes inside the avatar circle: the user's picture, their initials, or a
 * generic figure when nobody is signed in.
 *
 * A component rather than a helper because a picture can fail to load — a data
 * URL truncated by a full storage quota, a hosted one that 404s — and falling
 * back to the initials then needs state that the three places drawing an avatar
 * must not each keep for themselves.
 *
 * The circle itself stays with the caller (S.avatar), so this fills whatever
 * button or span it is dropped into.
 *
 * @param {object|null} user the signed-in user, or null.
 * @param {number} size the circle being drawn into, in px. Only the initials
 *   read it, so that they fill the same proportion of it at every size.
 */
function AvatarFace({ user, size = AVATAR_PX }) {
  const src = photoOf(user);
  // Reset when the picture changes: a failure belongs to one image, not to
  // whoever signs in after it.
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [src]);

  if (src && !broken) {
    return (
      <img
        src={src}
        alt=""
        onError={() => setBroken(true)}
        // The photo is stored at whatever resolution it was uploaded at (see
        // NewRegistration: the file goes straight to a data URL), so a full
        // camera picture is being drawn into a circle a few dozen pixels wide.
        // Chrome's default downscaler is a fast one and leaves that visibly
        // soft; "high-quality" asks for the good filter instead, which is the
        // whole of the difference between a mushy thumbnail and a sharp one.
        // decoding="async" only keeps a large source off the paint path.
        decoding="async"
        style={{
          width: "100%",
          height: "100%",
          objectFit: "cover",
          borderRadius: 999,
          display: "block",
          imageRendering: "high-quality",
        }}
      />
    );
  }
  const initials = initialsOf(displayName(user));
  return initials ? (
    <span style={{ fontSize: size * 0.37 }}>{initials}</span>
  ) : (
    <UserIcon size={Math.round(size * 0.5)} />
  );
}

// How much of this origin's localStorage quota the runner is using. Worth
// showing: a full quota is the one failure that stops a recording being saved
// at all (see persistRecorded), and until now the only way to learn you were
// near it was to lose a test to it. Failure screenshots are not counted —
// those live in IndexedDB (see trShots) and are not billed to this quota.
const runnerBytes = () => {
  try {
    let total = 0;
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith("testrunner.")) continue;
      total += key.length + (localStorage.getItem(key) || "").length;
    }
    return total;
  } catch {
    return null; // storage disabled — say nothing rather than guess
  }
};

/**
 * What the whole origin is using, and what is using most of it.
 *
 * The recorder's own figure above answers "how much are my tests costing me".
 * This answers the question that actually stops people: the quota belongs to
 * the origin, not to this feature, so a recording can fail to save because of
 * something else entirely — and until now nothing on this screen would say so.
 *
 * Observed for real: an account with a large profile photo could not be signed
 * in, because writing the session exceeded the quota. The session no longer
 * carries the photo (see context/AuthContext), but the directory of registered
 * users still does, and it is usually the biggest thing here.
 *
 * @returns {{total: number, biggest: {key: string, bytes: number}|null}|null}
 */
const originStorage = () => {
  try {
    let total = 0;
    let biggest = null;
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;
      const bytes = key.length + (localStorage.getItem(key) || "").length;
      total += bytes;
      if (!biggest || bytes > biggest.bytes) biggest = { key, bytes };
    }
    return { total, biggest };
  } catch {
    return null;
  }
};

const fmtBytes = (n) => {
  if (n == null) return "unavailable";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
};

// ---- user settings -------------------------------------------------------
// Opened from the account menu. A modal rather than a route: every preference
// here belongs to the runner page itself, and sending someone to another screen
// to flip the theme would unmount the recorder — losing an in-progress
// recording to change a setting is not a trade anybody would make.
//
// This shows the preferences that already exist and are already persisted
// (theme, headed/headless) in one place, so they can be found by looking for
// "settings" rather than by knowing which top-bar toggle to hunt for. The
// account block above them is read-only: identity comes from AuthContext and is
// changed where you signed in, not here.
/**
 * The team on this account's seats.
 *
 * A seat can be held for an address that has not registered yet, which is the
 * ordinary way a team is filled — somebody is added, and signs up afterwards.
 * The row says which, because "invited" and "using it" are different states and
 * only one of them is a person who can log in.
 *
 * @param {{blocked: string|null}} props the plan's refusal, or null.
 */
function TeamPanel({ blocked }) {
  const [members, setMembers] = useState(null);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const load = useCallback(() => {
    if (blocked) return;
    getTeam()
      .then(setMembers)
      .catch((err) => {
        setMembers([]);
        setError(err.message);
      });
  }, [blocked]);

  useEffect(load, [load]);

  const add = async () => {
    if (!email.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await addTeamMember(email.trim());
      setEmail("");
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const drop = async (member) => {
    if (!window.confirm(`Remove ${member.memberEmail} from the team?`)) return;
    setError(null);
    try {
      await removeTeamMember(member.memberEmail);
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  if (blocked) return <div style={S.setRowHint}>{blocked}</div>;

  return (
    <>
      <div style={S.setRowHint}>
        Accounts that belong to this one. A seat can be held for somebody who has not registered
        yet — they join the team when they sign up with that address.
      </div>

      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <input
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && add()}
          placeholder="colleague@example.com"
          spellCheck={false}
          style={{ ...S.dataInput, flex: 1, fontFamily: "inherit" }}
          aria-label="Email of the member to add"
        />
        <button
          style={{ ...S.btn, ...S.btnAccent, opacity: busy ? 0.5 : 1 }}
          disabled={busy}
          onClick={add}
        >
          {busy ? "Adding…" : "Add"}
        </button>
      </div>

      {members === null ? (
        <div style={S.setRowHint}>Reading…</div>
      ) : !members.length ? (
        <div style={S.setRowHint}>Nobody on the team yet.</div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          {members.map((m) => (
            <div key={m.memberEmail} style={S.setRow}>
              <div style={S.setRowText}>
                <div style={S.setRowName}>{m.name || m.memberEmail}</div>
                <div style={S.setRowHint}>
                  {m.name ? m.memberEmail + " · " : ""}
                  {!m.registered
                    ? "invited — has not registered yet"
                    : m.canSignIn
                      ? "on " + (m.plan || "no plan")
                      : "registered, but sign-in is switched off"}
                </div>
              </div>
              <button style={{ ...S.btn, ...S.btnGhost }} onClick={() => drop(m)}>
                Remove
              </button>
            </div>
          ))}
        </div>
      )}

      {error && (
        <div style={{ ...S.dataWarn, margin: 0 }}>
          <span>⚠</span>
          <span>{error}</span>
        </div>
      )}
    </>
  );
}

/**
 * API tokens: a credential CI carries instead of a browser session.
 *
 * The token is shown once and never again — the server keeps only a hash of it.
 * That is stated on screen rather than left to be discovered, because the
 * moment it can be copied is the only moment it exists.
 *
 * @param {{blocked: string|null}} props the plan's refusal, or null.
 */
function TokensPanel({ blocked }) {
  const [tokens, setTokens] = useState(null);
  const [name, setName] = useState("");
  const [issued, setIssued] = useState(null); // the plaintext, until dismissed
  const [error, setError] = useState(null);

  const load = useCallback(() => {
    if (blocked) return;
    getTokens()
      .then(setTokens)
      .catch((err) => {
        setTokens([]);
        setError(err.message);
      });
  }, [blocked]);

  useEffect(load, [load]);

  const issue = async () => {
    setError(null);
    try {
      const { secret } = await createToken(name.trim() || "CI");
      setIssued(secret);
      setName("");
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const kill = async (token) => {
    if (!window.confirm(`Revoke "${token.name}"? Anything using it stops working immediately.`))
      return;
    setError(null);
    try {
      await revokeToken(token.id);
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  if (blocked) return <div style={S.setRowHint}>{blocked}</div>;

  return (
    <>
      <div style={S.setRowHint}>
        Send one as <code>Authorization: Bearer …</code> and this API answers as your account,
        with no browser session. A token is as powerful as the account that issued it — issue one
        per job, and revoke it rather than sharing it.
      </div>

      {issued && (
        <div style={{ ...S.setRow, flexDirection: "column", alignItems: "stretch", gap: 6 }}>
          <div style={{ ...S.setRowName, color: "var(--tr-warn)" }}>
            Copy this now — it is not shown again
          </div>
          <div style={{ display: "flex", gap: 6 }}>
            <input
              readOnly
              value={issued}
              onFocus={(e) => e.target.select()}
              style={{ ...S.dataInput, flex: 1 }}
              aria-label="The new API token"
            />
            <CopyButton text={issued} title="Copy this token" />
            <button style={{ ...S.btn, ...S.btnGhost }} onClick={() => setIssued(null)}>
              Done
            </button>
          </div>
        </div>
      )}

      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && issue()}
          placeholder="What is it for? e.g. GitHub Actions"
          style={{ ...S.dataInput, flex: 1, fontFamily: "inherit" }}
          aria-label="Name for the new token"
        />
        <button style={{ ...S.btn, ...S.btnAccent }} onClick={issue}>
          Issue token
        </button>
      </div>

      {tokens === null ? (
        <div style={S.setRowHint}>Reading…</div>
      ) : !tokens.length ? (
        <div style={S.setRowHint}>No tokens issued.</div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          {tokens.map((t) => (
            <div key={t.id} style={S.setRow}>
              <div style={S.setRowText}>
                <div style={{ ...S.setRowName, opacity: t.revokedAt ? 0.55 : 1 }}>
                  {t.name} <span style={{ fontFamily: mono, color: "var(--tr-muted)" }}>…{t.tail}</span>
                </div>
                <div style={S.setRowHint}>
                  {t.revokedAt
                    ? "revoked " + new Date(t.revokedAt).toLocaleDateString()
                    : (t.lastUsedAt
                        ? "last used " + fmtWhen(new Date(t.lastUsedAt).getTime())
                        : "never used") +
                      " · issued " + new Date(t.createdAt).toLocaleDateString()}
                </div>
              </div>
              {!t.revokedAt && (
                <button
                  style={{ ...S.btn, ...S.btnGhost, color: "var(--tr-rec)" }}
                  onClick={() => kill(t)}
                >
                  Revoke
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {error && (
        <div style={{ ...S.dataWarn, margin: 0 }}>
          <span>⚠</span>
          <span>{error}</span>
        </div>
      )}
    </>
  );
}

/**
 * What this account and its team have been doing.
 *
 * A read of the audit log the app already keeps, scoped server-side to this
 * account and its members. Nothing new is recorded for it — which is the point:
 * a log written specially for a paid feature is a log that only records what
 * somebody thought to bill for.
 *
 * @param {{blocked: string|null}} props the plan's refusal, or null.
 */
function ActivityPanel({ blocked }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (blocked) return;
    getActivity({ limit: 50 })
      .then((d) => setRows(d.activity))
      .catch((err) => {
        setRows([]);
        setError(err.message);
      });
  }, [blocked]);

  if (blocked) return <div style={S.setRowHint}>{blocked}</div>;

  return (
    <>
      <div style={S.setRowHint}>
        What this account and its team have done — registrations, profile changes and the other
        actions the app records. Newest first.
      </div>
      {rows === null ? (
        <div style={S.setRowHint}>Reading…</div>
      ) : !rows.length ? (
        <div style={S.setRowHint}>
          Nothing recorded for this account yet.
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 2, maxHeight: 220, overflowY: "auto" }}>
          {rows.map((r) => (
            <div key={r.id} style={{ display: "flex", gap: 8, fontSize: 11.5, padding: "3px 0" }}>
              <span style={{ fontFamily: mono, color: "var(--tr-muted)", flexShrink: 0 }}>
                {new Date(r.created_at + "Z").toLocaleString()}
              </span>
              <span style={{ color: "var(--tr-text-2)", fontWeight: 600 }}>{r.action}</span>
              <span style={{ color: "var(--tr-dim)", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {(r.payload && (r.payload.email || r.payload.patientName)) || ""}
              </span>
            </div>
          ))}
        </div>
      )}
      {error && (
        <div style={{ ...S.dataWarn, margin: 0 }}>
          <span>⚠</span>
          <span>{error}</span>
        </div>
      )}
    </>
  );
}

/** A small status chip: green for ready, amber for needs attention. */
function StatusPill({ ok, children }) {
  return <span style={{ ...S.roleChip, ...(ok ? {} : S.pillWarn) }}>{children}</span>;
}

/** A panel's loading or error line, or null once there is data to show. */
function loadState({ loading, error, data }) {
  if (error) return <div style={{ ...S.dataWarn, margin: 0 }}><span>⚠</span><span>{error}</span></div>;
  if (loading && !data) return <div style={S.setRowHint}>Loading…</div>;
  return null;
}

/** LLM: which model generates tests, and whether the server can call it. */
function LlmPanel() {
  const info = useLoaded(getLlmInfo);
  const d = info.data;
  return (
    loadState(info) || (
      <div style={S.setGroup}>
        <SettingRow name="Provider" hint="Who runs the model.">
          <span style={S.setValue}>{d.provider}</span>
        </SettingRow>
        <SettingRow name="Model" hint="Used for every story-to-test generation.">
          <span style={S.setValue}>{d.model}</span>
        </SettingRow>
        <SettingRow name="Reasoning effort" hint="Higher effort picks elements and endpoints more carefully, and takes longer.">
          <span style={S.setValue}>{d.effort}</span>
        </SettingRow>
        <SettingRow
          name="API key"
          hint={d.configured ? "Set on the server. The key itself is never sent to the browser." : <>Set <code>ANTHROPIC_API_KEY</code> on the backend to turn on AI test generation.</>}
        >
          <StatusPill ok={d.configured}>{d.configured ? "Configured" : "Not configured"}</StatusPill>
        </SettingRow>
        <SettingRow name="Used for" hint={d.usedFor.join(". ") + "."} />
      </div>
    )
  );
}

/** Skills: the automation engines the backend runs tests with, and their versions. */
function EnginesPanel() {
  const info = useLoaded(getEngines);
  return (
    loadState(info) || (
      <div style={S.setGroup}>
        {info.data.map((e) => (
          <EngineRow key={e.id} engine={e} />
        ))}
      </div>
    )
  );
}

/**
 * One engine and its installed version. Installing a newer release is a Super
 * Admin action, so this dialog says who does it and where rather than
 * offering a second way in.
 */
function EngineRow({ engine: e }) {
  const u = e.update;
  return (
    <SettingRow
      name={<><EngineLogo id={e.id} />{e.name}</>}
      hint={
        <>
          {engineHint(e)}
          {u && (
            <span style={{ display: "block", marginTop: 4, color: "var(--tr-accent)" }}>
              Update available: {u.latest} ({u.kind}). A Super Admin installs it from Super Admin → Settings → Skills.
            </span>
          )}
        </>
      }
    >
      {e.version ? <span style={S.setValue}>v{e.version}</span> : <StatusPill ok={false}>Not installed</StatusPill>}
    </SettingRow>
  );
}

// The services the Connectors tab lists: the catalog id that stores the
// credential, and the key loadConnectors reports its status under. Names and
// hints are here, not taken from the catalog, because only a Super Admin can
// read the catalog and everyone sees these rows.
const RUNNER_SERVICES = [
  { id: "anthropic", status: "claude", name: "Anthropic Claude", hint: "Writes test cases and runnable tests from user stories. See LLM." },
  { id: "qase", status: "qase", name: "Qase", hint: "Pushes generated test cases into your Qase projects." },
  { id: "sheets", status: "sheets", name: "Google Sheets", hint: "Syncs the app's collections to a spreadsheet, both ways." },
];

/** A connection test's outcome, in a line. */
function ConnectorResult({ result, error }) {
  const ok = result && result.ok && !error;
  const text = error || (result && result.detail);
  if (!text) return null;
  return (
    <span role="status" style={{ fontSize: 12.5, fontWeight: 600, marginRight: "auto", color: ok ? "var(--tr-pass)" : "var(--tr-rec)" }}>
      {ok ? "✓ " : "✕ "}
      {text}
    </span>
  );
}

/**
 * The Connect/Edit form for one service, shown under its row. Saving makes the
 * credential live on the server at once; no restart. `api` is the scope it
 * saves to, as for ConnectorActions.
 */
function ConnectorFormPanel({ entry, connection, onCancel, onSaved, api }) {
  const { busy, result, error, run, inputProps } = useConnectorForm(entry, connection, onSaved, api);
  const dim = (on) => ({ opacity: on ? 1 : 0.5 });
  return (
    <form
      style={{ ...S.setGroupPad, borderTop: "1px solid var(--tr-border)", background: "var(--tr-panel-2)" }}
      onSubmit={(e) => {
        e.preventDefault();
        run("save");
      }}
    >
      {entry.fields.map((f) => (
        <label key={f.key} style={S.setField}>
          <span style={S.setLabel}>
            {f.label}
            {!f.required && <span style={{ fontWeight: 400, color: "var(--tr-dim)" }}> (optional)</span>}
          </span>
          <input style={S.setInput} {...inputProps(f)} />
          {f.help && <span style={S.setRowHint}>{f.help}</span>}
        </label>
      ))}
      <div style={{ display: "flex", alignItems: "center", gap: 10, justifyContent: "flex-end", flexWrap: "wrap" }}>
        <ConnectorResult result={result} error={error} />
        <button type="button" style={{ ...S.btn, ...S.btnGhost, ...dim(!busy) }} onClick={onCancel} disabled={!!busy}>
          Cancel
        </button>
        <button type="button" style={{ ...S.btn, ...S.btnGhost, ...dim(!busy) }} onClick={() => run("test")} disabled={!!busy}>
          {busy === "test" ? "Testing…" : "Test connection"}
        </button>
        <button type="submit" style={{ ...S.btn, ...S.btnAccent, ...dim(!busy) }} disabled={!!busy}>
          {busy === "save" ? "Saving…" : connection ? "Save changes" : "Connect"}
        </button>
      </div>
    </form>
  );
}

/**
 * A connection's actions: Connect (or Override, when only the server's env var
 * sets it up), and Test / Edit / Disconnect once a credential has been saved.
 * `api` is which scope they act on: the server default unless given, or the
 * account's own keys (myConnectors).
 */
function ConnectorActions({ entry, connection, configured, encryptionReady, onEdit, onChanged, api = serverConnectors, connectLabel }) {
  const [busy, setBusy] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [outcome, setOutcome] = useState(null);
  const btn = (on = true) => ({ ...S.btn, ...S.btnGhost, padding: "6px 11px", fontSize: 12, opacity: on ? 1 : 0.5 });

  const act = async (kind) => {
    setBusy(kind);
    setOutcome(null);
    try {
      if (kind === "test") setOutcome(await api.test(entry.id));
      else {
        await api.remove(entry.id);
        setConfirming(false);
        onChanged();
      }
    } catch (err) {
      setOutcome({ ok: false, detail: err.message });
    } finally {
      setBusy(null);
    }
  };

  if (!connection) {
    return (
      <button
        type="button"
        style={configured ? btn(encryptionReady) : { ...S.btn, ...S.btnAccent, padding: "6px 12px", fontSize: 12, opacity: encryptionReady ? 1 : 0.5 }}
        disabled={!encryptionReady}
        title={
          !encryptionReady
            ? "Set CONNECTOR_SECRET_KEY on the server first"
            : configured
              ? `Save a credential here to use instead of ${entry.envVars[0]}`
              : `Connect ${entry.name}`
        }
        onClick={onEdit}
      >
        {connectLabel || (configured ? "Override" : "Connect")}
      </button>
    );
  }
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 6 }}>
      {confirming ? (
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={S.setRowHint}>Disconnect and delete the saved credential?</span>
          <button type="button" style={btn(!busy)} onClick={() => setConfirming(false)} disabled={!!busy}>
            Keep
          </button>
          <button type="button" style={{ ...btn(!busy), color: "var(--tr-rec)" }} onClick={() => act("remove")} disabled={!!busy}>
            {busy === "remove" ? "Disconnecting…" : "Disconnect"}
          </button>
        </div>
      ) : (
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button type="button" style={btn(!busy)} onClick={() => act("test")} disabled={!!busy}>
            {busy === "test" ? "Testing…" : "Test"}
          </button>
          <button type="button" style={btn(!busy)} onClick={onEdit} disabled={!!busy}>
            Edit
          </button>
          <button type="button" style={{ ...btn(!busy), color: "var(--tr-rec)" }} onClick={() => setConfirming(true)} disabled={!!busy}>
            Disconnect
          </button>
        </div>
      )}
      {outcome && <ConnectorResult result={outcome} />}
    </div>
  );
}

const deploy = {
  row: { display: "flex", alignItems: "center", gap: 14, padding: "16px 18px", flexWrap: "wrap" },
  tile: (color) => ({
    width: 40,
    height: 40,
    borderRadius: 10,
    flexShrink: 0,
    display: "grid",
    placeItems: "center",
    fontSize: 12,
    fontWeight: 800,
    letterSpacing: "0.04em",
    color,
    background: `color-mix(in srgb, ${color} 14%, transparent)`,
    border: `1px solid color-mix(in srgb, ${color} 35%, transparent)`,
  }),
  body: { flex: "1 1 280px", minWidth: 0, display: "flex", flexDirection: "column", gap: 4 },
  title: { display: "flex", alignItems: "center", gap: 8, fontSize: 13.5, fontWeight: 700, color: "var(--tr-text)" },
  tag: {
    fontSize: 10,
    fontWeight: 700,
    letterSpacing: "0.06em",
    textTransform: "uppercase",
    color: "var(--tr-dim)",
    border: "1px solid var(--tr-border)",
    borderRadius: 999,
    padding: "1px 7px",
  },
  hint: { fontSize: 12, color: "var(--tr-dim)" },
  url: {
    marginTop: 4,
    fontFamily: mono,
    fontSize: 11.5,
    color: "var(--tr-text-2)",
    background: "var(--tr-sunken)",
    border: "1px solid var(--tr-border)",
    borderRadius: 6,
    padding: "5px 8px",
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
  },
  actions: { display: "flex", gap: 8, alignItems: "center", flexShrink: 0 },
  side: { display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 8, flexShrink: 0 },
};

const STATUS_TONE = { ok: "var(--tr-pass)", bad: "var(--tr-rec)", warn: "var(--tr-warn)" };

/** A part's live status and the version serving, e.g. "● Live · v 2313e8f · up 3 h". */
function DeployStatusLine({ status: st }) {
  const color = STATUS_TONE[st.tone];
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 11.5, whiteSpace: "nowrap" }} title={st.detail || undefined}>
      <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontWeight: 700, color }}>
        <span style={{ width: 7, height: 7, borderRadius: 4, background: color }} />
        {st.label}
      </span>
      {st.version && (
        <span style={{ fontFamily: mono, color: "var(--tr-text-2)", background: "var(--tr-sunken)", border: "1px solid var(--tr-border)", borderRadius: 5, padding: "1px 6px" }}>
          {st.version}
        </span>
      )}
      {/* A failure's detail is an error message: too long for the line, so it stays in the tooltip. */}
      {st.detail && st.tone !== "bad" && <span style={{ color: "var(--tr-dim)" }}>{st.detail}</span>}
    </div>
  );
}

/**
 * Deployments: a link to each host's deploy dashboard. Everyone signed in can
 * open them; only a Super Admin can change where they point, and the server
 * enforces the same (PUT /api/settings/deployments).
 *
 * @param {{canEdit: boolean}} props
 */
function DeploymentsPanel({ canEdit }) {
  const { info, editing, draft, setDraft, busy, error, startEdit, cancel, save } = useDeployments();

  // Above the loading/error state, so a failed check can be retried from here.
  const refresh = (
    <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 8 }}>
      {info.loadedAt && <span style={S.setRowHint}>Checked {new Date(info.loadedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>}
      <button
        type="button"
        onClick={info.reload}
        disabled={info.loading}
        title="Check each host's live status and version again"
        style={{ ...S.btn, display: "inline-flex", alignItems: "center", gap: 6, opacity: info.loading ? 0.6 : 1 }}
      >
        <Icon size={13}>
          <path d="M21 12a9 9 0 1 1-2.6-6.4" />
          <path d="M21 4v5h-5" />
        </Icon>
        {info.loading ? "Refreshing…" : "Refresh"}
      </button>
    </div>
  );

  const state = loadState(info);
  if (state) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {refresh}
        {state}
      </div>
    );
  }
  const { deployments, editable } = info.data;
  const mayEdit = canEdit && editable;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {refresh}
      {canEdit && !editable && (
        <div style={{ ...S.dataWarn, margin: 0 }}>
          <span>⚠</span>
          <span>These links cannot be changed until the server has a database (DATABASE_URL).</span>
        </div>
      )}
      <div style={S.setGroup}>
        {DEPLOY_PARTS.map((p, i) => {
          const d = deployments[p.id];
          return (
            <div key={p.id} style={{ ...deploy.row, borderTop: i ? "1px solid var(--tr-border)" : "none" }}>
              <div style={deploy.tile(p.color)} aria-hidden="true">
                {p.tier}
              </div>
              <div style={deploy.body}>
                <div style={deploy.title}>
                  {p.host}
                  <span style={deploy.tag}>{p.layer}</span>
                  {d.custom && <span style={{ ...deploy.tag, color: "var(--tr-accent)", borderColor: "var(--tr-accent-line)" }}>Custom link</span>}
                </div>
                <div style={deploy.hint}>{p.hint}</div>
                {editing === p.id ? (
                  <form
                    style={{ display: "flex", gap: 8, marginTop: 6, flexWrap: "wrap" }}
                    onSubmit={(e) => {
                      e.preventDefault();
                      save(p.id, draft.trim());
                    }}
                  >
                    <input
                      autoFocus
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      onKeyDown={(e) => e.key === "Escape" && cancel()}
                      placeholder="https://"
                      spellCheck={false}
                      style={{ ...S.dataInput, flex: "1 1 320px", fontFamily: mono, fontSize: 12 }}
                      aria-label={`${p.host} deploy dashboard link`}
                    />
                    <button type="submit" style={{ ...S.btn, ...S.btnAccent, opacity: busy ? 0.5 : 1 }} disabled={busy}>
                      {busy ? "Saving…" : "Save"}
                    </button>
                    <button type="button" style={{ ...S.btn, ...S.btnGhost }} onClick={cancel}>
                      Cancel
                    </button>
                  </form>
                ) : (
                  // The server sends no url to anyone but a Super Admin.
                  <div style={{ ...deploy.url, ...(d.url ? {} : { color: "var(--tr-dim)", fontFamily: "inherit", display: "flex", alignItems: "center", gap: 6 }) }} title={d.url || undefined}>
                    {d.url || (
                      <>
                        <LockIcon size={11} />
                        Link visible to Super Admins only
                      </>
                    )}
                  </div>
                )}
              </div>
              {editing !== p.id && (
                <div style={deploy.side}>
                <DeployStatusLine status={deployStatus(p.id, info.data)} />
                <div style={deploy.actions}>
                  {mayEdit && d.custom && (
                    <button type="button" style={{ ...S.btn, ...S.btnGhost }} disabled={busy} onClick={() => save(p.id, "")} title="Go back to the built-in link">
                      Reset
                    </button>
                  )}
                  {mayEdit && (
                    <button
                      type="button"
                      style={{ ...S.btn, ...S.btnGhost }}
                      onClick={() => startEdit(p.id, d.url)}
                    >
                      Edit
                    </button>
                  )}
                  {canEdit ? (
                    <a
                      href={d.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ ...S.btn, ...S.btnGhost, ...S.btnIcon, textDecoration: "none" }}
                      title={`Open the ${p.host} deploys in a new tab`}
                    >
                      View deploys
                      <Icon size={12}>
                        <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
                      </Icon>
                    </a>
                  ) : (
                    // A button rather than a link with no href: it can be truly
                    // disabled, and it says why on hover.
                    <button
                      type="button"
                      disabled
                      style={{ ...S.btn, ...S.btnGhost, ...S.btnIcon, opacity: 0.5, cursor: "not-allowed" }}
                      title="Only a Super Admin can open the deploy dashboards"
                    >
                      <LockIcon size={12} />
                      View deploys
                    </button>
                  )}
                </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
      {error && (
        <div style={{ ...S.dataWarn, margin: 0 }}>
          <span>⚠</span>
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}

// The pill for which key an account's requests use. "none" is Optional, not a
// warning: bringing a key is a choice, and the service is simply off without one.
const KEY_IN_USE = { personal: "Your key", company: "Team key", default: "Default key", none: "Optional" };

/** One line on where a service's key comes from, for the account looking at it. */
function keySourceLine({ using, mine, company }, sharedWith) {
  if (using === "personal") {
    const by = mine && mine.connectedBy ? `, connected by ${mine.connectedBy}` : "";
    const team = sharedWith ? ` Your team (${sharedWith} ${sharedWith === 1 ? "member" : "members"}) uses it too, unless they add their own.` : "";
    return `Using your own key${by}.${team}`;
  }
  if (using === "company") return `Using your team's key, from ${company.owner}. Add your own to use your account instead.`;
  if (using === "default") return "Using the server's default key. Add your own to use your organisation's account instead.";
  return company ? `Optional: add your own key, or ask ${company.owner} to add a team key.` : "Optional: add your own key to turn this on.";
}

/**
 * The apps a Super Admin connected for everyone (Jira, Slack, Groq and so on),
 * read-only: what each is, who added it and when. Services that already have
 * their own row above (Claude, Qase, Sheets) are left out. A Super Admin sees
 * the same list, headed as what they have connected and everyone can see; they
 * manage it in Super Admin → Settings → Connectors.
 */
function ProvidedApps({ apps, isAdmin }) {
  const shown = apps.filter((a) => !RUNNER_SERVICES.some((svc) => svc.id === a.id));
  if (!shown.length) return null;
  return (
    <div style={S.setSection}>
      <div style={S.setSectionLabel}>{isAdmin ? "Connected apps · visible to every user" : "Added by your Super Admin"}</div>
      <div style={S.setGroup}>
        {shown.map((a) => (
          <SettingRow
            key={a.id}
            name={
              <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                <ConnectorIcon id={a.id} name={a.name} size={22} />
                {a.name}
                <span style={{ fontWeight: 400, color: "var(--tr-dim)" }}>· {a.category}</span>
              </span>
            }
            hint={
              <>
                {a.description}
                <span style={{ display: "block", marginTop: 2 }}>
                  Added{a.connectedBy ? ` by ${a.connectedBy}` : ""}
                  {a.updatedAt ? ` on ${new Date(a.updatedAt).toLocaleDateString()}` : ""}.
                </span>
              </>
            }
          >
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <span style={S.roleChip}>Provided</span>
              {/* Never tested is not shown as failing: it may well work. */}
              {a.working === false && <StatusPill ok={false}>Failing</StatusPill>}
            </div>
          </SettingRow>
        ))}
      </div>
    </div>
  );
}

/**
 * Connectors: each outside service, whether it is set up, and what it is for.
 * Below them, the apps a Super Admin connected for everyone (ProvidedApps).
 *
 * Claude and Qase take a key per account: anyone signed in can add their own,
 * a team owner's key serves the whole team, and the server default (a Super
 * Admin's connection, else the env var) covers everyone else -- so for a
 * customer these rows are optional, never "not configured". Sheets has only
 * the server default. Super Admins also get the server-default controls; other
 * roles never see them, and /api/connectors refuses them anyway.
 */
function ConnectorsPanel({ canManage }) {
  const info = useLoaded(loadConnectors);
  const mine = useLoaded(getMyConnectors);
  const admin = useLoaded(() => (canManage ? getConnectors() : Promise.resolve(null)));
  const [editing, setEditing] = useState(null); // "<id>:mine" | "<id>:server"
  const d = info.data;
  const optionalPill = { ...S.roleChip, color: "var(--tr-dim)", background: "transparent", border: "1px solid var(--tr-border-strong)" };
  // Unknown (the status call failed) is shown as such, not as "not configured".
  const pill = (ok) =>
    ok == null ? <StatusPill ok={false}>Unavailable</StatusPill> : <StatusPill ok={ok}>{ok ? "Connected" : "Not configured"}</StatusPill>;
  const changed = () => {
    setEditing(null);
    info.reload();
    mine.reload();
    admin.reload();
  };

  const state = loadState(info);
  if (state) return state;
  const manage = canManage && admin.data;

  // The server default's controls: the actions beside a row, and the form under it.
  // For a service with personal keys d[status] is the caller's effective key, so
  // it says nothing about the env var; only for Sheets does it describe the server.
  const serverOf = (svc, own) => {
    const entry = manage && admin.data.catalog.find((c) => c.id === svc.id);
    const connection = (manage && admin.data.connections.find((c) => c.id === svc.id)) || null;
    const configured = d[svc.status];
    const source = connection
      ? `Connected here${connection.connectedBy ? ` by ${connection.connectedBy}` : ""}.`
      : !entry
        ? null
        : own
          ? `Not saved here, so the server's ${entry.envVars[0]} applies when it is set.`
          : configured
            ? `Set by the server's environment (${entry.envVars[0]}).`
            : null;
    const key = `${svc.id}:server`;
    return {
      entry,
      source,
      actions: entry && editing !== key && (
        <ConnectorActions
          entry={entry}
          connection={connection}
          configured={!own && !!configured}
          encryptionReady={admin.data.encryptionReady}
          onEdit={() => setEditing(key)}
          onChanged={changed}
        />
      ),
      form: entry && editing === key && (
        <ConnectorFormPanel entry={entry} connection={connection} onCancel={() => setEditing(null)} onSaved={changed} />
      ),
    };
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {mine.error && (
        <div style={{ ...S.dataWarn, margin: 0 }}>
          <span>⚠</span>
          <span>Your own keys are unavailable: {mine.error}</span>
        </div>
      )}
      {canManage && admin.error && (
        <div style={{ ...S.dataWarn, margin: 0 }}>
          <span>⚠</span>
          <span>Connecting is unavailable: {admin.error}</span>
        </div>
      )}
      {((manage && !admin.data.encryptionReady) || (mine.data && !mine.data.encryptionReady)) && (
        <div style={{ ...S.dataWarn, margin: 0 }}>
          <span>⚠</span>
          <span>
            Keys cannot be saved from here until the server has an encryption key. Set <code>CONNECTOR_SECRET_KEY</code>{" "}
            (for example from <code>openssl rand -base64 32</code>) and restart the backend.
          </span>
        </div>
      )}
      <div style={S.setGroup}>
        {RUNNER_SERVICES.map((svc) => {
          const own = mine.data && mine.data.services.find((s) => s.entry.id === svc.id);
          const server = serverOf(svc, own);
          const mineKey = `${svc.id}:mine`;
          return (
            // The wrapper (row + its forms) breaks .tr-setrow's sibling rule, so it draws the divider itself.
            <div key={svc.id} style={{ borderTop: svc === RUNNER_SERVICES[0] ? "none" : "1px solid var(--tr-border)" }}>
              <SettingRow
                name={
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                    <ConnectorIcon id={svc.id} name={svc.name} size={22} />
                    {svc.name}
                  </span>
                }
                hint={
                  <>
                    {svc.hint}
                    <span style={{ display: "block", marginTop: 2 }}>{own ? keySourceLine(own, mine.data.sharedWith) : server.source}</span>
                  </>
                }
              >
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  {own ? (
                    <span style={own.using === "none" ? optionalPill : S.roleChip}>{KEY_IN_USE[own.using]}</span>
                  ) : (
                    pill(d[svc.status])
                  )}
                  {own && editing !== mineKey && (
                    <ConnectorActions
                      entry={own.entry}
                      connection={own.mine}
                      configured={false}
                      encryptionReady={mine.data.encryptionReady}
                      api={myConnectors}
                      connectLabel="Add your key"
                      onEdit={() => setEditing(mineKey)}
                      onChanged={changed}
                    />
                  )}
                  {!own && server.actions}
                </div>
              </SettingRow>
              {own && editing === mineKey && (
                <ConnectorFormPanel entry={own.entry} connection={own.mine} api={myConnectors} onCancel={() => setEditing(null)} onSaved={changed} />
              )}
              {own && server.entry && (
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", padding: "0 18px 12px" }}>
                  <span style={{ ...S.setRowHint, flex: "1 1 280px" }}>
                    <strong style={{ color: "var(--tr-text)" }}>Server default</strong> (Super Admin): used by anyone without their own or a team key.{" "}
                    {server.source}
                  </span>
                  {server.actions}
                </div>
              )}
              {server.form}
            </div>
          );
        })}
      </div>
      {mine.data && mine.data.provided && <ProvidedApps apps={mine.data.provided} isAdmin={canManage} />}
    </div>
  );
}

/**
 * Config: the runner settings this browser holds, with export and import so
 * the same setup can be carried to another browser or machine.
 *
 * Import goes through the same setters as the Preferences controls, so an
 * imported value is validated and persisted exactly as a click would be.
 */
function ConfigPanel({ settings, apply, locked }) {
  const [note, setNote] = useState(null);
  const fileRef = useRef(null);
  // No REACT_APP_API_URL means requests go to this site, which proxies them on.
  const api = process.env.REACT_APP_API_URL || `Same site (${window.location.origin})`;
  const label = { theme: "Theme", headless: "Playback window", selfHeal: "Self-healing", parallel: "Suite execution", browser: "Browser" };
  const show = (k, v) =>
    k === "headless" ? (v ? "Headless" : "Headed") : k === "selfHeal" ? (v ? "Heal" : "Strict") : k === "parallel" ? (v ? "Parallel" : "Sequential") : String(v);
  const valid = {
    theme: (v) => ["light", "dark", "auto"].includes(v),
    headless: (v) => typeof v === "boolean",
    selfHeal: (v) => typeof v === "boolean",
    parallel: (v) => typeof v === "boolean",
    browser: (v) => BROWSER_IDS.includes(v),
  };

  const exportConfig = () => {
    const blob = new Blob([JSON.stringify({ kind: "testexpress-runner-config", version: 1, settings }, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "testexpress-config.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const importConfig = async (file) => {
    try {
      const parsed = JSON.parse(await file.text());
      if (!parsed || parsed.kind !== "testexpress-runner-config" || typeof parsed.settings !== "object") {
        throw new Error("This is not a TestExpress config file.");
      }
      // Unknown or out-of-range values are skipped rather than applied, so a
      // hand-edited file cannot put the runner into a state its controls cannot show.
      const present = Object.keys(valid).filter((k) => k in parsed.settings && valid[k](parsed.settings[k]));
      // A setting the plan locks in Preferences stays locked here: importing a
      // file must not be a way round the plan.
      const blocked = present.filter((k) => locked[k] && parsed.settings[k] !== settings[k]);
      const applied = present.filter((k) => !blocked.includes(k));
      applied.forEach((k) => apply[k](parsed.settings[k]));
      const skipped = blocked.length ? ` Skipped ${blocked.map((k) => label[k]).join(", ")}: not on your plan.` : "";
      setNote({
        ok: !blocked.length,
        text: (applied.length ? `Imported ${applied.length} setting${applied.length === 1 ? "" : "s"}.` : "Nothing was imported.") + skipped,
      });
    } catch (err) {
      setNote({ ok: false, text: err instanceof SyntaxError ? "That file is not valid JSON." : err.message });
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={S.setGroup}>
        <SettingRow name="Backend" hint="Where this runner sends recordings, runs and AI requests.">
          <span style={S.setValue}>{api}</span>
        </SettingRow>
        {Object.keys(label).map((k) => (
          <SettingRow key={k} name={label[k]} hint="Change it in Preferences.">
            <span style={S.setValue}>{show(k, settings[k])}</span>
          </SettingRow>
        ))}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 10, justifyContent: "flex-end" }}>
        {note && (
          <span role="status" style={{ fontSize: 12.5, fontWeight: 600, marginRight: "auto", color: note.ok ? "var(--tr-pass)" : "var(--tr-rec)" }}>
            {note.text}
          </span>
        )}
        <button type="button" style={{ ...S.btn, ...S.btnGhost }} onClick={() => fileRef.current && fileRef.current.click()}>
          Import config
        </button>
        <button type="button" style={{ ...S.btn, ...S.btnAccent }} onClick={exportConfig}>
          Export config
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          style={{ display: "none" }}
          onChange={(e) => {
            const f = e.target.files && e.target.files[0];
            e.target.value = "";
            if (f) importConfig(f);
          }}
        />
      </div>
    </div>
  );
}

/** Browser Sessions: the live backend browsers, with a way to close one. */
function SessionsPanel() {
  const info = useLoaded(listBrowserSessions);
  const [closing, setClosing] = useState(null);
  const [error, setError] = useState(null);

  const close = async (id) => {
    setClosing(id);
    setError(null);
    try {
      await closeBrowserSession(id);
      info.reload();
    } catch (err) {
      setError(err.message);
    } finally {
      setClosing(null);
    }
  };

  const list = info.data ? info.data.sessions : [];
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <span style={{ ...S.setRowHint, marginTop: 0, flex: 1 }}>
          {info.data
            ? `${list.length} open. Idle sessions close on their own after ${Math.round(info.data.idleTimeoutMs / 60_000)} minutes.`
            : ""}
        </span>
        <button type="button" style={{ ...S.btn, ...S.btnGhost }} onClick={info.reload} disabled={info.loading}>
          {info.loading ? "Refreshing…" : "Refresh"}
        </button>
      </div>
      {loadState(info) ||
        (list.length === 0 ? (
          <div style={{ ...S.setGroup, ...S.setGroupPad }}>
            <div style={S.setRowHint}>No browser sessions are open. One starts when you record or play a test.</div>
          </div>
        ) : (
          <div style={S.setGroup}>
            {list.map((x) => (
              <SettingRow
                key={x.id}
                name={
                  <span style={{ display: "inline-flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                    {browserLabel(x.browser)}
                    {x.deviceName && <span style={{ color: "var(--tr-dim)", fontWeight: 500 }}>· {x.deviceName}</span>}
                    {x.recording && <StatusPill ok>Recording</StatusPill>}
                    {x.headless && <span style={S.roleChip}>Headless</span>}
                  </span>
                }
                hint={
                  <>
                    <span style={{ fontFamily: mono, wordBreak: "break-all" }}>{x.href || x.baseUrl}</span>
                    <br />
                    Started {ageLabel(Date.now() - x.createdAt)} ago · idle {ageLabel(x.idleMs)}
                    {x.owner ? ` · ${x.owner}` : ""}
                  </>
                }
              >
                <button
                  type="button"
                  style={{ ...S.btn, ...S.btnGhost, color: "var(--tr-rec)", opacity: closing === x.id ? 0.5 : 1 }}
                  disabled={closing === x.id}
                  onClick={() => close(x.id)}
                >
                  {closing === x.id ? "Closing…" : "Close"}
                </button>
              </SettingRow>
            ))}
          </div>
        ))}
      {error && <div style={{ ...S.dataWarn, margin: 0 }}><span>⚠</span><span>{error}</span></div>}
    </div>
  );
}

/**
 * The signed-in user's own details, editable: picture, name, phone and zip,
 * plus an optional password change.
 *
 * Saved through PATCH /api/auth/me, which only ever touches the caller's own
 * account. Email, role and plan are shown but not editable: email is the
 * sign-in identity, role is an administrator's call, and the plan changes
 * through checkout in Plan & billing.
 *
 * @param {{user: object|null}} props the signed-in user.
 */
function ProfileSection({ user }) {
  const auth = useAuth() || {};
  const fromUser = (u) => ({
    firstName: u?.firstName || "",
    lastName: u?.lastName || "",
    phoneNumber: u?.phoneNumber || "",
    zipCode: u?.zipCode || "",
    profilePicture: u?.profilePicture || "",
  });
  const [form, setForm] = useState(() => fromUser(user));
  const [pw, setPw] = useState({ currentPassword: "", newPassword: "", confirm: "" });
  const [status, setStatus] = useState(null); // { ok: boolean, text: string }
  const [saving, setSaving] = useState(false);
  // Shown beside the photo buttons, where the change was made, not at the foot of the form.
  const [photoStatus, setPhotoStatus] = useState(null); // { ok: boolean, text: string }

  if (!user) return <div style={S.setRowHint}>Sign in to edit your profile.</div>;

  const initial = fromUser(user);
  const dirty =
    Object.keys(initial).some((k) => initial[k] !== form[k]) || !!(pw.newPassword || pw.confirm || pw.currentPassword);
  const field = (name) => ({
    value: form[name],
    onChange: (e) => {
      const value = name === "phoneNumber" ? e.target.value.replace(/\D/g, "").slice(0, 10) : e.target.value;
      setForm((f) => ({ ...f, [name]: value }));
      setStatus(null);
    },
  });
  const pwField = (name) => ({
    type: "password",
    value: pw[name],
    autoComplete: name === "currentPassword" ? "current-password" : "new-password",
    onChange: (e) => {
      setPw((p) => ({ ...p, [name]: e.target.value }));
      setStatus(null);
    },
  });

  // The photo saves on its own, the moment it is chosen or removed. Held back
  // for "Save changes" at the foot of the form, below the password section, it
  // looked applied in the preview and was lost whenever Settings was closed
  // without scrolling down: no photo change ever reached the server that way.
  const savePicture = async (profilePicture) => {
    setSaving(true);
    setPhotoStatus(null);
    try {
      const saved = await updateMyProfile({ profilePicture });
      if (auth.updateUser) auth.updateUser(saved);
      // Only the picture: other fields being edited stay as typed.
      setForm((f) => ({ ...f, profilePicture: saved.profilePicture || "" }));
      setPhotoStatus({ ok: true, text: profilePicture ? "Photo updated." : "Photo removed." });
    } catch (err) {
      setPhotoStatus({ ok: false, text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const pickPicture = (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file) return;
    fileToAvatarDataUrl(file)
      .then(savePicture)
      .catch(() => setPhotoStatus({ ok: false, text: "That file could not be read as an image." }));
  };

  const save = async (e) => {
    e.preventDefault();
    // The server validates all of this too; checking here only saves a round trip.
    if (!form.firstName.trim() || !form.lastName.trim()) {
      setStatus({ ok: false, text: "First and last name are required." });
      return;
    }
    if (!/^[0-9]{10}$/.test(form.phoneNumber)) {
      setStatus({ ok: false, text: "Phone number must be exactly 10 digits." });
      return;
    }
    if (pw.newPassword || pw.confirm) {
      if (pw.newPassword !== pw.confirm) {
        setStatus({ ok: false, text: "The new passwords do not match." });
        return;
      }
      if (user.authProvider !== "google" && !pw.currentPassword) {
        setStatus({ ok: false, text: "Enter your current password to set a new one." });
        return;
      }
    }
    setSaving(true);
    try {
      const changes = {};
      Object.keys(initial).forEach((k) => {
        if (initial[k] !== form[k]) changes[k] = form[k];
      });
      if (pw.newPassword) Object.assign(changes, { currentPassword: pw.currentPassword, newPassword: pw.newPassword });
      const saved = await updateMyProfile(changes);
      if (auth.updateUser) auth.updateUser(saved);
      setForm(fromUser(saved));
      setPw({ currentPassword: "", newPassword: "", confirm: "" });
      setStatus({ ok: true, text: "Profile saved." });
    } catch (err) {
      setStatus({ ok: false, text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const preview = { ...user, ...form };
  return (
    <form onSubmit={save} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={S.setGroup}>
        <div style={{ ...S.setGroupRow, justifyContent: "flex-start", gap: 16 }}>
          <span style={{ ...S.avatar, ...S.avatarKnown, cursor: "default", width: 64, height: 64 }}>
            <AvatarFace user={preview} size={64} />
          </span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: "var(--tr-text)" }}>
              {`${form.firstName} ${form.lastName}`.trim() || "Your name"}
            </div>
            <div style={{ fontSize: 12.5, color: "var(--tr-dim)", marginTop: 2 }}>{user.email}</div>
            <div style={{ marginTop: 8, display: "flex", gap: 6, flexWrap: "wrap" }}>
              {user.role && <span style={S.roleChip}>{roleName(user.role)}</span>}
              {user.payment && <span style={S.roleChip}>{user.payment}</span>}
            </div>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <label style={{ ...S.btn, ...S.btnGhost, cursor: saving ? "wait" : "pointer", opacity: saving ? 0.5 : 1 }}>
              {saving ? "Saving…" : "Change photo"}
              <input type="file" accept="image/*" onChange={pickPicture} disabled={saving} style={{ display: "none" }} />
            </label>
            {form.profilePicture && (
              <button type="button" style={{ ...S.btn, ...S.btnGhost }} disabled={saving} onClick={() => savePicture("")}>
                Remove
              </button>
            )}
          </div>
        </div>
        {photoStatus && (
          <div role="status" style={{ fontSize: 12.5, fontWeight: 600, padding: "0 16px 12px", color: photoStatus.ok ? "var(--tr-pass)" : "var(--tr-rec)" }}>
            {photoStatus.text}
          </div>
        )}
      </div>

      <div style={{ ...S.setGroup, ...S.setGroupPad }}>
        <div style={S.setGroupTitle}>Personal details</div>
        <div style={S.setFormGrid}>
          <label style={S.setField}>
            <span style={S.setLabel}>First name</span>
            <input style={S.setInput} autoComplete="given-name" {...field("firstName")} />
          </label>
          <label style={S.setField}>
            <span style={S.setLabel}>Last name</span>
            <input style={S.setInput} autoComplete="family-name" {...field("lastName")} />
          </label>
          {/* The hint sits outside the label so the field is announced as "Email", with the hint as its description. */}
          <div style={S.setField}>
            <label htmlFor="tr-profile-email" style={S.setLabel}>Email</label>
            <input
              id="tr-profile-email"
              style={{ ...S.setInput, ...S.setInputLocked }}
              value={user.email || ""}
              readOnly
              aria-readonly="true"
              aria-describedby="tr-profile-email-hint"
            />
            <span id="tr-profile-email-hint" style={S.setRowHint}>Your sign-in. Ask an administrator to change it.</span>
          </div>
          <label style={S.setField}>
            <span style={S.setLabel}>Phone number</span>
            <input style={S.setInput} inputMode="numeric" autoComplete="tel" maxLength={10} {...field("phoneNumber")} />
          </label>
          <label style={S.setField}>
            <span style={S.setLabel}>Zip code</span>
            <input style={S.setInput} autoComplete="postal-code" {...field("zipCode")} />
          </label>
        </div>
      </div>

      <div style={{ ...S.setGroup, ...S.setGroupPad }}>
        <div style={S.setGroupTitle}>Change password</div>
        <div style={{ ...S.setRowHint, marginTop: -6 }}>Leave these empty to keep your current password.</div>
        <div style={S.setFormGrid}>
          {user.authProvider !== "google" && (
            <label style={S.setField}>
              <span style={S.setLabel}>Current password</span>
              <input style={S.setInput} {...pwField("currentPassword")} />
            </label>
          )}
          <label style={S.setField}>
            <span style={S.setLabel}>New password</span>
            <input style={S.setInput} {...pwField("newPassword")} />
          </label>
          <label style={S.setField}>
            <span style={S.setLabel}>Confirm new password</span>
            <input style={S.setInput} {...pwField("confirm")} />
          </label>
        </div>
      </div>

      <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 12 }}>
        {status && (
          <span role="status" style={{ fontSize: 12.5, fontWeight: 600, color: status.ok ? "var(--tr-pass)" : "var(--tr-rec)", marginRight: "auto" }}>
            {status.text}
          </span>
        )}
        <button
          type="button"
          style={{ ...S.btn, ...S.btnGhost, opacity: dirty && !saving ? 1 : 0.5 }}
          disabled={!dirty || saving}
          onClick={() => {
            setForm(initial);
            setPw({ currentPassword: "", newPassword: "", confirm: "" });
            setStatus(null);
          }}
        >
          Discard
        </button>
        <button
          type="submit"
          style={{ ...S.btn, ...S.btnAccent, opacity: dirty && !saving ? 1 : 0.5 }}
          disabled={!dirty || saving}
        >
          {saving ? "Saving…" : "Save changes"}
        </button>
      </div>
    </form>
  );
}

/**
 * What this account is on, and how to change it.
 *
 * In User Settings rather than in the top bar, because it is the one screen
 * where somebody is already asking "what does this account get" — the theme,
 * the browser and the storage figure are all answers to variations of it. The
 * top bar says which plan; this is where it is bought.
 *
 * A tier below the current one is not offered. Downgrading is not a payment and
 * cannot be done by taking one, and a button that silently removed capabilities
 * somebody is relying on is not something to put behind an "Upgrade" heading.
 * The Super Admin table is where a plan is moved down.
 *
 * @param {{user: object|null}} props the signed-in user.
 */
function PlanSection({ user }) {
  const [busy, setBusy] = useState(null); // which plan is being opened
  const [error, setError] = useState(null);
  const current = planOfUser(user);
  const at = PLANS.findIndex((p) => p.value === current);

  /**
   * Opens a checkout for a plan and goes to the payment page.
   *
   * A full navigation rather than a modal here: the payment page is where the
   * gateway's own window opens, and it is the same page a registration lands
   * on — one payment screen, reached two ways.
   */
  const buy = async (plan) => {
    setBusy(plan.value);
    setError(null);
    try {
      const { checkout } = await openCheckout({ email: user.email, plan: plan.value });
      window.location.assign("/Checkout?token=" + encodeURIComponent(checkout.token));
    } catch (err) {
      setError(err.message);
      setBusy(null);
    }
  };

  if (!user) {
    return (
      <div style={S.setRowHint}>
        Not signed in, so there is no account to put on a plan.
      </div>
    );
  }

  const upgrades = PLANS.slice(at + 1).filter((p) => p.price);

  return (
    <>
      <div style={S.setRow}>
        <div style={S.setRowText}>
          <div style={S.setRowName}>
            You are on {current}
            <span style={{ ...S.avatarPlan, marginLeft: 8 }}>{priceLabel(current)}</span>
          </div>
          <div style={S.setRowHint}>
            Features outside your plan are shown disabled, with the plan that includes them.
          </div>
        </div>
      </div>

      {upgrades.length === 0 ? (
        <div style={S.setRowHint}>
          {at === PLANS.length - 1
            ? "This is the top tier — everything is included."
            : "No paid tier above this one has a price set yet."}
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {upgrades.map((plan) => (
            <div key={plan.value} style={S.setRow}>
              <div style={S.setRowText}>
                <div style={S.setRowName}>
                  {plan.label || plan.value} — {priceLabel(plan)}
                </div>
                <div style={S.setRowHint}>{plan.blurb}</div>
              </div>
              <button
                style={{
                  ...S.btn,
                  ...S.btnAccent,
                  opacity: busy ? 0.5 : 1,
                  cursor: busy ? "progress" : "pointer",
                }}
                disabled={!!busy}
                onClick={() => buy(plan)}
                title={`Pay ${priceLabel(plan)} and move this account to ${plan.value}`}
              >
                {busy === plan.value ? "Opening…" : "Upgrade"}
              </button>
            </div>
          ))}
        </div>
      )}

      {error && (
        <div style={{ ...S.dataWarn, margin: 0 }}>
          <span>⚠</span>
          <span>{error}</span>
        </div>
      )}
    </>
  );
}

function UserSettingsModal({
  user,
  name,
  refusal,
  themeChoice,
  theme,
  onTheme,
  headless,
  onHeadless,
  selfHeal,
  onSelfHeal,
  parallel,
  onParallel,
  browser,
  onBrowser,
  onClose,
  initialTab,
}) {
  // Kept here rather than lifted: only this row shows it, and the Test Cases
  // view reads the stored value when a run fails (./testrunner/autoHealPref).
  const [autoHeal, setAutoHeal] = useState(loadAutoHeal);
  // Measured once per open. It only changes when tests are saved or deleted,
  // neither of which can happen while this is the front-most thing on screen.
  const bytes = useMemo(runnerBytes, []);
  const origin = useMemo(originStorage, []);
  const [tab, setTab] = useState(initialTab || "account");

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const segments = (options, active, pick, blocked) => (
    <div style={REC.pace} title={blocked || undefined}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          disabled={!!blocked}
          title={blocked || undefined}
          onClick={() => pick(o.value)}
          style={{
            ...REC.paceBtn,
            ...S.btnIcon,
            gap: 5,
            ...(active === o.value ? REC.paceBtnActive : {}),
            opacity: blocked ? 0.45 : 1,
            cursor: blocked ? "not-allowed" : "pointer",
          }}
          aria-pressed={active === o.value}
        >
          <o.Glyph size={o.glyphSize || 12} /> {o.label}
        </button>
      ))}
    </div>
  );

  // Whether this account administers the organisation-wide settings; everyone
  // else sees the view-only notice under the header.
  const isAdmin = roleAllowed(PRIVILEGED_ROLES, user && user.role);

  // One entry per tab: the rail lists them, the pane shows the picked one.
  // Plan-gated sections stay listed and explain the refusal inside, so nobody
  // is left unable to find out a feature exists.
  const sections = [
    {
      id: "account",
      label: "Account",
      Glyph: UserIcon,
      description: "Your details. Your name and email are stamped on every test you record.",
      body: <ProfileSection user={user} />,
    },
    {
      id: "preferences",
      label: "Preferences",
      Glyph: GearIcon,
      description: "How the runner looks and how tests are played back. Saved in this browser.",
      body: (
        <div style={S.setGroup}>
          <SettingRow
            name="Theme"
            hint={`Auto is dark from ${hourLabel(DARK_FROM_HOUR)} to ${hourLabel(DARK_UNTIL_HOUR)}${
              themeChoice === "auto" ? `, ${theme} right now` : ""
            }. The app under test keeps its own styling.`}
          >
            {segments(
              [
                { value: "light", label: "Light", Glyph: SunIcon },
                { value: "dark", label: "Dark", Glyph: MoonIcon },
                { value: "auto", label: "Auto", Glyph: ClockIcon },
              ],
              themeChoice,
              onTheme,
            )}
          </SettingRow>
          <SettingRow
            name="Playback window"
            hint="Headless hides the app frame and shows only a progress panel, useful for scheduled runs. Recording is always headed."
          >
            {segments(
              [
                { value: false, label: "Headed", Glyph: MonitorIcon },
                { value: true, label: "Headless", Glyph: EyeOffIcon },
              ],
              headless,
              onHeadless,
            )}
          </SettingRow>
          <SettingRow
            name="Self-healing locators"
            hint="When no recorded selector matches, act on the one element a looser selector finds and save the repair to the test. Use Strict where locator changes must be reviewed."
          >
            {segments(
              [
                { value: true, label: "Heal", Glyph: WandIcon },
                { value: false, label: "Strict", Glyph: LockIcon },
              ],
              selfHeal,
              onSelfHeal,
              refusal("heal"),
            )}
          </SettingRow>
          <SettingRow
            name="Auto-heal failed runs"
            hint="When Execute fails on a test case, ask the AI healer for a fix, apply it if it only changes how a step finds its element or when it acts, and re-run. The fix is kept only if the re-run passes. Fixes to assertions or data always wait for you in the Heal dialog."
          >
            {segments(
              [
                { value: true, label: "Auto", Glyph: WandIcon },
                { value: false, label: "Ask me", Glyph: LockIcon },
              ],
              autoHeal,
              (next) => {
                persistAutoHeal(next);
                setAutoHeal(next);
              },
              refusal("heal"),
            )}
          </SettingRow>
          <SettingRow
            name="Browser"
            hint={
              <>
                The engine the real-browser runner records and replays in. Add a missing one on the
                backend with <code>npx playwright install</code>.
              </>
            }
          >
            {segments(
              BROWSER_IDS.map((id) => ({
                value: id,
                label: browserLabel(id),
                Glyph: browserIconFor(id),
                // Logos carry detail a 12px line icon does not; at 12 they blur.
                glyphSize: 18,
              })),
              browser,
              onBrowser,
              refusal("browsers"),
            )}
          </SettingRow>
          <SettingRow
            name="Suite execution"
            hint={
              // Said plainly: it sits beside preferences that DO change what
              // Play does, and a reasonable person would assume this one does too.
              <>
                How generated CI pipelines run the exported specs. Choose Sequential when tests pass
                alone but fail together. Play and Run here are always one test at a time.
              </>
            }
          >
            {segments(
              [
                { value: true, label: "Parallel", Glyph: ParallelIcon },
                { value: false, label: "Sequential", Glyph: SequentialIcon },
              ],
              parallel,
              onParallel,
              refusal("cicd"),
            )}
          </SettingRow>
        </div>
      ),
    },
    {
      id: "llm",
      label: "LLM",
      Glyph: WandIcon,
      description: "The model that writes tests from user stories. Set on the server; shown here for reference.",
      body: <LlmPanel />,
    },
    {
      id: "skills",
      label: "Skills",
      Glyph: BeakerIcon,
      description: "The engines that run your tests in browsers, on devices and under load, and the versions installed on the server.",
      body: <EnginesPanel />,
    },
    {
      id: "config",
      label: "Config",
      Glyph: FileCodeIcon,
      description: "This browser's runner configuration, and a way to copy it to another browser.",
      body: (
        <ConfigPanel
          settings={{ theme: themeChoice, headless, selfHeal, parallel, browser }}
          apply={{ theme: onTheme, headless: onHeadless, selfHeal: onSelfHeal, parallel: onParallel, browser: onBrowser }}
          locked={{ selfHeal: refusal("heal"), parallel: refusal("cicd"), browser: refusal("browsers") }}
        />
      ),
    },
    {
      id: "sessions",
      label: "Browser Sessions",
      Glyph: MonitorIcon,
      description: "Browsers the backend has open for your recordings and playbacks.",
      body: <SessionsPanel />,
    },
    {
      id: "plan",
      label: "Plan & billing",
      Glyph: LayersIcon,
      description: "Your plan decides which features this account can use. Upgrades apply as soon as payment settles.",
      body: (
        <div style={{ ...S.setGroup, ...S.setGroupPad }}>
          <PlanSection user={user} />
        </div>
      ),
    },
    {
      id: "team",
      label: "Team",
      Glyph: UsersIcon,
      description: "The people sharing this workspace.",
      body: (
        <div style={{ ...S.setGroup, ...S.setGroupPad }}>
          <TeamPanel blocked={refusal("team")} />
        </div>
      ),
    },
    {
      id: "tokens",
      label: "MCP servers",
      Glyph: LockIcon,
      // Every credential in one place: the keys TestExpress uses to reach outside
      // services, and the tokens outside scripts use to reach TestExpress.
      description: "Credentials in both directions. MCP server keys live on the server, never in the browser.",
      body: (
        <>
          <section style={S.setSection}>
            <div style={S.setSectionLabel}>MCP servers</div>
            <div style={S.setRowHint}>Outside services the runner can talk to.</div>
            <ConnectorsPanel canManage={isAdmin} />
          </section>
          <section style={S.setSection}>
            <div style={S.setSectionLabel}>API tokens</div>
            <div style={S.setRowHint}>Tokens that let scripts and CI call TestExpress on your behalf.</div>
            <div style={{ ...S.setGroup, ...S.setGroupPad }}>
              <TokensPanel blocked={refusal("apitokens")} />
            </div>
          </section>
        </>
      ),
    },
    {
      id: "deployments",
      label: "Deployments",
      Glyph: DeployIcon,
      description: "Where the frontend, backend and database are hosted, with a link to each host's deploys.",
      body: <DeploymentsPanel canEdit={isAdmin} />,
    },
    {
      id: "activity",
      label: "Activity",
      Glyph: HistoryIcon,
      description: "What this account and its team have done, newest first.",
      body: (
        <div style={{ ...S.setGroup, ...S.setGroupPad }}>
          <ActivityPanel blocked={refusal("audit")} />
        </div>
      ),
    },
    {
      id: "storage",
      label: "Storage",
      Glyph: DatabaseIcon,
      description: "Tests, projects, reports and schedules live in this browser. Export them to move or back them up.",
      body: (
        <div style={S.setGroup}>
          <SettingRow
            name="Runner data"
            hint="Failure screenshots are stored separately and not counted here."
          >
            <span style={S.setValue}>{fmtBytes(bytes)}</span>
          </SettingRow>
          {/* The quota belongs to the whole origin, so what stops a recording
              saving is often something else entirely. Naming the largest entry
              turns "storage is full" from a dead end into something to act on. */}
          {origin && (
            <SettingRow
              name="This site, in total"
              hint={
                origin.biggest ? (
                  <>
                    Of roughly 5 MB. Largest entry: <code style={{ fontFamily: mono }}>{origin.biggest.key}</code> at{" "}
                    {fmtBytes(origin.biggest.bytes)}.
                  </>
                ) : (
                  "Of roughly 5 MB."
                )
              }
            >
              <span style={S.setValue}>{fmtBytes(origin.total)}</span>
            </SettingRow>
          )}
        </div>
      ),
    },
  ];
  const active = sections.find((x) => x.id === tab) || sections[0];

  return (
    <div
      style={S.setBackdrop}
      // Clicking the sheet itself must not close it, so only a hit on the
      // backdrop counts.
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div style={S.setCardWide} role="dialog" aria-modal="true" aria-label="User settings">
        <div style={{ ...S.setHead, padding: "16px 20px", borderBottom: "1px solid var(--tr-border)" }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={S.setTitle}>Settings</div>
            <div style={{ fontSize: 12, color: "var(--tr-dim)", marginTop: 2 }}>
              Manage your account, preferences and plan
            </div>
          </div>
          <button onClick={onClose} style={S.setClose} title="Close" aria-label="Close settings" autoFocus>
            <XIcon size={13} />
          </button>
        </div>
        {/* Every tab, for anyone who is not a Super Admin (a product decision). */}
        {!isAdmin && (
          <div style={{ padding: "10px 20px", borderBottom: "1px solid var(--tr-border)" }}>
            <div role="note" style={S.viewOnly}>
              <EyeIcon size={14} style={{ flexShrink: 0 }} />
              <span>
                View only — these project settings are managed by your admin. You can see the configuration here but not change or
                save it.
              </span>
            </div>
          </div>
        )}

        <div className="tr-settings-body" style={{ display: "flex", flex: 1, minHeight: 0 }}>
          <nav className="tr-settings-tabs" style={S.setTabs} aria-label="Settings sections">
            {sections.map((x) => (
              <button
                key={x.id}
                type="button"
                onClick={() => setTab(x.id)}
                aria-current={x.id === active.id ? "page" : undefined}
                style={{ ...S.setTab, ...(x.id === active.id ? S.setTabActive : {}) }}
              >
                <x.Glyph size={14} />
                {x.label}
              </button>
            ))}
          </nav>
          <div style={S.setPane}>
            <h2 style={S.setPaneTitle}>{active.label}</h2>
            <p style={S.setPaneDesc}>{active.description}</p>
            {active.body}
          </div>
        </div>

        <div style={{ ...S.setFoot, borderTop: "1px solid var(--tr-border)" }}>
          <button style={{ ...S.btn, ...S.btnAccent }} onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * One setting inside a settings group: its name and a short hint on the left,
 * its control on the right. Rows after the first are ruled off by the group.
 */
function SettingRow({ name, hint, children }) {
  return (
    <div className="tr-setrow" style={S.setGroupRow}>
      <div style={{ flex: "1 1 280px", minWidth: 0, maxWidth: 520 }}>
        <div style={S.setRowName}>{name}</div>
        {hint && <div style={S.setRowHint}>{hint}</div>}
      </div>
      {children && <div style={{ flexShrink: 0 }}>{children}</div>}
    </div>
  );
}

// A DOM snapshot made safe to open anywhere.
//
// A snapshot is a live document, and it keeps every URL the real page used:
// <base href="http://localhost:3000/…"> plus relative src attributes for logos,
// avatars and icons. Inside the app that works, because the app is being served.
// In a report attached to an email it does not — the dev server is not running,
// nothing resolves, and every one of those images renders as a broken-image
// icon over the top of the evidence.
//
// So the references are removed rather than left to fail: the base goes, and
// every remote image becomes a transparent 1x1 that keeps its own width and
// height. The layout is unchanged and nothing is broken; the picture is simply
// missing the decorative parts, which is honest and quiet. Data URIs are kept —
// they are already self-contained.
const BLANK_PIXEL = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

const portableSnapshot = (doc) =>
  String(doc || "")
    // Nothing left to resolve against, and leaving it makes every relative URL
    // point at a host that is not there.
    .replace(/<base\b[^>]*>/gi, "")
    // Responsive sets would re-introduce the remote URLs the line below strips.
    .replace(/\ssrcset\s*=\s*"[^"]*"/gi, "")
    .replace(/\ssrcset\s*=\s*'[^']*'/gi, "")
    // Any src that is not already self-contained. `data:` survives; so does an
    // inline SVG, which is where most of this app's iconography lives.
    .replace(/(<img\b[^>]*?)\ssrc\s*=\s*"(?!data:)[^"]*"/gi, '$1 src="' + BLANK_PIXEL + '"')
    .replace(/(<img\b[^>]*?)\ssrc\s*=\s*'(?!data:)[^']*'/gi, '$1 src="' + BLANK_PIXEL + '"')
    // A CSS background pointing at the same dead host. Left in place it is only
    // an invisible failed request, but it is a request per element on a document
    // that should make none.
    .replace(/url\((\s*['"]?)(?!data:)[^)'"]*\1\s*\)/gi, "none");

// ---- reports -------------------------------------------------------------
// The whole workspace's run history in one place.
//
// Every report already exists — the runner writes one per run and the panel on
// the right shows whichever test is selected. What was missing is the view
// across all of them, and that is the one you want before a release: "is
// anything red, and has anything been quietly flaky for a week" cannot be
// answered by clicking twenty tests one at a time.
//
// A full page (the Results view). The run list and its layout live in
// ./testrunner/ResultsView; this supplies the parts that need TestRunner's
// internals: the per-test table, the failing-steps summary and the report
// download, which reads screenshots from run storage.
//
// Deliberately derived, never stored. Everything here is computed from `runs`,
// so there is no second copy of the history to drift from the first — the
// numbers are the reports, counted.
function ResultsPage({ runs, tests, suiteNameOf, blocked, activeBatchId, onOpenTest, initialFilter, initialLifecycle }) {
  // Seeded from the dashboard tile that opened the page; the page remounts on
  // each visit, so initial state is enough and no effect has to sync it.
  const [filter, setFilter] = useState(initialFilter || "all"); // all | passing | failing | flaky | never
  // Authoring status, independent of the verdict filter: "" is any.
  const [lifecycle, setLifecycle] = useState(initialLifecycle || "");
  const [query, setQuery] = useState("");
  // Sorted by "what needs attention" until you ask for something else. A table
  // that opens alphabetically makes you find the failures yourself.
  const [sort, setSort] = useState({ key: "attention", dir: 1 });
  // Every execution, unlimited: the page paginates them itself.
  const executions = useMemo(
    () => recentExecutions(runs, tests, activeBatchId, Infinity),
    [runs, tests, activeBatchId],
  );

  // One row per test, newest run first — the shape the table renders and the
  // summary counts, so the two can never disagree about what is failing.
  const rows = useMemo(
    () =>
      (tests || []).map((t) => {
        const history = (runs && runs[t.id]) || [];
        const latest = lastRun(history);
        const stats = runStats(history);
        return {
          test: t,
          history,
          latest,
          stats,
          suite: suiteNameOf(t.suiteId),
          // Failing first, then flaky, then never-run, then passing. A release
          // checklist reads top-down.
          rank: latest && latest.status === "failed" ? 0 : stats.flaky ? 1 : !latest ? 2 : 3,
        };
      }),
    [runs, tests, suiteNameOf],
  );

  const shown = useMemo(() => {
    const keep =
      filter === "passing"
        ? (r) => r.latest && r.latest.status !== "failed"
        : filter === "failing"
        ? (r) => r.latest && r.latest.status === "failed"
        : filter === "flaky"
          ? (r) => r.stats.flaky
          : filter === "never"
            ? (r) => !r.latest
            : () => true;
    // Name, suite and tags all match, because all three are things you would
    // half-remember about a test you are looking for.
    const q = query.trim().toLowerCase();
    const matches = (r) =>
      !q ||
      r.test.name.toLowerCase().includes(q) ||
      String(r.suite).toLowerCase().includes(q) ||
      tagsOf(r.test).some((tag) => tag.includes(q));

    const by = {
      attention: (a, b) => a.rank - b.rank || (b.latest?.startedAt || 0) - (a.latest?.startedAt || 0),
      name: (a, b) => a.test.name.localeCompare(b.test.name),
      // Never-run tests sort last whichever way the arrow points: they have no
      // rate to compare, and floating them to the top of "worst first" would
      // bury the tests that actually failed.
      rate: (a, b) => {
        const v = (r) => (r.stats.total ? r.stats.passed / r.stats.total : Infinity);
        return v(a) - v(b);
      },
      duration: (a, b) => (b.latest?.durationMs || 0) - (a.latest?.durationMs || 0),
      when: (a, b) => (b.latest?.startedAt || 0) - (a.latest?.startedAt || 0),
    };
    const inLifecycle = (r) => !lifecycle || lifecycleOf(r.test) === lifecycle;
    return rows
      .filter(keep)
      .filter(inLifecycle)
      .filter(matches)
      .slice()
      .sort((a, b) => (by[sort.key] || by.attention)(a, b) * sort.dir);
  }, [rows, filter, lifecycle, query, sort]);

  const totals = useMemo(() => {
    const runsAll = rows.reduce((n, r) => n + r.stats.total, 0);
    const passed = rows.reduce((n, r) => n + r.stats.passed, 0);
    return {
      tests: rows.length,
      runs: runsAll,
      // Of runs, not of tests: "84% of runs passed" is the number that moves
      // when something starts failing intermittently.
      rate: runsAll ? Math.round((passed / runsAll) * 100) : null,
      // The same rule as the dashboard's Passing tile (verdictStats), so the
      // count on the chip matches the number that was clicked.
      passing: rows.filter((r) => r.latest && r.latest.status !== "failed").length,
      failing: rows.filter((r) => r.latest && r.latest.status === "failed").length,
      flaky: rows.filter((r) => r.stats.flaky).length,
      never: rows.filter((r) => !r.latest).length,
      healed: rows.reduce((n, r) => n + r.history.reduce((m, h) => m + (h.healed || 0), 0), 0),
    };
  }, [rows]);

  // Which step is failing, across every test's latest run.
  //
  // The most useful thing a suite-wide view can say and the one thing no single
  // report can: three tests failing on the same step is one broken locator, not
  // three broken tests, and it is a five-minute fix rather than an afternoon.
  // Grouped on the step's own description because that is what identifies it to
  // a person — the index would group "step 4" across unrelated recordings.
  const failures = useMemo(() => {
    const by = new Map();
    rows.forEach((r) => {
      if (!r.latest || r.latest.status !== "failed") return;
      // A data-driven run holds one result list per row; the failing step can
      // be in any of them, and the same step failing on nine rows is still one
      // problem, so each step is counted at most once per test.
      const lists = r.latest.iterations ? r.latest.iterations.map((it) => it.steps) : [r.latest.steps];
      const seen = new Set();
      (lists || []).forEach((steps) =>
        (steps || []).forEach((st) => {
          if (!st || st.status !== "failed") return;
          const key = `${st.verb || ""} ${st.label || ""}`.trim() || "(unnamed step)";
          if (seen.has(key)) return;
          seen.add(key);
          const hit = by.get(key) || { key, verb: st.verb, label: st.label, error: st.error, tests: [] };
          hit.tests.push(r);
          by.set(key, hit);
        }),
      );
    });
    return [...by.values()].sort((a, b) => b.tests.length - a.tests.length).slice(0, 6);
  }, [rows]);

  // The report as a document, for someone who will never open TestExpress.
  //
  // Built from the same rows the screen is rendering, flattened to plain data,
  // so the file cannot disagree with the view by being derived a second time.
  // The generator itself is in ./testrunner/reportDoc, free of any DOM, so a
  // Node script can produce the identical document from an exported workspace.
  // The evidence for one failed run, ready to embed.
  //
  // Failures only, and only the step that failed. A shot bundle holds a whole
  // serialized page, so putting one against every step of every test would turn
  // a report somebody emails into tens of megabytes — and nobody looks at the
  // picture of a step that passed.
  //
  // The two kinds are genuinely different things and both have to survive the
  // trip: the remote engine stores a JPEG, the in-page engine stores the DOM,
  // which is rebuilt into a standalone document here rather than in the report
  // so the file needs no knowledge of how a snapshot is put back together.
  const shotFor = async (latest, steps) => {
    if (!latest || latest.status !== "failed" || !latest.id) return null;
    const bundle = await loadShots(latest.id);
    if (!bundle || !bundle.steps) return null;
    // The failing step's own shot, falling back to whatever the bundle has —
    // older runs stored the shot under a different index than the one the step
    // list now reports, and a picture of the wrong step still beats none.
    const failedAt = (steps || []).findIndex((s) => s && s.status === "failed");
    const keys = Object.keys(bundle.steps);
    const pick = bundle.steps[failedAt] ? String(failedAt) : keys[0];
    const shot = pick == null ? null : bundle.steps[pick];
    if (!shot) return null;
    // A capture can be present but empty — a canvas the encoder could not read
    // gives back a bare "data:," and a snapshot taken mid-navigation serialises
    // to a shell with nothing in the body. Dropped here rather than embedded and
    // then hidden by the report, because a megabyte of unusable snapshot in a
    // file somebody emails is worse than no screenshot.
    const usableImage =
      shot.kind === KIND_IMAGE && String(shot.dataUrl || "").startsWith("data:image/") && shot.dataUrl.length > 64;
    const usableDom = shot.kind !== KIND_IMAGE && !!(shot.html || "").replace(/<[^>]*>/g, "").trim();
    if (!usableImage && !usableDom) return null;
    return {
      stepIndex: Number(pick),
      kind: shot.kind,
      w: shot.w || null,
      h: shot.h || null,
      // One or the other, never both.
      dataUrl: shot.kind === KIND_IMAGE ? shot.dataUrl || null : null,
      srcdoc: shot.kind === KIND_IMAGE ? null : portableSnapshot(snapshotSrcDoc(shot, bundle.css)),
    };
  };

  // Async because the evidence lives in IndexedDB, not in `runs`. Gathered only
  // when a report is actually asked for, so opening the modal stays instant.
  const reportData = async () => ({
    generatedAt: Date.now(),
    totals,
    failures: failures.map((f) => ({
      verb: f.verb,
      label: f.label,
      tests: f.tests.map((r) => r.test.name),
    })),
    // Every test, not only the ones passing the current filter: a document that
    // silently omitted the passing tests would misrepresent the suite to the
    // person least able to notice.
    rows: await Promise.all(
      rows.map(async (r) => {
        const latest = r.latest;
        // A data-driven run shot belongs to one row; the report shows it against
        // that row rather than whichever the reader happens to be looking at.
        const shotSteps =
          latest && latest.iterations
            ? (latest.iterations[latest.shotIteration || 0] || {}).steps
            : latest && latest.steps;
        return {
          name: r.test.name,
          suite: r.suite,
          tags: tagsOf(r.test),
          latest: latest
            ? { status: latest.status, durationMs: latest.durationMs, startedAt: latest.startedAt }
            : null,
          browser: latest && latest.browser ? (latest.browser === "in-page" ? "In-page" : browserLabel(latest.browser)) : "",
          passed: r.stats.passed,
          total: r.stats.total,
          flaky: r.stats.flaky,
          // The steps are what make this a report rather than a summary — without
          // them the reader can see that something failed but not what.
          steps: latest && latest.steps ? latest.steps.map(plainStep) : null,
          // A data-driven run stores one list per row instead; both shapes travel
          // so the document can offer the row picker.
          iterations:
            latest && latest.iterations
              ? latest.iterations.map((it) => ({
                  label: it.label || null,
                  status: it.status,
                  steps: (it.steps || []).map(plainStep),
                }))
              : null,
          shotIteration: latest && latest.iterations ? latest.shotIteration ?? 0 : null,
          shot: await shotFor(latest, shotSteps),
          history: r.history.map((h) => ({ status: h.status, startedAt: h.startedAt, durationMs: h.durationMs })),
        };
      }),
    ),
  });

  const stamp = () => new Date().toISOString().slice(0, 10);

  // Async now that the evidence has to be fetched. `busy` is not decoration:
  // reading and inlining several page snapshots takes long enough that a button
  // which did nothing visible would be pressed again.
  const [busy, setBusy] = useState(false);
  const downloadHtml = async () => {
    setBusy(true);
    try {
      const data = await reportData();
      download(toReportHtml(data), `testexpress-report-${stamp()}.html`, "text/html;charset=utf-8");
    } catch (err) {
      // Never leave the button spinning on a failure nobody can see.
      console.warn("[TestRunner] report could not be built:", err);
      window.alert(`The report could not be built: ${err.message}`);
    } finally {
      setBusy(false);
    }
  };

  // The last few runs as bars, oldest left. Pass/fail is a colour and nothing
  // else is encoded: at this size a height would be unreadable, and the only
  // question being asked of it is "has this been steady".
  const spark = (history) => {
    const recent = history.slice(0, 8).reverse();
    if (!recent.length) return <span style={{ color: "var(--tr-border-strong)", fontSize: 10 }}>—</span>;
    return (
      <span style={S.reportSparkRow} title={`${recent.length} most recent runs, oldest first`}>
        {recent.map((h, i) => (
          <span
            key={i}
            style={{
              ...S.reportSparkBar,
              background: h.status === "failed" ? "var(--tr-rec)" : "var(--tr-pass)",
              opacity: i === recent.length - 1 ? 1 : 0.55,
            }}
          />
        ))}
      </span>
    );
  };

  const sortBtn = (key, label, align) => (
    <button
      style={{ ...S.reportSortBtn, justifyContent: align === "right" ? "flex-end" : "flex-start" }}
      onClick={() => setSort((s) => ({ key, dir: s.key === key ? -s.dir : 1 }))}
      title={`Sort by ${label.toLowerCase()}`}
    >
      {label}
      {sort.key === key && <span style={{ color: "var(--tr-accent)" }}>{sort.dir === 1 ? "▾" : "▴"}</span>}
    </button>
  );

  const FILTERS = [
    { id: "all", label: `All ${rows.length}` },
    { id: "passing", label: `Passing ${totals.passing}` },
    { id: "failing", label: `Failing ${totals.failing}` },
    { id: "flaky", label: `Flaky ${totals.flaky}` },
    { id: "never", label: `Not run ${totals.never}` },
  ];

  // One download, not three. CSV and JSON were formats looking for a reader —
  // the thing anyone actually wants to be handed is the report itself.
  const extentButton = (
    <button
      style={{
        ...S.dataToolBtn,
        color: "var(--tr-accent)",
        borderColor: "var(--tr-accent-line)",
        cursor: busy ? "progress" : "pointer",
        opacity: blocked || !rows.length ? 0.45 : 1,
      }}
      disabled={busy || !!blocked || !rows.length}
      onClick={downloadHtml}
      title={
        blocked ||
        "A self-contained Extent-style HTML report — dashboard, categories, every test's steps, and the failure screenshots. Opens in any browser, prints, and needs nothing else."
      }
    >
      {busy ? (
        <>
          <span style={{ ...S.icon, ...S.spin, width: 10, height: 10, borderTopColor: "var(--tr-accent)" }} /> Collecting
          screenshots…
        </>
      ) : (
        <>
          <DownloadIcon size={10} /> Extent Report
        </>
      )}
    </button>
  );

  const failingNotice = failures.length > 0 && (
    <section style={{ ...S.setSection, background: "var(--tr-panel)", border: "1px solid var(--tr-border)", borderRadius: 10, padding: 14, margin: 0 }}>
      <div style={S.setSectionLabel}>What is failing</div>
      <div style={S.setRowHint}>The step each red test stopped on. Two tests on one line is one broken thing, not two.</div>
      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        {failures.map((f) => (
          <div key={f.key} style={S.failRow}>
            <span style={S.failCount} title={`${f.tests.length} test case(s) stop here`}>
              ×{f.tests.length}
            </span>
            <span style={{ minWidth: 0 }}>
              <span style={S.failStep}>
                {f.verb && <span style={S.failVerb}>{f.verb}</span>}
                {f.label}
              </span>
              <span style={S.failTests}>{f.tests.map((r) => r.test.name).join(" · ")}</span>
            </span>
            <button style={S.dataToolBtn} onClick={() => onOpenTest(f.tests[0].test.id)} title={`Open "${f.tests[0].test.name}"`}>
              Open
            </button>
          </div>
        ))}
      </div>
    </section>
  );

  const perTestTable = (
    <div style={{ background: "var(--tr-panel)", border: "1px solid var(--tr-border)", borderRadius: 10, padding: 14 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
        <div style={REC.pace}>
          {FILTERS.map((f) => (
            <button
              key={f.id}
              onClick={() => setFilter(f.id)}
              style={{ ...REC.paceBtn, ...(filter === f.id ? REC.paceBtnActive : {}) }}
              aria-pressed={filter === f.id}
            >
              {f.label}
            </button>
          ))}
        </div>
        <select
          value={lifecycle}
          onChange={(e) => setLifecycle(e.target.value)}
          aria-label="Filter by test status"
          style={{ ...S.dataToolBtn, cursor: "pointer" }}
        >
          <option value="">Any status</option>
          {LIFECYCLE.map((l) => (
            <option key={l.value} value={l.value}>{l.label}</option>
          ))}
        </select>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter by name, suite or tag…"
          spellCheck={false}
          style={{ ...S.dataInput, flex: "1 1 170px", minWidth: 130 }}
          aria-label="Filter the report"
        />
      </div>
      {!rows.length ? (
        <div style={S.setRowHint}>No tests recorded yet. Once something has run, its history collects here.</div>
      ) : !shown.length ? (
        <div style={S.setRowHint}>
          {query.trim()
            ? `Nothing matches "${query.trim()}".`
            : // Only an empty Failing or Flaky list is good news; an empty Passing
              // or Draft list is just empty.
              (filter === "failing" || filter === "flaky") && !lifecycle
              ? "Nothing matches that filter — which is the good answer."
              : "No tests match these filters."}
        </div>
      ) : (
        <div style={S.reportTable}>
          <div style={S.reportHeadRow}>
            {sortBtn("name", "Test case")}
            <span>Recent</span>
            {sortBtn("attention", "Last run")}
            {sortBtn("rate", "Passed", "right")}
            {sortBtn("duration", "Duration", "right")}
            <span>Where</span>
            {sortBtn("when", "When")}
          </div>
          {shown.map((r) => {
            const Glyph = r.latest && r.latest.browser ? browserIconFor(r.latest.browser) : null;
            return (
              <button
                key={r.test.id}
                style={S.reportRow}
                // Opening the test is the point of the row: a failure here is
                // only ever the start of the question.
                onClick={() => onOpenTest(r.test.id)}
                title={`Open "${r.test.name}"`}
              >
                <span style={{ minWidth: 0 }}>
                  <span style={S.reportName}>{r.test.name}</span>
                  <span style={S.reportSuite}>{r.suite}</span>
                </span>
                <span>{spark(r.history)}</span>
                <span style={{ color: verdictColor(r.latest), fontWeight: 800, fontSize: 11 }}>
                  {r.latest ? (r.latest.status === "failed" ? "✕ failed" : "✓ passed") : "not run"}
                  {r.stats.flaky && <span style={S.flakyChip}>flaky</span>}
                </span>
                <span style={{ textAlign: "right", fontFamily: mono, fontSize: 11 }}>
                  {r.stats.total ? `${r.stats.passed}/${r.stats.total}` : "—"}
                </span>
                <span style={{ textAlign: "right", fontFamily: mono, fontSize: 11, color: "var(--tr-muted)" }}>
                  {r.latest ? fmtMs(r.latest.durationMs) : "—"}
                </span>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 10.5, color: "var(--tr-muted)" }}>
                  {Glyph && <Glyph size={10} />}
                  {r.latest && r.latest.browser
                    ? r.latest.browser === "in-page"
                      ? "In-page"
                      : browserLabel(r.latest.browser)
                    : ""}
                </span>
                <span
                  style={{ fontSize: 10.5, color: "var(--tr-muted)", lineHeight: 1.3, fontVariantNumeric: "tabular-nums" }}
                  title={r.latest ? `Last run ${fmtWhen(r.latest.startedAt)}` : undefined}
                >
                  {r.latest ? <RunStamp ts={r.latest.startedAt} /> : "—"}
                </span>
              </button>
            );
          })}
        </div>
      )}
      <div style={{ ...S.setRowHint, marginTop: 10 }}>
        History is kept per test in this browser — the last {RUN_HISTORY} runs of each.
      </div>
    </div>
  );

  return (
    <ResultsView
      executions={executions}
      // A run opens the first of its tests that still exists; a run whose
      // tests were all deleted has nowhere to go, so it does nothing.
      onOpenRun={(run) => {
        const id = run.testIds.find((tid) => tests.some((t) => t.id === tid));
        if (id) onOpenTest(id);
      }}
      actions={extentButton}
      notice={failingNotice}
      table={perTestTable}
      // A dashboard tile counts tests, not runs, so it lands on the per-test
      // table, where its filter is the one on screen.
      initialLayout={initialFilter || initialLifecycle ? "table" : "rich"}
    />
  );
}

// ---- CI/CD ---------------------------------------------------------------
// The pipeline that runs the recorded suite without anybody remembering to.
//
// A modal for the same reason the others are: this is reached mid-flow, and
// sending someone to another screen would unmount a recording in progress.
//
// It generates a file rather than pressing a button on anything. TestExpress has
// no credentials for your CI provider and should not ask for any — what it can
// do is write the correct pipeline for the tests it just generated, including
// the exact secret names those tests read, which is the part that is fiddly to
// get right by hand.
function CicdModal({ testData, tests, suite, parallel, onClose }) {
  // Reopened as it was left. Each saved value is checked against what is on
  // offer now, so one that no longer exists falls back rather than producing
  // a pipeline for a provider, engine or trigger this version cannot write.
  const saved = useMemo(() => {
    const s = loadPipelineSettings();
    const ids = (list) => new Set(list.map((o) => o.id));
    const browserIds = ids(BROWSERS);
    const picked = Array.isArray(s.browsers) ? s.browsers.filter((b) => browserIds.has(b)) : [];
    return {
      provider: ids(PROVIDERS).has(s.provider) ? s.provider : "github",
      browsers: picked.length ? picked : ["chromium"],
      trigger: ids(TRIGGERS).has(s.trigger) ? s.trigger : "push",
      tag: typeof s.tag === "string" ? s.tag : "",
      branch: typeof s.branch === "string" && s.branch.trim() ? s.branch : "main",
      headed: s.headed === true,
    };
  }, []);
  const [provider, setProvider] = useState(saved.provider);
  const [browsers, setBrowsers] = useState(saved.browsers);
  const [trigger, setTrigger] = useState(saved.trigger);
  const [tag, setTag] = useState(saved.tag);
  const [branch, setBranch] = useState(saved.branch);
  const [headed, setHeaded] = useState(saved.headed);
  const [tab, setTab] = useState("pipeline"); // pipeline | schedule
  // Saved as they change, so Done, ✕, Escape and a click outside all keep them.
  useEffect(() => {
    persistPipelineSettings({ provider, browsers, trigger, tag, branch, headed });
  }, [provider, browsers, trigger, tag, branch, headed]);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Which set the suite runs against — read only for which of its values are
  // secret, so the pipeline declares exactly the secrets these tests need.
  const liveSet = setFor(testData, {});

  // Offered rather than typed: a tag misspelt here produces a pipeline that
  // matches no test and passes, which is the worst possible failure mode for a
  // regression suite.
  const knownTags = useMemo(() => {
    const out = [];
    (tests || []).forEach((t) => tagsOf(t).forEach((x) => out.includes(x) || out.push(x)));
    return out.sort();
  }, [tests]);
  // A remembered tag that no test carries any more would filter to nothing.
  useEffect(() => {
    if (tag && !knownTags.includes(tag)) setTag("");
  }, [tag, knownTags]);

  const generated = useMemo(
    () => toPipeline(provider, { browsers, trigger, tag, branch, set: liveSet, parallel, headed }),
    [provider, browsers, trigger, tag, branch, liveSet, parallel, headed],
  );

  const secrets = useMemo(() => secretEnv(liveSet), [liveSet]);

  // Never empties the list: a pipeline with no engine is a green tick over
  // nothing run, which is worse than having no pipeline at all.
  const toggleBrowser = (id) =>
    setBrowsers((prev) => {
      if (!prev.includes(id)) return [...prev, id];
      return prev.length === 1 ? prev : prev.filter((b) => b !== id);
    });

  const seg = (options, active, pick) => (
    <div style={REC.pace}>
      {options.map((o) => (
        <button
          key={o.id}
          onClick={() => pick(o.id)}
          style={{ ...REC.paceBtn, ...(active === o.id ? REC.paceBtnActive : {}) }}
          aria-pressed={active === o.id}
          title={o.hint || o.label}
        >
          {o.label}
        </button>
      ))}
    </div>
  );

  const scheduled = scheduleId(suite.schedule);
  const tabBtn = (id, label) => (
    <button
      key={id}
      type="button"
      role="tab"
      aria-selected={tab === id}
      onClick={() => setTab(id)}
      style={{ ...CI.tab, ...(tab === id ? CI.tabOn : {}) }}
    >
      {label}
    </button>
  );
  // One labelled form row: the label and a one-line description on the left,
  // the control on the right, so every setting reads the same way.
  const field = (label, hint, control) => (
    <div style={CI.field}>
      <div>
        <div style={CI.label}>{label}</div>
        {hint && <div style={CI.hint}>{hint}</div>}
      </div>
      <div style={{ minWidth: 0 }}>{control}</div>
    </div>
  );

  return (
    <div style={S.setBackdrop} onClick={(e) => e.target === e.currentTarget && onClose()}>
      {/* Wider than the shared sheet: the pipeline tab sets the form beside the
          file it produces, so a change is seen in the YAML as it is made. */}
      <div style={{ ...S.setCard, width: 1040 }} role="dialog" aria-modal="true" aria-label="CI/CD Pipelines">
        <div style={{ ...S.setHead, alignItems: "flex-start" }}>
          <span style={CI.headIcon}>
            <PipelineIcon size={16} />
          </span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={S.setTitle}>CI/CD Pipelines</div>
            <div style={CI.subtitle}>Run your suite automatically — in your CI provider, or on a timer in this browser.</div>
          </div>
          <button onClick={onClose} style={S.setClose} title="Close" aria-label="Close CI/CD" autoFocus>
            <XIcon size={13} />
          </button>
        </div>

        <div role="tablist" aria-label="Automation type" style={CI.tabs}>
          {tabBtn("pipeline", "Pipeline")}
          {tabBtn("schedule", "Browser schedule")}
        </div>

        <div style={{ ...S.setBody, padding: 20 }}>
          {tab === "pipeline" ? (
            <div style={CI.columns}>
              <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
                {field("Provider", "Where the workflow runs.", seg(PROVIDERS, provider, setProvider))}
                {field(
                  "Browsers",
                  `One parallel job per browser. Workers per job: ${parallel ? "all cores (Parallel)" : "one (Sequential)"}.`,
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                    {BROWSERS.map((b) => {
                      const on = browsers.includes(b.id);
                      return (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => toggleBrowser(b.id)}
                          style={{ ...CI.chip, ...(on ? CI.chipOn : {}) }}
                          aria-pressed={on}
                          title={on && browsers.length === 1 ? "At least one browser is required" : b.label}
                        >
                          {on && "✓ "}
                          {b.label}
                        </button>
                      );
                    })}
                  </div>,
                )}
                {field(
                  "Trigger",
                  (TRIGGERS.find((t) => t.id === trigger) || {}).hint,
                  seg(TRIGGERS, trigger, setTrigger),
                )}
                {field(
                  "Branch",
                  "The branch the workflow watches.",
                  <input
                    value={branch}
                    onChange={(e) => setBranch(e.target.value.trim())}
                    style={{ ...S.dataInput, width: "100%", maxWidth: 240 }}
                    spellCheck={false}
                    aria-label="Branch the pipeline watches"
                  />,
                )}
                {field(
                  "Tests",
                  knownTags.length ? "Run every test, or only one tag." : "Tag tests (e.g. @smoke) to run a subset.",
                  <select
                    value={tag}
                    onChange={(e) => setTag(e.target.value)}
                    style={{ ...S.dataSetSelect, width: "100%", maxWidth: 240 }}
                    aria-label="Restrict the pipeline to one tag"
                  >
                    <option value="">All tests</option>
                    {knownTags.map((x) => (
                      <option key={x} value={x}>
                        Tagged @{x}
                      </option>
                    ))}
                  </select>,
                )}
                {field(
                  "Mode",
                  headed
                    ? "Browsers open a window, on a virtual screen (xvfb) since CI has none. Slower."
                    : "Browsers run without a window. Faster; what CI normally uses.",
                  seg(
                    [
                      { id: "headless", label: "Headless", hint: "Run without a browser window" },
                      { id: "headed", label: "Headed", hint: "Run with a browser window, on a virtual screen" },
                    ],
                    headed ? "headed" : "headless",
                    (id) => setHeaded(id === "headed"),
                  ),
                )}
                {secrets.length > 0 &&
                  field(
                    "Secrets",
                    "Add these to your provider's secret store under exactly these names.",
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                      {secrets.map((name) => (
                        <code key={name} style={CI.secret}>
                          {name}
                        </code>
                      ))}
                    </div>,
                  )}
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 8, minWidth: 0 }}>
                <div style={S.cicdCodeWrap}>
                  <div style={REC.codeBar}>
                    <span style={{ fontFamily: mono }}>{generated.file}</span>
                    <span style={{ flex: 1 }} />
                    <CopyButton text={generated.source} title="Copy this pipeline" />
                  </div>
                  <pre style={{ ...REC.codeBody, maxHeight: 460, minHeight: 460 }}>{generated.source}</pre>
                </div>
                <div style={CI.hint}>
                  Commit this file at <code>{generated.file}</code>. TestExpress never connects to your CI provider.
                </div>
              </div>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 2, maxWidth: 640 }}>
              {field(
                "Frequency",
                "Runs every recorded test in this browser.",
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <div style={{ ...REC.pace, ...S.paceAccent }}>
                    {SCHEDULE_PRESETS.map((p) => (
                      <button
                        key={p.id}
                        onClick={() => suite.onPreset(p.id)}
                        disabled={!suite.total}
                        style={{ ...REC.paceBtn, ...(scheduled === p.id ? S.paceBtnAccent : {}), opacity: suite.total ? 1 : 0.4 }}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                  {scheduled === "daily" && (
                    <input
                      type="time"
                      value={suite.schedule?.time || "09:00"}
                      onChange={(e) => suite.onTime(e.target.value)}
                      style={{ ...S.timeInput, borderColor: "var(--tr-accent-line)" }}
                      aria-label="Time of day the suite runs"
                    />
                  )}
                </div>,
              )}
              {field(
                "Status",
                null,
                // The countdown refreshes because the runner re-renders on a
                // timer and this modal is its child: no second ticker here.
                suite.running ? (
                  <span style={{ fontSize: 12.5, color: "var(--tr-warn)", fontWeight: 700 }}>
                    Running — {suite.total - suite.remaining} of {suite.total}
                    <button
                      style={{ ...S.btn, ...S.btnGhost, ...S.btnIcon, padding: "3px 9px", fontSize: 11, marginLeft: 8 }}
                      onClick={suite.onStop}
                    >
                      <StopIcon size={10} /> Stop
                    </button>
                  </span>
                ) : (
                  <span
                    style={{
                      fontSize: 12.5,
                      fontWeight: suite.schedule?.nextRunAt ? 700 : 400,
                      color: suite.schedule?.nextRunAt ? "var(--tr-accent)" : "var(--tr-muted)",
                    }}
                  >
                    {!suite.total
                      ? "No tests recorded yet."
                      : suite.schedule?.nextRunAt
                        ? `Next run ${fmtCountdown(suite.schedule.nextRunAt - Date.now())}`
                        : "Not scheduled"}
                  </span>
                ),
              )}
              {/* The one fact that decides between this and a pipeline. */}
              <div style={CI.note}>
                <ClockIcon size={13} />
                <span>
                  Runs only while TestExpress is open in a tab. For runs that must happen regardless, use a{" "}
                  <button type="button" style={CI.inlineLink} onClick={() => setTab("pipeline")}>
                    pipeline
                  </button>
                  .
                </span>
              </div>
            </div>
          )}
        </div>

        <div style={S.setFoot}>
          <span style={{ flex: 1 }} />
          {tab === "pipeline" && (
            <button
              style={{ ...S.btn, ...S.btnAccent, ...S.btnIcon }}
              onClick={() =>
                // Downloaded under the file's basename: a browser cannot write
                // into .github/workflows, so the path is stated beside the file.
                download(generated.source, generated.file.split("/").pop(), "text/plain;charset=utf-8")
              }
            >
              <DownloadIcon size={13} /> Download {generated.file.split("/").pop()}
            </button>
          )}
          <button style={{ ...S.btn, ...S.btnGhost }} onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

// The CI/CD dialog's own layout: tabs, the two-column pipeline form and its
// labelled rows. Kept beside the component rather than in S, which is the
// runner's shared sheet; nothing else uses these.
const CI = {
  headIcon: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    width: 32,
    height: 32,
    borderRadius: 8,
    flexShrink: 0,
    color: "var(--tr-accent)",
    background: "color-mix(in srgb, var(--tr-accent) 12%, transparent)",
  },
  subtitle: { fontSize: 12, color: "var(--tr-dim)", marginTop: 2 },
  tabs: { display: "flex", gap: 4, padding: "0 20px", borderBottom: "1px solid var(--tr-border)" },
  tab: {
    background: "none",
    border: "none",
    borderBottom: "2px solid transparent",
    padding: "10px 12px",
    marginBottom: -1,
    fontSize: 13,
    fontWeight: 600,
    color: "var(--tr-dim)",
    cursor: "pointer",
  },
  tabOn: { color: "var(--tr-text)", borderBottomColor: "var(--tr-accent)" },
  columns: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(380px, 1fr))", gap: 24, alignItems: "start" },
  field: {
    display: "grid",
    gridTemplateColumns: "130px minmax(0, 1fr)",
    gap: 16,
    alignItems: "start",
    padding: "12px 0",
    borderBottom: "1px solid var(--tr-border)",
  },
  label: { fontSize: 12.5, fontWeight: 700, color: "var(--tr-text)" },
  hint: { fontSize: 11.5, color: "var(--tr-dim)", lineHeight: 1.45, marginTop: 2 },
  chip: {
    fontSize: 12,
    fontWeight: 600,
    padding: "4px 10px",
    borderRadius: 6,
    cursor: "pointer",
    border: "1px solid var(--tr-border)",
    background: "var(--tr-panel)",
    color: "var(--tr-dim)",
  },
  chipOn: {
    color: "var(--tr-accent)",
    borderColor: "var(--tr-accent-line)",
    background: "color-mix(in srgb, var(--tr-accent) 10%, transparent)",
  },
  secret: {
    fontFamily: mono,
    fontSize: 11.5,
    padding: "2px 8px",
    borderRadius: 6,
    color: "var(--tr-warn)",
    border: "1px solid color-mix(in srgb, var(--tr-warn) 35%, transparent)",
  },
  note: {
    display: "flex",
    gap: 8,
    alignItems: "flex-start",
    marginTop: 14,
    padding: "10px 12px",
    borderRadius: 8,
    fontSize: 12,
    color: "var(--tr-text-2)",
    background: "var(--tr-hover)",
    border: "1px solid var(--tr-border)",
  },
  inlineLink: { background: "none", border: "none", padding: 0, font: "inherit", color: "var(--tr-accent)", cursor: "pointer", textDecoration: "underline" },
};

function UserMenu({ themeChoice, theme, onTheme, headless, onHeadless, selfHeal, onSelfHeal, parallel, onParallel, browser, onBrowser, refusal, settingsOpen, onSettingsOpen: setSettingsOpen }) {
  const navigate = useNavigate();
  // Tolerate being rendered outside the provider rather than crashing the whole
  // runner over a decoration.
  const auth = useAuth() || {};
  const user = auth.user || null;
  // Set only while a Super Admin is logged in as this user.
  const { impersonator, switchBack } = useSwitchBack();
  const [open, setOpen] = useState(false);
  const boxRef = useRef(null);
  // Fetched on each opening rather than once, because a laptop moves between
  // networks while the app stays open. The last answer stays on screen while
  // the next one loads, and a failure leaves the line out rather than an error.
  const [ip, setIp] = useState(null);
  useEffect(() => {
    if (!open || !user) return undefined;
    let live = true;
    getClientIp()
      .then((value) => live && setIp(value))
      .catch(() => live && setIp(null));
    return () => {
      live = false;
    };
  }, [open, user]);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // Same derivation the owner stamp uses, so the rail cannot call someone one
  // thing while the menu they signed in through calls them another.
  const name = displayName(user);

  return (
    <div ref={boxRef} className="tr-account" style={{ position: "relative", marginLeft: 4 }}>
      {/* A bare circle reads as a picture of someone, not as something to
          press. The caret is the convention that says otherwise — it is what
          every account menu uses — and the button now carries a hover and an
          open state of its own, so the affordance survives on a device with
          no pointer to hover with. */}
      <button
        className="tr-avatarbtn"
        onClick={() => setOpen((o) => !o)}
        style={S.avatarBtn}
        title={
          user
            ? `${name}${user.email ? ` — ${user.email}` : ""} — account menu`
            : "Not signed in — account menu"
        }
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={user ? `Account: ${name}` : "Account"}
      >
        <span style={{ ...S.avatar, ...(user ? S.avatarKnown : S.avatarAnon) }}>
          <AvatarFace user={user} />
        </span>
        {/* Who is signed in, spelled out rather than left to the tooltip. A
            picture only identifies you to somebody who already knows your face,
            and this bar is where a shared machine gets used by two people in a
            row — the name and address are what catch that before a test is
            recorded under the wrong owner. Both truncate rather than wrap, so a
            long address cannot reflow the bar. */}
        <span className="tr-avatarwho" style={S.avatarWho}>
          <span style={S.avatarName}>{name || "Not signed in"}</span>
          {user?.email && <span style={S.avatarEmail}>{user.email}</span>}
          {/* Under the address, because they qualify it: two accounts on one
              machine can differ only by what each is allowed to do. The role
              says which pages, the plan says which capabilities — and it is the
              plan that explains a greyed-out engine, so it belongs where the
              engine is greyed out rather than only in Super Admin. */}
          {(user?.role || user) && (
            <span style={S.avatarTags}>
              {user?.role && <span style={S.avatarRole}>{roleName(user.role)}</span>}
              {user && (
                <span
                  style={S.avatarPlan}
                  title={`${planOfUser(user)} plan — what this account may use`}
                >
                  {planOfUser(user)}
                </span>
              )}
            </span>
          )}
        </span>
        <CaretIcon dir={open ? "up" : "down"} size={13} />
      </button>

      {open && (
        <div style={S.menu} role="menu">
          {/* No name or email here: the button that opens this menu now carries
              both, an inch above, and repeating them was the same fact twice.
              What is left is what the bar has no room for — the role and the
              practice — so the head is drawn only when there is one, rather than
              leaving a picture of somebody sitting above the items on its own. */}
          {(user?.practiceName || (user && ip)) && (
            <div style={S.menuHead}>
              {user.practiceName && <span style={S.roleChip}>{user.practiceName}</span>}
              {ip && (
                <span style={S.menuSub} title="The address your requests reach the server from">
                  IP {ip}
                </span>
              )}
            </div>
          )}

          {user ? (
            <>
              <button
                role="menuitem"
                style={S.menuItem}
                onClick={() => {
                  setOpen(false);
                  setSettingsOpen("account");
                }}
              >
                <UserIcon size={13} /> Profile
              </button>
              <button
                role="menuitem"
                style={S.menuItem}
                onClick={() => {
                  setOpen(false);
                  setSettingsOpen("preferences");
                }}
              >
                <GearIcon size={13} /> User Settings
              </button>
              {/* The only way into account administration.
                  /SuperAdmin was reachable solely by typing the URL: the menu
                  that lists the pages a signed-in user has did not mention it,
                  and the one navigation table that did -- practiceServices in
                  constants.js -- is imported by nothing and renders nowhere.
                  Shown only to a role RoleRoute will admit, so the entry never
                  offers a door that closes in your face. */}
              {canVisit("/SuperAdmin", user.role) && (
                <button
                  role="menuitem"
                  style={S.menuItem}
                  onClick={() => {
                    setOpen(false);
                    navigate("/SuperAdmin");
                  }}
                >
                  <LockIcon size={13} /> Super Admin
                </button>
              )}
              {/* Above Sign out, because during a "log in as" it is the exit
                  the admin wants: Sign out would end their own session too. */}
              {switchBack && (
                <button
                  role="menuitem"
                  style={{ ...S.menuItem, fontWeight: 700 }}
                  title={"Return to " + (impersonator.name || impersonator.email)}
                  onClick={() => {
                    setOpen(false);
                    switchBack();
                  }}
                >
                  <LockIcon size={13} /> Switch back to Super Admin
                </button>
              )}
              {/* Signs out in place: the dedicated /Logout page no longer exists,
                  so the session is cleared through the same context and the user
                  is dropped back on the login screen. */}
              <button
                role="menuitem"
                style={{ ...S.menuItem, color: "var(--tr-rec)" }}
                onClick={() => {
                  setOpen(false);
                  if (typeof auth.logout === "function") {
                    auth.logout();
                  } else {
                    localStorage.removeItem("isLoggedIn");
                    localStorage.removeItem("user");
                    localStorage.removeItem("loggedInUser");
                  }
                  navigate("/my-app");
                }}
              >
                <LogOutIcon size={13} /> Sign out
              </button>
            </>
          ) : (
            <button
              role="menuitem"
              style={S.menuItem}
              onClick={() => {
                setOpen(false);
                navigate("/my-app");
              }}
            >
              <LogOutIcon size={13} /> Sign in
            </button>
          )}
        </div>
      )}

      {settingsOpen && (
        <UserSettingsModal
          user={user}
          name={name}
          refusal={refusal}
          themeChoice={themeChoice}
          theme={theme}
          onTheme={onTheme}
          headless={headless}
          onHeadless={onHeadless}
          selfHeal={selfHeal}
          onSelfHeal={onSelfHeal}
          parallel={parallel}
          onParallel={onParallel}
          browser={browser}
          onBrowser={onBrowser}
          initialTab={settingsOpen}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </div>
  );
}

// ---- brand ---------------------------------------------------------------
// The mark lives in ./TestExpressMark, so the public landing page can wear the
// same logo without importing this module to get it.

// ---- icons ---------------------------------------------------------------
// Icon itself lives in ./testrunner/viewKit, shared with the views that draw their own.

function TrashIcon(props) {
  return (
    <Icon {...props}>
      <path d="M3 6h18" />
      <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6M14 11v6" />
    </Icon>
  );
}

// A project: the container everything else lives in.
function FolderIcon(props) {
  return (
    <Icon {...props}>
      <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
    </Icon>
  );
}

// A suite: stacked sheets, because a suite is many test cases seen as one.
function LayersIcon(props) {
  return (
    <Icon {...props}>
      <path d="M12 2 2 7l10 5 10-5z" />
      <path d="M2 12l10 5 10-5" />
      <path d="M2 17l10 5 10-5" />
    </Icon>
  );
}

// A test case.
function BeakerIcon(props) {
  return (
    <Icon {...props}>
      <path d="M8 3h8" />
      <path d="M9 3v6l-5 9a2 2 0 0 0 1.8 3h12.4a2 2 0 0 0 1.8-3l-5-9V3" />
      <path d="M6.6 15h10.8" />
    </Icon>
  );
}

// Tests belonging to no suite.
function InboxIcon(props) {
  return (
    <Icon {...props}>
      <path d="M22 12h-6l-2 3h-4l-2-3H2" />
      <path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" />
    </Icon>
  );
}

function PencilIcon(props) {
  return (
    <Icon {...props}>
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z" />
    </Icon>
  );
}

// Named test data — the values steps refer to instead of literals.
function DatabaseIcon(props) {
  return (
    <Icon {...props}>
      <ellipse cx="12" cy="5" rx="9" ry="3" />
      <path d="M3 5v14c0 1.66 4.03 3 9 3s9-1.34 9-3V5" />
      <path d="M3 12c0 1.66 4.03 3 9 3s9-1.34 9-3" />
    </Icon>
  );
}

function PlusIcon(props) {
  return (
    <Icon {...props}>
      <path d="M12 5v14M5 12h14" />
    </Icon>
  );
}

// Solid, not outlined: play reads as a button, and a hollow triangle at 10px
// reads as noise.
function PlayIcon(props) {
  return (
    <Icon fill="currentColor" stroke="none" {...props}>
      <path d="M8 5.5v13l11-6.5z" />
    </Icon>
  );
}

function StopIcon(props) {
  return (
    <Icon fill="currentColor" stroke="none" {...props}>
      <rect x="6" y="6" width="12" height="12" rx="1.5" />
    </Icon>
  );
}

function ClockIcon(props) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3.5 2" />
    </Icon>
  );
}

// Past runs: the clock, wound back.
// Three bars of differing height: the mark every product uses for a report.
// Drawn on the same 24-grid as the rest so it can sit in a row of them without
// the line reflowing.
function ChartIcon(props) {
  return (
    <Icon {...props}>
      <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
    </Icon>
  );
}

function HistoryIcon(props) {
  return (
    <Icon {...props}>
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
      <path d="M3 3v5h5" />
      <path d="M12 7.5V12l3 1.8" />
    </Icon>
  );
}

// Export / import. The ⭳ and ⭱ these replace are outside the basic glyph
// coverage of several shipped fonts.
function DownloadIcon(props) {
  return (
    <Icon {...props}>
      <path d="M12 3v12" />
      <path d="M7 11l5 5 5-5" />
      <path d="M4 20h16" />
    </Icon>
  );
}

function UploadIcon(props) {
  return (
    <Icon {...props}>
      <path d="M12 16V4" />
      <path d="M7 9l5-5 5 5" />
      <path d="M4 20h16" />
    </Icon>
  );
}

// The Playwright spec download: a file that is code.
function FileCodeIcon(props) {
  return (
    <Icon {...props}>
      <path d="M14 2H7a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7z" />
      <path d="M14 2v5h5" />
      <path d="M10 13l-2 2 2 2M14 13l2 2-2 2" />
    </Icon>
  );
}

// Two sheets, offset. The universal copy mark.
function CopyIcon(props) {
  return (
    <Icon {...props}>
      <rect x="9" y="9" width="12" height="12" rx="2" />
      <path d="M6 15H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v1" />
    </Icon>
  );
}

// Confirmation that something landed. Drawn on the same grid as the rest so it
// can swap in for another icon without the row reflowing by a pixel.
function CheckIcon(props) {
  return (
    <Icon {...props}>
      <path d="M20 6L9 17l-5-5" />
    </Icon>
  );
}

// Headed vs headless. Deliberately not a moon — that now means dark theme two
// buttons away, and "headless" is about whether you can watch the run.
function MonitorIcon(props) {
  return (
    <Icon {...props}>
      <rect x="2.5" y="4" width="19" height="12" rx="2" />
      <path d="M9 20h6M12 16v4" />
    </Icon>
  );
}

// The drag handle on the insert-step palette's header. Six dots is the
// convention for "this can be moved", and drawn rather than typed for the
// reason at the top of this section — the braille glyph usually used for it has
// no coverage in the default Windows UI font stack and lands as a tofu box.
function GripIcon(props) {
  return (
    <Icon fill="currentColor" stroke="none" {...props}>
      <circle cx="9" cy="6" r="1.6" />
      <circle cx="15" cy="6" r="1.6" />
      <circle cx="9" cy="12" r="1.6" />
      <circle cx="15" cy="12" r="1.6" />
      <circle cx="9" cy="18" r="1.6" />
      <circle cx="15" cy="18" r="1.6" />
    </Icon>
  );
}

// A native recording, against the MonitorIcon above: the two sit side by side
// in the rail's type chip, so a phone drawn on the same grid at the same stroke
// weight is what makes them read as one pair rather than two decorations.
function MobileIcon(props) {
  return (
    <Icon {...props}>
      <rect x="7" y="2.5" width="10" height="19" rx="2.5" />
      <path d="M10.5 18.5h3" />
    </Icon>
  );
}

function EyeOffIcon(props) {
  return (
    <Icon {...props}>
      <path d="M10.6 5.2A9.9 9.9 0 0 1 12 5c5.5 0 9 6 9 6a15.6 15.6 0 0 1-3 3.6" />
      <path d="M6.3 6.7A15.6 15.6 0 0 0 3 11s3.5 6 9 6a9.6 9.6 0 0 0 4.4-1.1" />
      <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
      <path d="M3 3l18 18" />
    </Icon>
  );
}

// Self-healing on: a locator that repairs itself.
function WandIcon(props) {
  return (
    <Icon {...props}>
      <path d="M4 20L16.5 7.5" />
      <path d="M18 3.5l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9z" />
      <path d="M6.5 4.5l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4L4.5 6.5l1.4-.6z" />
    </Icon>
  );
}

// Two lanes moving at once: a pipeline given every core.
//
// Lanes with arrowheads rather than the usual three stacked bars, which at 12px
// is indistinguishable from a list icon — the heads are what say these are
// running rather than merely stacked, and two of them is what says "more than
// one", against the single lane below.
function ParallelIcon(props) {
  return (
    <Icon {...props}>
      <path d="M3 8h13M3 16h13" />
      <path d="M17 5l4 3-4 3M17 13l4 3-4 3" />
    </Icon>
  );
}

// One lane: a pipeline walked a test at a time.
function SequentialIcon(props) {
  return (
    <Icon {...props}>
      <path d="M3 12h13" />
      <path d="M17 9l4 3-4 3" />
    </Icon>
  );
}

// Self-healing off: what was recorded is what runs.
function DeployIcon(props) {
  return (
    <Icon {...props}>
      <path d="M12 3v12" />
      <path d="m7 8 5-5 5 5" />
      <path d="M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4" />
    </Icon>
  );
}

function LockIcon(props) {
  return (
    <Icon {...props}>
      <rect x="4" y="10.5" width="16" height="10" rx="2" />
      <path d="M8 10.5V7a4 4 0 0 1 8 0v3.5" />
    </Icon>
  );
}

/** Several people: a team, as opposed to the single figure for an account. */
function UsersIcon(props) {
  return (
    <Icon {...props}>
      <circle cx="9" cy="8" r="3.4" />
      <path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
      <path d="M16 5.2a3.4 3.4 0 0 1 0 5.6M17.5 14.4A6.5 6.5 0 0 1 21.5 20" />
    </Icon>
  );
}

function EyeIcon(props) {
  return (
    <Icon {...props}>
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </Icon>
  );
}

function UserIcon(props) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" />
    </Icon>
  );
}

function GearIcon(props) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="3.2" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.9-1.2l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 3 15H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.2-2.9l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 10 4.6V4a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0 1.2 2.9H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5.9z" />
    </Icon>
  );
}

function LogOutIcon(props) {
  return (
    <Icon {...props}>
      <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
      <path d="M10 17l-5-5 5-5" />
      <path d="M5 12h12" />
    </Icon>
  );
}

function SunIcon(props) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="4.5" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </Icon>
  );
}

// ---- browser engines -----------------------------------------------------
// In colour, unlike every other icon here: they used to be one-colour line art
// that followed the theme, and at 12px three grey rings were hard to tell
// apart. A segmented control's selection still shows through its background,
// so the marks keeping their own colours costs nothing there. Simplified
// versions of each mark, not the official artwork; the label carries the name.

/**
 * A full-colour browser mark. Unlike Icon it is filled and keeps its own
 * colours, because a browser is recognised by its logo's colours as much as
 * its shape; `currentColor` would turn all three into the same grey ring.
 */
const BrowserMark = ({ size = 13, children, ...rest }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    aria-hidden="true"
    style={{ flexShrink: 0, display: "block" }}
    {...rest}
  >
    {children}
  </svg>
);

// Chromium: the three-segment wheel in Chromium's blues, round a white ring
// and a blue hub.
function ChromiumIcon(props) {
  return (
    <BrowserMark {...props}>
      {/* Three clearly separate blues: closer shades blur into one disc at icon size. */}
      <path d="M12 12 3.34 7A10 10 0 0 1 20.66 7Z" fill="#0B57D0" />
      <path d="M12 12 20.66 7A10 10 0 0 1 12 22Z" fill="#A8C7FA" />
      <path d="M12 12 12 22A10 10 0 0 1 3.34 7Z" fill="#4C8DF6" />
      <circle cx="12" cy="12" r="5" fill="#fff" />
      <circle cx="12" cy="12" r="3.7" fill="#0B57D0" />
    </BrowserMark>
  );
}

// Firefox: the warm orange-to-purple globe with the fox's flame wrapping it,
// simplified to what still reads at 12px.
function FirefoxIcon(props) {
  return (
    <BrowserMark {...props}>
      <defs>
        {/* Shared ids: every Firefox mark is identical, so one definition serves them all. */}
        <linearGradient id="trFirefoxFox" x1="0.8" y1="0.05" x2="0.2" y2="0.95">
          <stop offset="0" stopColor="#FFF44F" />
          <stop offset="0.3" stopColor="#FF980E" />
          <stop offset="0.65" stopColor="#FF3647" />
          <stop offset="1" stopColor="#E31587" />
        </linearGradient>
        <radialGradient id="trFirefoxGlobe" cx="0.4" cy="0.35" r="0.75">
          <stop offset="0" stopColor="#9059FF" />
          <stop offset="1" stopColor="#3A1C9C" />
        </radialGradient>
      </defs>
      {/* The globe, then the fox wrapped round it from the top right, tail sweeping under. */}
      <circle cx="12" cy="12.6" r="7.4" fill="url(#trFirefoxGlobe)" />
      <path
        d="M19.6 6.4c1.6 2 2.4 4.3 2.4 6.6A10 10 0 0 1 2.5 15.6C3.6 18.8 7 21 11.4 20.8c4.3-.2 7.4-3.4 7.5-7.4.1-2.6-1.3-4.9-3.4-6.2 1.6 1.7 1.9 4 .9 6-1 2-3.2 3.1-5.4 2.8-2.7-.4-4.5-2.8-4.3-5.4.1-1.4.8-2.6 1.8-3.4-.4-1.1-.3-2.3.2-3.3.7 1 1.8 1.6 3 1.8 0-1.5.7-2.9 1.8-3.8-1.6.1-3.2.6-4.5 1.5C10.5 2.5 15.9 2 19.6 6.4Z"
        fill="url(#trFirefoxFox)"
      />
    </BrowserMark>
  );
}

// WebKit: Safari's compass, which is how the engine is recognised: a blue dial
// with the red-and-white needle.
function WebKitIcon(props) {
  return (
    <BrowserMark {...props}>
      <defs>
        <linearGradient id="trSafariDial" x1="0.5" y1="0" x2="0.5" y2="1">
          <stop offset="0" stopColor="#19D7FF" />
          <stop offset="1" stopColor="#1E64F0" />
        </linearGradient>
      </defs>
      <circle cx="12" cy="12" r="10.5" fill="#fff" />
      <circle cx="12" cy="12" r="9.6" fill="url(#trSafariDial)" />
      {/* The four cardinal ticks, which are what make it read as a compass. */}
      <path d="M12 3.6v2M12 18.4v2M3.6 12h2M18.4 12h2" stroke="#fff" strokeWidth="1.2" strokeLinecap="round" />
      <path d="M18.3 5.7 13.4 13.4 10.6 10.6Z" fill="#FF3B30" />
      <path d="M5.7 18.3 10.6 10.6 13.4 13.4Z" fill="#fff" />
    </BrowserMark>
  );
}

// A browser this build has no mark for — an id from a stored preference or an
// old report, so it still gets an icon rather than a gap.
function GlobeIcon(props) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18" />
      <path d="M12 3a15 15 0 0 1 0 18a15 15 0 0 1 0-18z" />
    </Icon>
  );
}

// The  engine is not a Playwright browser — it is the one you are in,
// driving an iframe — so it takes the screen glyph, not an engine mark.
const browserIconFor = (id) =>
  ({
    chromium: ChromiumIcon,
    firefox: FirefoxIcon,
    webkit: WebKitIcon,
    "": MonitorIcon,
  })[id] || GlobeIcon;

// Dismiss.
function XIcon(props) {
  return (
    <Icon {...props}>
      <path d="M18 6L6 18M6 6l12 12" />
    </Icon>
  );
}

function MoonIcon(props) {
  return (
    <Icon {...props}>
      <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
    </Icon>
  );
}

// Folded/unfolded is the same glyph rotated, so the two states cannot drift
// apart — and the rotation animates, which the two separate ▸/▾ glyphs could
// never do.
function ChevronIcon({ open, size = 11 }) {
  return (
    <Icon
      size={size}
      style={{
        flexShrink: 0,
        display: "block",
        transform: open ? "rotate(90deg)" : "none",
        transition: "transform 0.15s ease",
      }}
    >
      <path d="M9 18l6-6-6-6" />
    </Icon>
  );
}

// The same chevron again, pointing along a list rather than into a fold —
// previous/next on the tree's pagers, and up/down on the account menu. One
// glyph turned four ways rather than four glyphs, so they cannot drift apart.
const CARET_TURN = { right: 0, down: 90, left: 180, up: 270 };

function CaretIcon({ dir = "right", size = 11 }) {
  return (
    <Icon
      size={size}
      style={{
        flexShrink: 0,
        display: "block",
        transform: `rotate(${CARET_TURN[dir] || 0}deg)`,
        transition: "transform 0.15s ease",
      }}
    >
      <path d="M9 18l6-6-6-6" />
    </Icon>
  );
}

function StatusIcon({ status }) {
  if (status === "running")
    return <span style={{ ...S.icon, ...S.spin, borderTopColor: "var(--tr-info)" }} />;
  if (status === "passed")
    return <span style={{ ...S.iconSolid, background: "var(--theme-500)", color: "#fff" }}>✓</span>;
  if (status === "failed")
    return <span style={{ ...S.iconSolid, background: "#ef4444" }}>✕</span>;
  if (status === "skipped")
    return <span style={{ ...S.iconSolid, background: "var(--tr-border-strong)", color: "var(--tr-soft)" }}>–</span>;
  return <span style={{ ...S.iconSolid, background: "var(--tr-border)", color: "var(--tr-muted)", border: "1px solid #334155" }} />;
}

// ---- styles -------------------------------------------------------------
const S = {
  page: {
    minHeight: "100vh",
    background: "var(--tr-bg)",
    color: "var(--tr-text)",
    fontFamily: "'Outfit', system-ui, sans-serif",
    display: "flex",
    flexDirection: "column",
  },
  topbar: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "14px 20px",
    borderBottom: "1px solid #1e293b",
    background: "var(--tr-panel)",
    flexWrap: "wrap",
    gap: 12,
  },
  // Italic, heavy, letter-spaced, in the brand colour — matching the mark
  // beside it. Its own token rather than the pass green it used to borrow: the
  // product's name is not a status, and sharing a variable with one meant the
  // wordmark could only ever be whatever colour "passed" was.
  wordmark: {
    fontSize: 17,
    fontWeight: 900,
    fontStyle: "italic",
    letterSpacing: "0.06em",
    color: "var(--tr-brand)",
    lineHeight: 1.1,
  },
  playwrightDot: {
    width: 34,
    height: 34,
    borderRadius: 9,
    background: "radial-gradient(circle at 35% 30%, var(--theme-400), var(--theme-600) 70%)",
    boxShadow: "0 0 0 3px rgb(var(--theme-500-rgb) / 0.15)",
    display: "inline-block",
    flexShrink: 0,
  },
  title: { fontSize: 16, fontWeight: 800, letterSpacing: "-0.01em" },
  subtitle: { fontSize: 12, color: "var(--tr-dim)" },
  // ---- footer ---------------------------------------------------------------
  footer: {
    flexShrink: 0,
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 12,
    padding: "16px 24px",
    borderTop: "1px solid #1e293b",
    background: "var(--tr-panel)",
  },
  footerText: { fontSize: 12, color: "var(--tr-dim)" },
  footerSite: { fontSize: 12, fontWeight: 600, color: "var(--tr-accent)", textDecoration: "none" },
  footerSocial: { display: "flex", alignItems: "center", gap: 10 },
  footerSocialLink: { lineHeight: 0 },
  // ---- account ------------------------------------------------------------
  topbarDivider: {
    width: 1,
    alignSelf: "stretch",
    minHeight: 24,
    background: "var(--tr-border)",
    margin: "0 2px",
    flexShrink: 0,
  },
  // The pressable wrapper: avatar, then who is signed in, then the caret.
  // Padded tighter on the left so the circle sits where it did before and the
  // text and caret are what the row grew by.
  avatarBtn: {
    display: "inline-flex",
    alignItems: "center",
    gap: 8,
    padding: "3px 9px 3px 3px",
    background: "transparent",
    border: "1px solid transparent",
    borderRadius: 999,
    color: "var(--tr-soft)",
    cursor: "pointer",
    fontFamily: "inherit",
    flexShrink: 0,
  },
  // Name over email, beside the picture. Capped rather than free-flowing: the
  // top bar is a single row of controls, and an address like
  // "firstname.lastname@some-practice.example.com" would otherwise push Export
  // and Import off the end of it on a narrow window.
  avatarWho: {
    display: "flex",
    flexDirection: "column",
    minWidth: 0,
    maxWidth: 190,
    textAlign: "left",
    lineHeight: 1.25,
  },
  avatarName: {
    fontSize: 12.5,
    fontWeight: 700,
    color: "var(--tr-text)",
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
  },
  avatarEmail: {
    fontSize: 10.5,
    fontWeight: 500,
    color: "var(--tr-dim)",
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
  },
  // The two chips share a line and wrap, because "Receptionist" and
  // "Enterprise" together are wider than the 190px column.
  avatarTags: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 4,
    marginTop: 2,
    maxWidth: "100%",
  },
  // The plan. Neutral rather than accent-coloured, so it does not read as a
  // second role — the accent chip beside it is the role, and two identical
  // chips would invite comparing the wrong pair of words.
  avatarPlan: {
    fontSize: 9,
    fontWeight: 800,
    letterSpacing: "0.06em",
    textTransform: "uppercase",
    color: "var(--tr-soft)",
    background: "var(--tr-track)",
    border: "1px solid var(--tr-border-strong)",
    borderRadius: 999,
    padding: "0 6px",
    lineHeight: "14px",
    whiteSpace: "nowrap",
    cursor: "help",
  },
  // The role, as its own chip under the email. alignSelf rather than a block:
  // a chip stretched to the 190px column would read as a bar, and it has to be
  // as wide as the word it holds.
  avatarRole: {
    alignSelf: "flex-start",
    maxWidth: "100%",
    fontSize: 9,
    fontWeight: 800,
    letterSpacing: "0.06em",
    textTransform: "uppercase",
    color: "var(--tr-accent)",
    background: "var(--tr-accent-bg-2)",
    border: "1px solid var(--tr-accent-line)",
    borderRadius: 999,
    padding: "0 6px",
    lineHeight: "14px",
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
  },
  avatar: {
    width: AVATAR_PX,
    height: AVATAR_PX,
    borderRadius: 999,
    // Clips the photo to the circle here rather than leaving it to the image's
    // own radius: a rounded image anti-aliased over the gradient behind it
    // leaves a soft halo at its edge, which reads as a blurred picture.
    overflow: "hidden",
    padding: 0,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    fontFamily: "inherit",
    fontSize: 12.5,
    fontWeight: 900,
    letterSpacing: "0.02em",
    cursor: "pointer",
    flexShrink: 0,
  },
  // Signed in: the brand gradient, same two stops as the TestExpress mark.
  avatarKnown: {
    background: "linear-gradient(160deg, var(--theme-300), var(--theme-500))",
    color: "var(--theme-900)",
    border: "1px solid rgb(var(--theme-300-rgb) / 0.55)",
  },
  avatarAnon: {
    background: "var(--tr-border)",
    color: "var(--tr-soft)",
    border: "1px solid #334155",
  },
  menu: {
    position: "absolute",
    top: "calc(100% + 8px)",
    right: 0,
    zIndex: 90, // under the recorder modal (100), over the page
    width: 244,
    background: "var(--tr-bg)",
    border: "1px solid #334155",
    borderRadius: 12,
    boxShadow: "0 18px 44px rgba(0,0,0,0.5)",
    padding: 6,
    display: "flex",
    flexDirection: "column",
    gap: 2,
  },
  // All that is left here: the practice. The picture, the name, the email and
  // the role have all moved to the button above, so this is a single chip
  // rather than an identity block, and it wraps because a practice name can be
  // longer than the menu is wide.
  menuHead: {
    display: "flex",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 5,
    padding: "6px 8px 9px",
    borderBottom: "1px solid #1e293b",
    marginBottom: 4,
  },
  menuName: {
    fontSize: 13,
    fontWeight: 700,
    color: "var(--tr-text)",
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
  },
  menuSub: {
    fontSize: 11,
    color: "var(--tr-dim)",
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
  },
  roleChip: {
    fontSize: 9.5,
    fontWeight: 800,
    letterSpacing: "0.06em",
    textTransform: "uppercase",
    color: "var(--tr-accent)",
    background: "color-mix(in srgb, var(--tr-accent) 10%, transparent)",
    border: "1px solid color-mix(in srgb, var(--tr-accent) 30%, transparent)",
    borderRadius: 999,
    padding: "1px 7px",
    display: "inline-block",
  },
  menuItem: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    width: "100%",
    background: "transparent",
    border: "none",
    borderRadius: 8,
    padding: "8px 9px",
    fontFamily: "inherit",
    fontSize: 12.5,
    fontWeight: 600,
    color: "var(--tr-text-2)",
    cursor: "pointer",
    textAlign: "left",
  },
  // ---- user settings modal ------------------------------------------------
  setBackdrop: {
    position: "fixed",
    inset: 0,
    background: "rgba(2,6,23,0.72)",
    backdropFilter: "blur(3px)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
    // Above the recorder modal (100) and its floating palette (120): settings
    // is opened on top of whatever is already on screen and must not land under
    // it.
    zIndex: 130,
  },
  setCard: {
    width: 540,
    maxWidth: "96vw",
    maxHeight: "88vh",
    background: "var(--tr-bg)",
    border: "1px solid #334155",
    borderRadius: 16,
    boxShadow: "0 30px 80px rgba(0,0,0,0.6)",
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
    // The menu this opens from is right-aligned; the sheet is not.
    textAlign: "left",
    cursor: "default",
  },
  setHead: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    padding: "13px 16px",
    borderBottom: "1px solid #1e293b",
    background: "var(--tr-panel)",
    color: "var(--tr-text)",
  },
  setTitle: { flex: 1, fontSize: 14.5, fontWeight: 800, letterSpacing: "-0.01em" },
  setClose: {
    background: "transparent",
    border: "1px solid var(--tr-border-strong)",
    color: "var(--tr-soft)",
    borderRadius: 8,
    width: 26,
    height: 26,
    padding: 0,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    cursor: "pointer",
    flexShrink: 0,
  },
  setBody: {
    padding: 16,
    display: "flex",
    flexDirection: "column",
    gap: 20,
    overflowY: "auto",
    minHeight: 0,
  },
  setSection: { display: "flex", flexDirection: "column", gap: 11 },
  setSectionLabel: {
    fontSize: 10,
    fontWeight: 800,
    letterSpacing: "0.12em",
    textTransform: "uppercase",
    color: "var(--tr-muted)",
  },
  setIdentity: {
    display: "flex",
    alignItems: "flex-start",
    gap: 12,
    padding: 12,
    background: "var(--tr-panel)",
    border: "1px solid #1e293b",
    borderRadius: 12,
  },
  setRow: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 14,
    flexWrap: "wrap",
  },
  setRowText: { flex: "1 1 260px", minWidth: 0 },
  setRowName: { fontSize: 12.5, fontWeight: 700, color: "var(--tr-text-2)" },
  setRowHint: { fontSize: 11, lineHeight: 1.45, color: "var(--tr-dim)", marginTop: 3 },
  setValue: { fontFamily: mono, fontSize: 12, fontWeight: 700, color: "var(--tr-soft)", flexShrink: 0 },
  // ---- the settings dialog -------------------------------------------
  // Fixed height, so switching tabs does not make the dialog jump.
  setCardWide: {
    width: 960,
    maxWidth: "96vw",
    height: "min(720px, 88vh)",
    background: "var(--tr-bg)",
    border: "1px solid var(--tr-border-strong)",
    borderRadius: 14,
    boxShadow: "0 30px 80px rgba(0,0,0,0.45)",
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
    textAlign: "left",
    cursor: "default",
  },
  setTabs: {
    width: 200,
    flexShrink: 0,
    padding: 12,
    borderRight: "1px solid var(--tr-border)",
    background: "var(--tr-panel)",
    display: "flex",
    flexDirection: "column",
    gap: 2,
    overflowY: "auto",
  },
  setTab: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    padding: "8px 10px",
    borderRadius: 7,
    border: "none",
    background: "transparent",
    color: "var(--tr-soft)",
    font: "inherit",
    fontSize: 13,
    fontWeight: 500,
    textAlign: "left",
    cursor: "pointer",
    whiteSpace: "nowrap",
  },
  setTabActive: { background: "var(--tr-hover-2)", color: "var(--tr-text)", fontWeight: 650 },
  setPane: { flex: 1, minWidth: 0, overflowY: "auto", padding: "22px 28px 28px" },
  setPaneTitle: { margin: 0, fontSize: 17, fontWeight: 750, color: "var(--tr-text)", letterSpacing: "-0.01em" },
  setPaneDesc: { margin: "4px 0 18px", fontSize: 12.5, lineHeight: 1.5, color: "var(--tr-dim)", maxWidth: 600 },
  setGroup: {
    background: "var(--tr-panel)",
    border: "1px solid var(--tr-border)",
    borderRadius: 10,
    overflow: "hidden",
  },
  setGroupPad: { padding: 16, display: "flex", flexDirection: "column", gap: 12 },
  setGroupTitle: { fontSize: 13, fontWeight: 700, color: "var(--tr-text)" },
  setFormGrid: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 14 },
  setField: { display: "flex", flexDirection: "column", gap: 5, minWidth: 0 },
  setLabel: { fontSize: 12, fontWeight: 600, color: "var(--tr-text-2)" },
  setInput: {
    background: "var(--tr-bg)",
    border: "1px solid var(--tr-border-strong)",
    borderRadius: 8,
    padding: "8px 11px",
    color: "var(--tr-text)",
    fontSize: 13,
    fontFamily: "inherit",
    outline: "none",
    minWidth: 0,
  },
  setInputLocked: { color: "var(--tr-dim)", background: "var(--tr-panel-2)", cursor: "default" },
  // The read-only notice on admin-managed Settings tabs. Tinted from the theme
  // colour so it follows the app's chosen theme and dark mode.
  viewOnly: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    padding: "10px 14px",
    borderRadius: 10,
    fontSize: 12.5,
    lineHeight: 1.45,
    color: "color-mix(in srgb, var(--theme-500) 75%, var(--tr-text))",
    background: "color-mix(in srgb, var(--theme-500) 8%, transparent)",
    border: "1px solid color-mix(in srgb, var(--theme-500) 30%, transparent)",
  },
  // The amber variant of roleChip, for "not configured" and "coming soon".
  pillWarn: {
    color: "var(--tr-warn)",
    background: "color-mix(in srgb, var(--tr-warn) 10%, transparent)",
    border: "1px solid color-mix(in srgb, var(--tr-warn) 35%, transparent)",
  },
  setGroupRow: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 24,
    flexWrap: "wrap",
    padding: "14px 16px",
  },

  // ---- test data -------------------------------------------------------
  // The strip under a step's value box.
  dataTools: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    flexWrap: "wrap",
    marginTop: 5,
  },
  dataToolBtn: {
    display: "inline-flex",
    alignItems: "center",
    gap: 4,
    background: "transparent",
    border: "1px dashed var(--tr-border-strong)",
    borderRadius: 999,
    padding: "2px 9px",
    color: "var(--tr-muted)",
    fontFamily: "inherit",
    fontSize: 10,
    fontWeight: 700,
    cursor: "pointer",
  },
  dataPreview: {
    fontSize: 10.5,
    color: "var(--tr-accent)",
    minWidth: 0,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  dataTokenSelect: {
    background: "var(--tr-bg)",
    border: "1px solid #334155",
    borderRadius: 999,
    padding: "2px 6px",
    color: "var(--tr-muted)",
    fontFamily: "inherit",
    fontSize: 10,
    fontWeight: 700,
    outline: "none",
    cursor: "pointer",
  },
  // A reference nothing provides. Deliberately loud: the step will type the
  // braces into the field and fail on whatever the app makes of them.
  dataMissing: {
    fontSize: 10.5,
    fontWeight: 700,
    color: "var(--tr-rec)",
  },
  // The banner above the steps list when a run would hit a missing reference.
  // Work in progress, not a fault: the same box as dataWarn in the neutral
  // info colour. Red here would say the start had already gone wrong, which is
  // the exact misreading this state exists to prevent.
  // Tinted from --tr-info itself, so the wash follows the theme with it.
  setupStarting: {
    background: "color-mix(in srgb, var(--tr-info) 10%, transparent)",
    border: "1px solid color-mix(in srgb, var(--tr-info) 35%, transparent)",
    color: "var(--tr-info)",
    whiteSpace: "normal",
  },
  dataWarn: {
    display: "flex",
    alignItems: "center",
    gap: 7,
    margin: "0 10px 8px",
    padding: "7px 10px",
    borderRadius: 8,
    background: "rgba(248,113,113,0.1)",
    border: "1px solid rgba(248,113,113,0.35)",
    color: "var(--tr-rec)",
    fontSize: 11,
    fontWeight: 600,
    lineHeight: 1.5,
  },
  // Which data set a test runs against, in its details panel.
  dataSetPill: {
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    background: "var(--tr-bg)",
    border: "1px solid var(--tr-border-strong)",
    borderRadius: 999,
    padding: "2px 4px 2px 10px",
    fontSize: 11,
    color: "var(--tr-muted)",
    fontWeight: 700,
  },
  dataSetSelect: {
    background: "transparent",
    border: "none",
    color: "var(--tr-soft)",
    fontFamily: "inherit",
    fontSize: 11,
    fontWeight: 700,
    outline: "none",
    cursor: "pointer",
    maxWidth: 160,
  },
  // ---- the test data editor -------------------------------------------
  dataLayout: { display: "flex", gap: 14, alignItems: "flex-start" },
  dataSetList: {
    width: 190,
    flexShrink: 0,
    display: "flex",
    flexDirection: "column",
    gap: 4,
  },
  dataSetRow: {
    display: "flex",
    alignItems: "center",
    gap: 6,
    width: "100%",
    padding: "7px 9px",
    borderRadius: 8,
    border: "1px solid transparent",
    background: "transparent",
    color: "var(--tr-text-2)",
    fontFamily: "inherit",
    fontSize: 12,
    fontWeight: 700,
    cursor: "pointer",
    textAlign: "left",
  },
  dataSetRowOn: {
    background: "var(--tr-panel-2)",
    border: "1px solid var(--tr-accent-line)",
    color: "var(--tr-text)",
  },
  dataSetCount: { marginLeft: "auto", fontSize: 10, color: "var(--tr-muted)", fontWeight: 700 },
  // The ×N / "row 2/5" markers. Deliberately the same shape wherever an
  // iteration count is shown — the recorder header, the report bar and the set
  // list — so the number reads as one fact appearing in three places.
  iterPill: {
    display: "inline-flex",
    alignItems: "center",
    gap: 4,
    padding: "1px 6px",
    borderRadius: 6,
    border: "1px solid var(--tr-border-strong)",
    fontSize: 10,
    fontWeight: 700,
    color: "var(--tr-soft)",
    whiteSpace: "nowrap",
  },
  // One row of the report's iteration strip. A button rather than a tab strip:
  // twelve rows do not fit as tabs, and the label is the useful part.
  // ---- reports ------------------------------------------------------------
  // A headline number and its caption. Wide enough for "100%" without the row
  // reflowing as the figures change.
  reportTile: {
    flex: "1 1 96px",
    minWidth: 96,
    padding: "9px 11px",
    borderRadius: 9,
    background: "var(--tr-sunken)",
    border: "1px solid var(--tr-border)",
  },
  reportTileValue: { fontSize: 19, fontWeight: 800, lineHeight: 1.1, fontVariantNumeric: "tabular-nums" },
  reportTileLabel: { fontSize: 9.5, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: "var(--tr-muted)", marginTop: 3 },
  reportTable: { display: "flex", flexDirection: "column", gap: 2, minWidth: 0 },
  reportHeadRow: {
    display: "grid",
    gridTemplateColumns: "minmax(0,2fr) 44px 92px 52px 62px 78px 88px",
    gap: 8,
    padding: "0 8px 4px",
    fontSize: 9.5,
    fontWeight: 800,
    letterSpacing: "0.06em",
    textTransform: "uppercase",
    color: "var(--tr-muted)",
  },
  reportRow: {
    display: "grid",
    gridTemplateColumns: "minmax(0,2fr) 44px 92px 52px 62px 78px 88px",
    gap: 8,
    alignItems: "center",
    width: "100%",
    textAlign: "left",
    padding: "7px 8px",
    borderRadius: 8,
    border: "1px solid transparent",
    background: "var(--tr-sunken)",
    color: "var(--tr-text)",
    font: "inherit",
    cursor: "pointer",
  },
  // A column heading that sorts. Styled as text, not a button: it has to read
  // as a heading first, or the row stops looking like a table header.
  reportSortBtn: {
    display: "inline-flex",
    alignItems: "center",
    gap: 3,
    background: "transparent",
    border: "none",
    padding: 0,
    font: "inherit",
    fontSize: 9.5,
    fontWeight: 800,
    letterSpacing: "0.06em",
    textTransform: "uppercase",
    color: "var(--tr-muted)",
    cursor: "pointer",
    textAlign: "left",
  },
  // Pass/fail per run, oldest left. Colour is the only channel — at 3px a bar
  // height would encode nothing anyone could read.
  reportSparkRow: { display: "inline-flex", alignItems: "flex-end", gap: 2, height: 12 },
  reportSparkBar: { width: 3, height: 11, borderRadius: 1, display: "inline-block" },
  // ---- the failure roll-up ------------------------------------------------
  failRow: {
    display: "grid",
    gridTemplateColumns: "34px minmax(0,1fr) auto",
    gap: 9,
    alignItems: "center",
    padding: "7px 9px",
    borderRadius: 8,
    background: "var(--tr-sunken)",
    border: "1px solid rgba(248,113,113,0.25)",
  },
  failCount: {
    fontFamily: mono,
    fontSize: 12,
    fontWeight: 800,
    color: "var(--tr-rec)",
    textAlign: "center",
  },
  failStep: { display: "block", fontSize: 11.5, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
  failVerb: { fontFamily: mono, fontSize: 10, color: "var(--tr-rec)", marginRight: 6, fontWeight: 700 },
  failTests: { display: "block", fontSize: 10, color: "var(--tr-dim)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
  reportName: { display: "block", fontWeight: 700, fontSize: 12, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
  reportSuite: { display: "block", fontSize: 10, color: "var(--tr-dim)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
  // A selected engine in the CI/CD modal. Same accent the live data set wears,
  // so "this one is on" reads the same wherever it appears.
  cicdChipOn: {
    color: "var(--tr-accent)",
    borderColor: "rgba(10,200,242,0.45)",
    background: "rgba(10,200,242,0.1)",
  },
  cicdCodeWrap: {
    border: "1px solid var(--tr-border)",
    borderRadius: 9,
    overflow: "hidden",
    background: "var(--tr-bg)",
    display: "flex",
    flexDirection: "column",
    minHeight: 0,
  },
  iterChip: {
    display: "inline-flex",
    alignItems: "center",
    gap: 5,
    maxWidth: 220,
    padding: "3px 8px",
    borderRadius: 7,
    border: "1px solid var(--tr-border)",
    background: "transparent",
    color: "var(--tr-soft)",
    fontSize: 11,
    fontWeight: 600,
    fontFamily: "inherit",
    cursor: "pointer",
    flexShrink: 0,
  },
  iterChipOn: {
    borderColor: "var(--tr-accent)",
    color: "var(--tr-text)",
    background: "rgba(10,200,242,0.10)",
  },
  iterStrip: {
    display: "flex",
    alignItems: "center",
    gap: 6,
    padding: "7px 12px",
    borderBottom: "1px solid var(--tr-border)",
    overflowX: "auto",
  },
  // The rows table in the Test Data editor.
  dataRowGrid: {
    display: "grid",
    gap: 6,
    alignItems: "center",
    marginBottom: 6,
  },
  dataRowHead: {
    fontSize: 10,
    fontWeight: 700,
    letterSpacing: 0.4,
    textTransform: "uppercase",
    color: "var(--tr-muted)",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  dataRowNum: {
    fontSize: 10.5,
    fontWeight: 700,
    color: "var(--tr-muted)",
    fontVariantNumeric: "tabular-nums",
    textAlign: "right",
  },
  dataGrid: { flex: 1, minWidth: 0 },
  dataVarRow: {
    display: "grid",
    // key · value · varies · secret · delete — the value gets the room because
    // it is the part that is read and edited most.
    gridTemplateColumns: "minmax(96px, 1fr) minmax(0, 2fr) auto auto auto",
    gap: 6,
    alignItems: "center",
    marginBottom: 5,
  },
  dataInput: {
    width: "100%",
    minWidth: 0,
    background: "var(--tr-bg)",
    border: "1px solid #334155",
    borderRadius: 7,
    padding: "5px 8px",
    color: "var(--tr-text)",
    fontFamily: mono,
    fontSize: 11.5,
    outline: "none",
  },
  dataHeadRow: {
    display: "grid",
    gridTemplateColumns: "minmax(96px, 1fr) minmax(0, 2fr) auto auto auto",
    gap: 6,
    fontSize: 9.5,
    fontWeight: 800,
    letterSpacing: "0.1em",
    textTransform: "uppercase",
    color: "var(--tr-muted)",
    marginBottom: 5,
  },
  dataSecretBtn: {
    background: "transparent",
    border: "1px solid #334155",
    borderRadius: 7,
    padding: "4px 7px",
    color: "var(--tr-muted)",
    fontFamily: "inherit",
    fontSize: 10,
    fontWeight: 700,
    cursor: "pointer",
  },
  dataVariesOn: {
    color: "var(--tr-accent)",
    borderColor: "rgba(10,200,242,0.45)",
    background: "rgba(10,200,242,0.1)",
  },
  dataSecretOn: {
    color: "var(--tr-warn)",
    borderColor: "rgba(251,191,36,0.45)",
    background: "rgba(251,191,36,0.1)",
  },
  dataTokenRow: {
    display: "flex",
    justifyContent: "space-between",
    gap: 10,
    padding: "5px 0",
    fontSize: 11,
    borderTop: "1px solid #1e293b",
  },
  setFoot: {
    display: "flex",
    justifyContent: "flex-end",
    padding: "12px 16px",
    borderTop: "1px solid #1e293b",
    background: "var(--tr-panel)",
  },
  btn: {
    border: "none",
    borderRadius: 9,
    padding: "9px 14px",
    fontSize: 13,
    fontWeight: 700,
    cursor: "pointer",
    fontFamily: "inherit",
  },
  // Any button whose label is an icon followed by a word.
  // nowrap: a two-word label ("Download Spec") otherwise breaks onto two lines
  // as soon as the top bar runs short of room, doubling the button's height.
  btnIcon: { display: "inline-flex", alignItems: "center", gap: 7, lineHeight: 1, whiteSpace: "nowrap" },
  btnRun: { background: "var(--theme-500)", color: "#fff" },
  // The corporate indigo, the same hue the plan badges use in Super Admin and
  // on the landing page — so "this is the organisation's" reads as one colour
  // across the app rather than three unrelated accents.
  btnCorporate: {
    color: "#a5b4fc",
    borderColor: "rgba(129,140,248,0.45)",
    background: "rgba(129,140,248,0.12)",
  },
  btnStop: { background: "#ef4444", color: "#fff" },
  btnRec: {
    background: "var(--tr-rec-bg)",
    color: "var(--tr-rec)",
    border: "1px solid var(--tr-rec-line)",
    display: "inline-flex",
    alignItems: "center",
    gap: 7,
  },
  recDotSm: {
    width: 9,
    height: 9,
    borderRadius: 999,
    background: "#ef4444",
    display: "inline-block",
    animation: "recpulse 1.4s ease-in-out infinite",
  },
  suiteEdit: {
    background: "transparent",
    border: "1px solid var(--tr-border-strong)",
    color: "var(--tr-soft)",
    borderRadius: 7,
    width: 24,
    height: 24,
    padding: 0,
    cursor: "pointer",
    fontSize: 12,
    flexShrink: 0,
    marginRight: 4,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    lineHeight: 1,
  },
  suiteDelete: {
    background: "transparent",
    border: "1px solid #7f1d1d",
    color: "var(--tr-rec)",
    borderRadius: 7,
    width: 24,
    height: 24,
    padding: 0,
    cursor: "pointer",
    flexShrink: 0,
    marginRight: 4,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    lineHeight: 1,
  },
  btnGhost: {
    background: "var(--tr-border)",
    color: "var(--tr-text-2)",
    border: "1px solid #334155",
  },
  body: { display: "flex", flex: 1, minHeight: 0, alignItems: "stretch" },
  sidebar: {
    // Three levels of tree plus a row of actions does not fit in 300.
    width: 340,
    flexShrink: 0,
    borderRight: "1px solid var(--tr-border)",
    background: "var(--tr-panel)",
    padding: "0 8px 20px",
    overflowY: "auto",
  },
  // Same border and background as the open rail, so collapsing reads as that
  // edge narrowing rather than as a different panel taking its place.
  railStub: {
    width: 34,
    flexShrink: 0,
    borderRight: "1px solid var(--tr-border)",
    background: "var(--tr-panel)",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: 12,
    padding: "12px 0",
  },
  railStubLabel: {
    writingMode: "vertical-rl",
    fontFamily: mono,
    fontSize: 10,
    fontWeight: 700,
    letterSpacing: "0.14em",
    color: "var(--tr-dim)",
    userSelect: "none",
    whiteSpace: "nowrap",
  },
  // Sticky so the tree scrolls under its own heading and "+ Project" stays
  // reachable from the bottom of a long list.
  sidebarHead: {
    position: "sticky",
    top: 0,
    zIndex: 2,
    display: "flex",
    alignItems: "center",
    gap: 8,
    fontSize: 11,
    fontWeight: 700,
    letterSpacing: "0.12em",
    color: "var(--tr-muted)",
    padding: "12px 4px 10px",
    marginBottom: 4,
    background: "var(--tr-panel)",
    borderBottom: "1px solid var(--tr-border)",
  },
  sidebarCount: {
    fontFamily: mono,
    fontSize: 10,
    fontWeight: 700,
    letterSpacing: 0,
    color: "var(--tr-dim)",
    background: "var(--tr-panel-2)",
    border: "1px solid var(--tr-border)",
    borderRadius: 999,
    padding: "1px 7px",
  },
  suiteRow: {
    display: "flex",
    alignItems: "center",
    gap: 9,
    padding: "8px 8px",
    borderRadius: 9,
    cursor: "pointer",
    marginBottom: 2,
  },
  // ---- Project › Suite › Test case tree ----------------------------------
  // Depth is carried by indentation, weight and one guide line rather than by
  // boxes: three nested cards in a 340px rail leaves no room for the names.
  treeGroup: { marginBottom: 12 },
  // Everything nested under a project or a suite. The border is the guide
  // line; because consecutive rows inside share it, it reads as one unbroken
  // stroke from the parent down past its last child.
  treeChildren: {
    marginLeft: 15,
    paddingLeft: 8,
    borderLeft: "1px solid var(--tr-border)",
  },
  projectRow: {
    display: "flex",
    alignItems: "center",
    gap: 7,
    padding: "9px 8px",
    borderRadius: 10,
    cursor: "pointer",
    border: "1px solid var(--tr-border)",
  },
  projectName: {
    fontSize: 13,
    fontWeight: 800,
    letterSpacing: "0.02em",
    color: "var(--tr-accent)",
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
  },
  suiteHeadRow: {
    display: "flex",
    alignItems: "center",
    gap: 7,
    padding: "7px 8px 7px 6px",
    marginTop: 4,
    borderRadius: 8,
    cursor: "pointer",
  },
  suiteHeadName: {
    fontSize: 12.5,
    fontWeight: 700,
    color: "var(--tr-text-2)",
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
  },
  testRow: { padding: "7px 8px 7px 6px", marginBottom: 0 },
  // The case number. Right-aligned in a fixed box so the numbers form a column
  // and every name below starts at the same x — the same treatment the step
  // numbers get in the recorder's list (REC.recNum).
  testNum: {
    fontFamily: mono,
    fontVariantNumeric: "tabular-nums",
    fontSize: 10.5,
    fontWeight: 700,
    color: "var(--tr-muted)",
    width: 18,
    flexShrink: 0,
    textAlign: "right",
    userSelect: "none",
  },
  // ---- ownership ---------------------------------------------------------
  // Two letters, and the colour carries the rest: your own tests are teal — the
  // same teal as your avatar in the top bar — and everyone else's are grey. That
  // is what makes a rail of thirty recordings answer "which of these are mine"
  // without being read.
  ownerDot: {
    width: 19,
    height: 19,
    borderRadius: 999,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: 8.5,
    fontWeight: 900,
    letterSpacing: "0.02em",
    flexShrink: 0,
    background: "var(--tr-panel-2)",
    color: "var(--tr-soft)",
    border: "1px solid var(--tr-border-strong)",
    cursor: "default",
    // Clips the owner photograph to the circle.
    overflow: "hidden",
  },
  ownerDotMine: {
    background: "color-mix(in srgb, var(--tr-accent) 16%, transparent)",
    color: "var(--tr-accent)",
    borderColor: "color-mix(in srgb, var(--tr-accent) 45%, transparent)",
  },
  ownerChip: {
    display: "inline-flex",
    alignItems: "center",
    gap: 5,
    fontWeight: 700,
    color: "var(--tr-soft)",
    letterSpacing: 0,
  },
  ownerDotSm: {
    width: 16,
    height: 16,
    borderRadius: 999,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: 7.5,
    fontWeight: 900,
    flexShrink: 0,
    background: "var(--tr-panel-2)",
    color: "var(--tr-soft)",
    border: "1px solid var(--tr-border-strong)",
    overflow: "hidden",
  },
  crumbSep: { color: "var(--tr-border-strong)" },
  // The row left behind while its copy is under the pointer.
  dragging: { opacity: 0.35 },
  caret: {
    color: "var(--tr-muted)",
    width: 11,
    flexShrink: 0,
    display: "inline-flex",
    alignItems: "center",
  },
  // The three tier icons. Shape carries the depth — folder, layers, beaker — so
  // a glance down the rail reads as a hierarchy even where the indentation is
  // clipped by a long name.
  //
  // The project and suite colours are fixed. A test case's is not: the row
  // overrides it with its last run's verdict (see verdictColor), so the colour
  // at the leaf level answers "did this pass?" rather than repeating "this is a
  // test", which its shape and its position already say. The value here is only
  // the fallback for a test that has never run.
  projectIcon: { color: "var(--tr-accent)", display: "inline-flex", alignItems: "center", flexShrink: 0 },
  suiteIcon: { color: "var(--tr-dim)", display: "inline-flex", alignItems: "center", flexShrink: 0 },
  testIcon: { color: "var(--tr-muted)", display: "inline-flex", alignItems: "center", flexShrink: 0 },
  addBtn: {
    background: "transparent",
    border: "1px solid var(--tr-border-strong)",
    color: "var(--tr-soft)",
    borderRadius: 7,
    padding: "3px 7px",
    fontSize: 10.5,
    fontWeight: 700,
    letterSpacing: 0,
    cursor: "pointer",
    fontFamily: "inherit",
    whiteSpace: "nowrap",
    flexShrink: 0,
    marginRight: 4,
    display: "inline-flex",
    alignItems: "center",
    gap: 4,
    lineHeight: 1,
  },
  pager: {
    display: "flex",
    alignItems: "center",
    gap: 4,
    padding: "5px 4px 2px 6px",
  },
  pagerLabel: {
    fontFamily: mono,
    fontSize: 10,
    color: "var(--tr-muted)",
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
  },
  pagerBtn: {
    background: "transparent",
    border: "1px solid var(--tr-border)",
    color: "var(--tr-soft)",
    borderRadius: 6,
    width: 21,
    height: 21,
    padding: 0,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    fontFamily: "inherit",
    flexShrink: 0,
  },
  treeHint: { padding: "8px 6px 10px", fontSize: 12, color: "var(--tr-muted)", lineHeight: 1.6 },
  treeEmpty: {
    padding: "6px 8px",
    fontSize: 11.5,
    fontStyle: "italic",
    color: "var(--tr-muted)",
  },
  assignSelect: {
    marginTop: 5,
    maxWidth: "100%",
    background: "var(--tr-bg)",
    border: "1px solid var(--tr-border-strong)",
    borderRadius: 6,
    color: "var(--tr-soft)",
    fontFamily: "inherit",
    fontSize: 11,
    padding: "2px 4px",
    cursor: "pointer",
  },
  crumbChip: {
    fontSize: 11,
    fontWeight: 700,
    color: "var(--tr-accent)",
    background: "color-mix(in srgb, var(--tr-accent) 10%, transparent)",
    border: "1px solid color-mix(in srgb, var(--tr-accent) 30%, transparent)",
    borderRadius: 999,
    padding: "3px 9px",
    whiteSpace: "nowrap",
    maxWidth: 240,
    overflow: "hidden",
    textOverflow: "ellipsis",
    flexShrink: 0,
    display: "inline-flex",
    alignItems: "center",
    gap: 5,
  },
  mainCrumb: {
    fontSize: 11.5,
    fontWeight: 700,
    letterSpacing: "0.04em",
    color: "var(--tr-dim)",
    marginBottom: 3,
    display: "flex",
    alignItems: "center",
    gap: 6,
  },
  suiteName: { fontSize: 13.5, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" },
  // Without nowrap this wrapped to three lines the moment the row got tight,
  // which is what made a squeezed row look broken rather than merely narrow.
  suiteDesc: {
    fontSize: 11,
    color: "var(--tr-dim)",
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
  },
  suiteRun: {
    background: "transparent",
    // --tr-info, the theme colour like every Run control. PlayIcon fills with
    // currentColor, so this one colour covers the label and the glyph.
    border: "1px solid color-mix(in srgb, var(--tr-info) 38%, transparent)",
    color: "var(--tr-info)",
    borderRadius: 7,
    height: 24,
    // Was a 24px square holding only the glyph. The "Run" label now sets the
    // width, so the box grows with the text instead of clipping it.
    padding: "0 7px",
    gap: 4,
    cursor: "pointer",
    fontSize: 10,
    fontWeight: 600,
    flexShrink: 0,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    lineHeight: 1,
    whiteSpace: "nowrap",
  },
  main: {
    flex: 1,
    minWidth: 0,
    padding: "18px 24px",
    overflowY: "auto",
  },
  emptyState: {
    // Less the page-tools row above it, so centring it does not scroll the page.
    height: "calc(100% - 44px)",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    textAlign: "center",
    padding: 24,
  },
  pageTools: { display: "flex", justifyContent: "flex-end", gap: 8, marginBottom: 10 },
  mainHead: { marginBottom: 18 },
  mainTitle: { fontSize: 18, fontWeight: 800 },
  mainDesc: { fontSize: 13, color: "var(--tr-dim)", marginTop: 3 },
  steps: { display: "flex", flexDirection: "column" },
  stepRow: { display: "flex", gap: 14 },
  stepGutter: { display: "flex", flexDirection: "column", alignItems: "center", width: 22 },
  stepNum: { fontFamily: mono, fontSize: 11, color: "var(--tr-border-strong)", lineHeight: "18px" },
  stepLine: { width: 2, flex: 1, background: "var(--tr-border)", minHeight: 14, marginTop: 2 },
  stepTop: { display: "flex", alignItems: "center", gap: 10, padding: "1px 0 4px" },
  actionTag: {
    fontFamily: mono,
    fontSize: 11,
    fontWeight: 700,
    border: "1px solid",
    borderRadius: 6,
    padding: "1px 7px",
    textTransform: "lowercase",
    flexShrink: 0,
  },
  // minWidth 0 + anywhere: a typed value is often one unbroken token (an email,
  // a URL), and without both it refuses to shrink and shoves the timing column
  // off the right edge instead of wrapping.
  stepName: { fontSize: 13.5, fontFamily: mono, minWidth: 0, overflowWrap: "anywhere" },
  reportBar: {
    display: "flex",
    alignItems: "center",
    gap: 12,
    padding: "10px 14px",
    marginBottom: 18,
    background: "var(--tr-panel)",
    border: "1px solid #1e293b",
    borderRadius: 10,
    flexWrap: "wrap",
  },
  verdict: {
    fontSize: 12,
    fontWeight: 800,
    borderRadius: 7,
    padding: "4px 10px",
    letterSpacing: "0.02em",
    flexShrink: 0,
  },
  reportStat: { fontSize: 12.5, color: "var(--tr-soft)" },
  // The suite-wide runner's label, in the brand green. It names the one control
  // that acts on *everything*, so it is the one worth colouring — the per-test
  // schedule bar stays neutral, and the difference is then visible rather than
  // something you read the label to find out.
  //
  // The strip this used to sit in is gone: the scheduler moved into the CI/CD
  // modal, beside the pipeline that answers the same question for CI.
  suiteScheduleLabel: {
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    fontSize: 12.5,
    fontWeight: 800,
    letterSpacing: "0.01em",
    color: "var(--tr-accent)",
    flexShrink: 0,
  },
  // Green-trimmed variants of the shared toggle group and button, applied only
  // inside this bar so the same components stay neutral everywhere else.
  paceAccent: { borderColor: "var(--tr-accent-line)" },
  paceBtnAccent: { background: "var(--tr-accent-bg-2)", color: "var(--tr-accent)" },
  btnAccent: {
    background: "var(--tr-accent-solid)",
    color: "var(--tr-accent-ink)",
    border: "1px solid var(--tr-accent-solid)",
  },
  // ---- tags ---------------------------------------------------------------
  // Wraps rather than scrolls: a test with six tags should show six tags, and
  // the rail has vertical room where it has none horizontally.
  tagRow: { display: "flex", flexWrap: "wrap", gap: 4, marginTop: 4 },
  // Web or Mobile, beside the tags but deliberately not one of them: the same
  // neutral treatment browserChip gets in the report bar, because both answer
  // "what was this run against" rather than "what did somebody call it".
  typeChip: {
    display: "inline-flex",
    alignItems: "center",
    gap: 3,
    fontSize: 9.5,
    fontWeight: 800,
    letterSpacing: "0.05em",
    textTransform: "uppercase",
    color: "var(--tr-soft)",
    background: "var(--tr-track)",
    border: "1px solid var(--tr-border-strong)",
    borderRadius: 999,
    padding: "0 6px",
    lineHeight: "15px",
    whiteSpace: "nowrap",
    cursor: "help",
  },
  tagChipSm: {
    fontFamily: mono,
    fontSize: 9.5,
    fontWeight: 700,
    color: "var(--tr-accent)",
    background: "var(--tr-accent-bg-2)",
    border: "1px solid var(--tr-accent-line)",
    borderRadius: 999,
    padding: "0 6px",
    lineHeight: "15px",
    whiteSpace: "nowrap",
  },
  tagChipMd: {
    fontFamily: mono,
    fontSize: 11,
    fontWeight: 700,
    color: "var(--tr-accent)",
    background: "var(--tr-accent-bg-2)",
    border: "1px solid var(--tr-accent-line)",
    borderRadius: 999,
    padding: "2px 10px",
    whiteSpace: "nowrap",
  },
  // The same chip with room for its remove button.
  tagChipEditable: {
    display: "inline-flex",
    alignItems: "center",
    gap: 3,
    padding: "2px 4px 2px 10px",
  },
  tagChipX: {
    background: "transparent",
    border: "none",
    color: "inherit",
    opacity: 0.65,
    cursor: "pointer",
    fontSize: 9,
    lineHeight: 1,
    padding: "3px 5px",
    borderRadius: 999,
    fontFamily: "inherit",
  },
  tagAddInput: {
    // Wide enough for "@regression" plus a little, and it does not grow: this
    // sits under the test's title, where a full-width input would read as the
    // page's main field rather than a small label control.
    width: 168,
    background: "var(--tr-bg)",
    border: "1px dashed var(--tr-border-strong)",
    borderRadius: 999,
    padding: "3px 11px",
    color: "var(--tr-text)",
    fontFamily: mono,
    fontSize: 11,
    outline: "none",
  },
  // Which browser a run used, in its report bar.
  browserChip: {
    display: "inline-flex",
    alignItems: "center",
    gap: 5,
    fontSize: 10,
    fontWeight: 800,
    letterSpacing: "0.04em",
    textTransform: "uppercase",
    color: "var(--tr-soft)",
    background: "var(--tr-track)",
    border: "1px solid var(--tr-border-strong)",
    borderRadius: 999,
    padding: "2px 9px",
    whiteSpace: "nowrap",
  },
  // ---- run history --------------------------------------------------------
  flakyChip: {
    marginLeft: 5,
    fontSize: 9.5,
    fontWeight: 800,
    letterSpacing: "0.05em",
    textTransform: "uppercase",
    color: "var(--tr-warn)",
    background: "rgba(251,191,36,0.12)",
    border: "1px solid rgba(251,191,36,0.35)",
    borderRadius: 999,
    padding: "0 6px",
    flexShrink: 0,
  },
  spark: {
    display: "inline-flex",
    alignItems: "flex-end",
    gap: 2,
    flexShrink: 0,
    marginRight: 6,
  },
  sparkBar: { width: 3, borderRadius: 1, display: "block", opacity: 0.75 },
  histBar: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    padding: "8px 12px",
    marginBottom: 12,
    background: "var(--tr-panel)",
    border: "1px solid var(--tr-border)",
    borderRadius: 10,
    flexWrap: "wrap",
  },
  histLabel: {
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    fontSize: 12.5,
    color: "var(--tr-soft)",
    flexShrink: 0,
  },
  histTrack: { display: "flex", alignItems: "flex-end", gap: 3, height: 30 },
  histBtn: {
    width: 14,
    height: "100%",
    padding: 0,
    display: "flex",
    alignItems: "flex-end",
    justifyContent: "center",
    background: "var(--tr-track)",
    border: "1px solid transparent",
    borderRadius: 4,
    cursor: "pointer",
    overflow: "hidden",
  },
  // The run on show. An outline rather than a fill — the fill is the bar, and
  // it already means something.
  histBtnActive: { borderColor: "var(--tr-accent)", background: "var(--tr-accent-bg-2)" },
  histBarInner: { width: 6, borderRadius: 2, display: "block" },
  histStat: { fontSize: 12, color: "var(--tr-soft)", fontFamily: mono, flexShrink: 0 },
  timeInput: {
    background: "var(--tr-bg)",
    border: "1px solid #334155",
    borderRadius: 7,
    padding: "4px 8px",
    color: "var(--tr-text)",
    fontFamily: mono,
    fontSize: 12,
    outline: "none",
  },
  diagBox: {
    fontFamily: mono,
    fontSize: 11.5,
    color: "var(--tr-text-2)",
    background: "var(--tr-panel)",
    border: "1px solid #1e293b",
    borderRadius: 8,
    padding: "10px 12px",
    lineHeight: 1.9,
    textAlign: "left",
    maxWidth: 460,
    width: "100%",
    overflowWrap: "anywhere",
  },
  diagKey: { color: "var(--tr-muted)", whiteSpace: "pre" },
  diagCandidate: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    padding: "7px 10px",
    background: "var(--tr-panel)",
    border: "1px solid #1e293b",
    borderRadius: 8,
    marginBottom: 6,
  },
  notice: {
    display: "flex",
    alignItems: "center",
    gap: 12,
    padding: "9px 20px",
    fontSize: 13,
    borderBottom: "1px solid #1e293b",
  },
  noticeOk: { background: "color-mix(in srgb, var(--tr-pass) 10%, transparent)", color: "var(--tr-pass)" },
  noticeBad: { background: "rgba(239,68,68,0.12)", color: "var(--tr-rec)" },
  noticeClose: {
    background: "transparent",
    border: "none",
    color: "inherit",
    cursor: "pointer",
    fontSize: 13,
    fontFamily: "inherit",
    flexShrink: 0,
  },
  // A repaired locator. Its own colour rather than the pass green: the step
  // did run, but it ran on a locator nobody recorded, and that is worth a
  // second look even when the run is green.
  healChip: {
    fontSize: 10.5,
    fontFamily: mono,
    color: "var(--tr-pick)",
    background: "color-mix(in srgb, var(--tr-pick) 12%, transparent)",
    border: "1px solid color-mix(in srgb, var(--tr-pick) 34%, transparent)",
    borderRadius: 6,
    padding: "1px 6px",
    flexShrink: 0,
    cursor: "help",
  },
  holdChip: {
    fontSize: 10.5,
    fontFamily: mono,
    color: "var(--tr-warn)",
    background: "rgba(251,191,36,0.1)",
    border: "1px solid rgba(251,191,36,0.3)",
    borderRadius: 6,
    padding: "1px 6px",
    flexShrink: 0,
  },
  durTrack: {
    width: 70,
    height: 4,
    borderRadius: 999,
    background: "var(--tr-track)",
    overflow: "hidden",
    flexShrink: 0,
  },
  durBar: { display: "block", height: "100%", borderRadius: 999 },
  dur: { fontSize: 11, color: "var(--tr-muted)", fontFamily: mono, width: 54, textAlign: "right", flexShrink: 0 },
  errBox: {
    display: "flex",
    alignItems: "flex-start",
    gap: 10,
    fontFamily: mono,
    fontSize: 12,
    color: "var(--tr-rec)",
    background: "rgba(239,68,68,0.08)",
    border: "1px solid rgba(239,68,68,0.25)",
    borderRadius: 8,
    padding: "8px 10px",
    margin: "2px 0 12px",
  },
  // A selector or a stack frame has no spaces to break at, so it has to be
  // allowed to break mid-token or it pushes the copy button off the row.
  errText: { flex: 1, minWidth: 0, whiteSpace: "pre-wrap", overflowWrap: "anywhere" },
  // Sits inside the error box, so it borrows its red rather than introducing a
  // second colour to a block that is already saying one thing.
  copyBtn: {
    display: "inline-flex",
    alignItems: "center",
    gap: 5,
    flexShrink: 0,
    padding: "3px 7px",
    fontSize: 11,
    fontFamily: "inherit",
    lineHeight: 1.4,
    color: "inherit",
    background: "transparent",
    border: "1px solid rgba(239,68,68,0.3)",
    borderRadius: 6,
    cursor: "pointer",
    // The message can wrap to many lines; the button stays level with the first.
    alignSelf: "flex-start",
  },
  // ---- per-step evidence -------------------------------------------------
  // Clipped, non-interactive and the same width for every step, so a column of
  // them reads as a filmstrip of the run rather than as decoration.
  shotBox: {
    position: "relative",
    display: "block",
    overflow: "hidden",
    padding: 0,
    margin: "2px 0 12px",
    borderRadius: 8,
    border: "1px solid var(--tr-border)",
    background: "#fff",
    cursor: "zoom-in",
    flexShrink: 0,
  },
  shotImg: { display: "block", width: "100%" },
  // Which kind of evidence this is. It matters: a JPEG is what the page looked
  // like, a DOM snapshot is what the page *was* — and only one of them can be
  // trusted to show a canvas or a video frame.
  shotKind: {
    position: "absolute",
    bottom: 0,
    right: 0,
    fontFamily: mono,
    fontSize: 9,
    fontWeight: 700,
    letterSpacing: "0.04em",
    color: "var(--tr-text)",
    background: "rgba(2,6,23,0.72)",
    borderTopLeftRadius: 6,
    padding: "1px 5px",
    pointerEvents: "none",
  },
  shotNote: {
    fontSize: 11,
    fontStyle: "italic",
    color: "var(--tr-muted)",
    margin: "2px 0 12px",
  },
  lightbox: {
    position: "fixed",
    inset: 0,
    zIndex: 130, // above the recorder modal (100) and its palette (120)
    background: "rgba(2,6,23,0.82)",
    backdropFilter: "blur(3px)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  lightboxPanel: {
    maxWidth: "100%",
    maxHeight: "100%",
    display: "flex",
    flexDirection: "column",
    background: "var(--tr-bg)",
    border: "1px solid var(--tr-border-strong)",
    borderRadius: 12,
    boxShadow: "0 30px 80px rgba(0,0,0,0.6)",
    overflow: "hidden",
  },
  lightboxHead: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    padding: "9px 10px 9px 13px",
    borderBottom: "1px solid var(--tr-border)",
    background: "var(--tr-panel)",
  },
  lightboxTitle: {
    flex: 1,
    minWidth: 0,
    fontSize: 12.5,
    fontWeight: 700,
    color: "var(--tr-text)",
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
  },
  lightboxMeta: { fontFamily: mono, fontSize: 11, color: "var(--tr-muted)", flexShrink: 0 },
  lightboxBody: { overflow: "auto", background: "#fff", minHeight: 0 },
  icon: {
    width: 16,
    height: 16,
    borderRadius: 999,
    border: "2px solid var(--tr-border)",
    display: "inline-block",
    boxSizing: "border-box",
    flexShrink: 0,
  },
  spin: { animation: "trspin 0.7s linear infinite" },
  iconSolid: {
    width: 16,
    height: 16,
    borderRadius: 999,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: 10,
    fontWeight: 900,
    color: "#052e16",
    flexShrink: 0,
    boxSizing: "border-box",
  },
};

// keyframes for the running spinner and the record pulse
if (typeof document !== "undefined" && !document.getElementById("trspin-kf")) {
  const style = document.createElement("style");
  style.id = "trspin-kf";
  style.textContent =
    "@keyframes trspin{to{transform:rotate(360deg)}}" +
    "@keyframes recpulse{0%,100%{opacity:1}50%{opacity:0.35}}" +
    // Rename and delete are rare and destructive; they collapse to nothing
    // until the row is hovered, which is the width the name needs. Collapsed
    // with max-width rather than display:none on purpose — the buttons stay in
    // the accessibility tree and stay focusable, and focusing one trips
    // :focus-within, so a keyboard can still reach them. A device with no
    // hover never collapses them at all.
    ".tr-fade{display:inline-flex;align-items:center;max-width:0;opacity:0;overflow:hidden;" +
    "transition:max-width .16s ease,opacity .16s ease}" +
    ".tr-row:hover .tr-fade,.tr-row:focus-within .tr-fade{max-width:70px;opacity:1}" +
    "@media (hover:none){.tr-fade{max-width:70px;opacity:1}}" +
    // The "Choose file" half of the APK picker. A UA renders it as a light
    // grey chip with dark text, which is the one control in the recorder that
    // ignores the theme; it is only reachable from a stylesheet.
    ".tr-file::file-selector-button{font:inherit;font-size:12px;font-weight:700;" +
    "color:var(--tr-text);background:var(--tr-panel);border:1px solid var(--tr-border-strong);" +
    "border-radius:7px;padding:6px 10px;margin-right:10px;cursor:pointer}" +
    ".tr-file::file-selector-button:hover{background:var(--tr-hover-2)}" +
    ".tr-file:disabled{opacity:0.5}" +
    ".tr-file:disabled::file-selector-button{cursor:not-allowed}" +
    // Phone layout. Side by side, the 340px rail leaves the steps pane a sliver
    // on a phone, and the top bar's actions run off the screen. Below 760px
    // the two panes stack, rail capped in height so the steps stay reachable
    // below it, and the actions move into a drawer that slides in from the
    // left behind a menu button. The bar keeps the menu button, the brand and
    // the avatar on one row. !important because these properties are set
    // inline, which beats any selector in a stylesheet.
    // Phones and tablets. The left nav becomes a drawer behind a menu button:
    // at tablet width its 210px column left the pages a cramped strip, and on
    // a phone there is no room for it at all. Always full width in the drawer:
    // the desktop's icon-only collapse would leave icons and no words, so the
    // collapse control is hidden too.
    "@media (max-width:1023px){" +
    ".tr-navtoggle{display:inline-flex!important;padding:8px!important;flex-shrink:0}" +
    ".tr-sidenav{position:fixed;top:0;left:0;bottom:0;z-index:95;width:260px!important;max-width:82vw;" +
    "padding:16px 12px!important;box-shadow:0 18px 44px rgba(0,0,0,0.35);" +
    "transform:translateX(-100%);visibility:hidden;" +
    "transition:transform .2s ease,visibility 0s linear .2s}" +
    // visibility as well as the transform, so a closed drawer's links are
    // out of the tab order and the accessibility tree, not just offscreen.
    ".tr-sidenav.is-open{transform:none;visibility:visible;transition:transform .2s ease}" +
    ".tr-sidenav button{justify-content:flex-start!important;padding:11px 12px!important;font-size:13.5px!important}" +
    ".tr-sidenav-collapse{display:none!important}" +
    ".tr-navbackdrop{position:fixed;inset:0;z-index:94;background:rgba(2,6,23,0.45)}" +
    "}" +
    "@media (max-width:760px){" +
    ".tr-topbar{padding:10px 12px!important;gap:10px!important;flex-wrap:nowrap!important}" +
    // The tagline goes first, then (narrowest phones) the wordmark: the mark
    // still names the product, and the account and tools must stay on screen.
    ".tr-subtitle{display:none!important}" +
    // Explorer: the file tree stacks above the code instead of squeezing it.
    ".tr-files-split{grid-template-columns:1fr!important}" +
    ".tr-files-tree{max-height:40vh!important}" +
    // Settings: the section rail becomes a scrolling strip above the pane.
    ".tr-settings-body{flex-direction:column!important}" +
    ".tr-settings-tabs{width:auto!important;flex-direction:row!important;overflow-x:auto;" +
    "border-right:none!important;border-bottom:1px solid var(--tr-border)}" +
    ".tr-topbar-divider{display:none!important}" +
    // The account button shrinks to its avatar: name, address and badges are
    // still in its tooltip and menu, and spelled out they took a whole row.
    // Pushed to the row's end because its menu opens leftwards from its right
    // edge; anywhere else, the 244px menu would hang off the screen.
    ".tr-account{margin-left:auto!important}" +
    ".tr-avatarwho{display:none!important}" +
    ".tr-body{flex-direction:column!important}" +
    ".tr-sidebar{width:auto!important;max-height:45vh;border-right:none!important;" +
    "border-bottom:1px solid var(--tr-border)}" +
    ".tr-railstub{width:auto!important;flex-direction:row!important;" +
    "padding:8px 12px!important;border-right:none!important;" +
    "border-bottom:1px solid var(--tr-border)}" +
    ".tr-railstub-label{writing-mode:horizontal-tb!important}" +
    ".tr-main{padding:14px 14px!important;overflow-y:visible!important}" +
    ".tr-detailtoggle{display:inline-flex!important;flex-shrink:0}" +
    ".tr-main.is-collapsed .tr-collapsible{display:none!important}" +
    // The head's bottom margin is spacing for the content below it, which a
    // collapsed card no longer has.
    ".tr-main.is-collapsed .tr-mainhead{margin-bottom:0!important}" +
    // The step-time bar is a relative glance; the number beside it carries
    // the same information, and on a phone the label needs those 70px more.
    ".tr-durtrack{display:none!important}" +
    // The recorder / playback modal. Side by side, its 330px steps panel left
    // the page frame a sliver beside it, and the frame is where the run is
    // actually happening. On a phone the modal fills the screen, the header
    // wraps instead of running off it, and the frame sits on top with the
    // steps under it, capped so the frame keeps most of the height.
    ".tr-recbackdrop{padding:0!important}" +
    ".tr-recmodal{width:100vw!important;max-width:100vw!important;" +
    "height:100vh!important;height:100dvh!important;border-radius:0!important;border:none!important}" +
    ".tr-rechead{flex-wrap:wrap!important;gap:8px!important;padding:10px 12px!important}" +
    ".tr-rechead input{flex:1 1 100%!important;min-width:0!important}" +
    ".tr-recbody{flex-direction:column!important}" +
    ".tr-recframe{flex:1 1 auto!important;min-height:0!important}" +
    ".tr-recside{width:auto!important;max-height:30%;flex-shrink:0;" +
    "border-left:none!important;border-top:1px solid var(--tr-border)}" +
    "}" +
    "@media (max-width:519px){.tr-brandtext{display:none!important}}" +
    // The recorder's step palette folded to its title bar.
    ".tr-palette.is-folded>:not(:first-child){display:none!important}" +
    // On a phone the palette sits in the recorder header's empty top-right
    // corner, clear of the Save bar at the bottom; a dragged position is
    // overridden there, since a phone has nowhere else to put it.
    // The tag hint is a desktop nicety; on a phone its line is frame height.
    "@media (max-width:760px){.tr-rechead.has-palette{padding-top:50px!important}.tr-taghint{display:none!important}}" +
    "@media (max-width:760px){.tr-palette{left:auto!important;top:8px!important;right:8px!important;bottom:auto!important;max-width:calc(100vw - 16px)}}" +
    // A test case's steps: number and arrows on the left, the three fields
    // stacked full width, remove on the right. Rows are named explicitly so
    // each field lands on its own line whatever order the grid places them in.
    "@media (max-width:600px){" +
    ".tr-stephead{display:none!important}" +
    ".tr-steprow{grid-template-columns:28px minmax(0,1fr) auto!important}" +
    ".tr-stepnum{grid-column:1;grid-row:1/span 3}" +
    ".tr-stepfield{grid-column:2}" +
    ".tr-sf-action{grid-row:1}.tr-sf-expected{grid-row:2}.tr-sf-data{grid-row:3}" +
    ".tr-stepdel{grid-column:3;grid-row:1}" +
    ".tr-sf-data textarea{width:100%}" +
    "}" +
    // The account button. Transparent until pointed at, then plainly a
    // control; and held in the pressed state for as long as its menu is open.
    ".tr-avatarbtn{transition:background .14s ease,border-color .14s ease}" +
    ".tr-avatarbtn:hover{background:var(--tr-hover);border-color:var(--tr-border-strong)}" +
    '.tr-avatarbtn[aria-expanded="true"]{background:var(--tr-hover-2);' +
    "border-color:var(--tr-border-strong)}" +
    // Row backgrounds live here rather than in the inline style objects: a
    // hover state cannot be expressed inline, and an inline background would
    // out-specify any rule written for one.
    ".tr-row{transition:background .14s ease,box-shadow .14s ease}" +
    ".tr-project{background:var(--tr-panel-2)}" +
    ".tr-project:hover{background:var(--tr-hover-2)}" +
    ".tr-suite:hover,.tr-test:hover{background:var(--tr-hover)}" +
    // The selected test case. A left bar as well as a fill, so it stays
    // identifiable while the pointer sits on some other row.
    // Settings rows are ruled off from the one above, not boxed one by one.
    ".tr-setrow+.tr-setrow{border-top:1px solid var(--tr-border)}" +
    ".tr-test.is-selected{background:var(--tr-hover-2);" +
    "box-shadow:inset 2px 0 0 0 var(--tr-accent)}" +
    // Footer social links: transparent until pointed at, same as the account
    // button — a plain, muted control rather than brand-coloured icons.
    ".tr-social-link{display:inline-flex;padding:6px;border-radius:8px;" +
    "color:var(--tr-dim);transition:background .14s ease,color .14s ease}" +
    ".tr-social-link:hover,.tr-social-link:focus-visible{" +
    "background:var(--tr-hover);color:var(--tr-text)}" +
    // Theme tokens. Every neutral in the UI resolves through these, so both
    // themes come from one place — and the recorder modal, being a descendant
    // of the themed root, inherits them without any extra wiring.
    '[data-tr-theme="dark"]{' +
    "--tr-bg:#0b1120;--tr-panel:#0f172a;--tr-panel-2:#0d1424;--tr-sunken:#0a0f1c;" +
    "--tr-track:#111c31;--tr-border:#1e293b;--tr-border-strong:#334155;" +
    "--tr-muted:#475569;--tr-dim:#64748b;--tr-soft:#94a3b8;" +
    "--tr-text-2:#cbd5e1;--tr-text:#e2e8f0;" +
    "--tr-hover:rgba(148,163,184,0.08);--tr-hover-2:rgba(148,163,184,0.15);" +
    // The accent, as a set: text, hairline, wash, and a solid fill with an
    // ink that stays legible on it. Drawn from the app theme (--theme-*, set on
    // the document root by applyThemeColor) so the Studio wears the colour the
    // Super Admin picked. A light shade here because only a light tint reads
    // on this dark ground; the light theme below takes a dark one.
    "--tr-accent:var(--theme-300);--tr-accent-line:rgb(var(--theme-300-rgb) / 0.32);" +
    "--tr-accent-bg:rgb(var(--theme-300-rgb) / 0.07);--tr-accent-bg-2:rgb(var(--theme-300-rgb) / 0.14);" +
    "--tr-accent-solid:var(--theme-300);--tr-accent-ink:var(--theme-900);" +
    // The record red, as the same kind of set, and for the same reason: #fca5a5
    // is a tint that only reads on a dark ground, and it was being used for the
    // Start-recording button and every warning banner in both themes.
    "--tr-rec:#fca5a5;--tr-rec-bg:#1e293b;--tr-rec-line:#7f1d1d;" +
    // The rest of the palette, by the role it marks rather than by its hue: what
    // is in flight, what is waiting, what passed, navigation, gestures, picking.
    // Every one of these was a hardcoded tint chosen against the dark ground and
    // reused verbatim in the light theme, where none of them reach 3:1.
    // Pass follows the theme too: the Super Admin chose to theme every green,
    // status included.
    // Info (Run buttons, in-flight steps, the fill/select tags) is themed as
    // well: the Super Admin asked for the theme to cover every accent hue.
    "--tr-info:var(--theme-400);--tr-warn:#fbbf24;--tr-pass:var(--theme-400);" +
    // The wordmark, in the theme colour.
    "--tr-brand:var(--theme-400);" +
    "--tr-nav:#a78bfa;--tr-move:#22d3ee;--tr-pick:#f9a8d4;" +
    "}" +
    '[data-tr-theme="light"]{' +
    "--tr-bg:#f1f5f9;--tr-panel:#ffffff;--tr-panel-2:#f8fafc;--tr-sunken:#f8fafc;" +
    "--tr-track:#e2e8f0;--tr-border:#e2e8f0;--tr-border-strong:#cbd5e1;" +
    "--tr-muted:#94a3b8;--tr-dim:#64748b;--tr-soft:#475569;" +
    "--tr-text-2:#334155;--tr-text:#0f172a;" +
    "--tr-hover:rgba(15,23,42,0.05);--tr-hover-2:rgba(15,23,42,0.09);" +
    // The theme's 700 on light: 600 can fall under 4.5:1 on this panel (blue
    // did, at 4.06:1), which would leave every accent label and the
    // white-on-accent buttons unreadable; 700 clears it for every preset.
    "--tr-accent:var(--theme-700);--tr-accent-line:rgb(var(--theme-700-rgb) / 0.34);" +
    "--tr-accent-bg:rgb(var(--theme-700-rgb) / 0.08);--tr-accent-bg-2:rgb(var(--theme-700-rgb) / 0.16);" +
    "--tr-accent-solid:var(--theme-700);--tr-accent-ink:#ffffff;" +
    "--tr-rec:#b91c1c;--tr-rec-bg:#fef2f2;--tr-rec-line:#fecaca;" +
    // The same six roles, darkened until each clears 4.5:1 on this theme's panel.
    "--tr-info:var(--theme-700);--tr-warn:#b45309;--tr-pass:var(--theme-700);" +
    "--tr-brand:var(--theme-700);" +
    "--tr-nav:#6d28d9;--tr-move:#0e7490;--tr-pick:#be185d;" +
    "}";
  document.head.appendChild(style);
}
