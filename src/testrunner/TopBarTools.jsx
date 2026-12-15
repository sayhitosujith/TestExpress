// The small tools at the right of the Test Runner's top bar: whether the
// backend is reachable, a quick help panel, sync-and-reload, and the light/dark
// switch. Each is its own component because each changes for its own reason;
// TopBarTools only lays them out.
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { syncNow } from "../dbSync";
import { Icon } from "./viewKit";

const API_BASE = process.env.REACT_APP_API_URL || "";
// Often enough that a dropped backend shows within a minute; rarely enough
// that an idle tab is not a steady trickle of requests.
const HEALTH_EVERY_MS = 30000;
// Render's free tier can take a while to wake, but a check that never answers
// is "not live" for the person looking at it.
const HEALTH_TIMEOUT_MS = 8000;

const iconButton = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  width: 30,
  height: 30,
  padding: 0,
  border: "none",
  borderRadius: 6,
  background: "transparent",
  color: "var(--tr-text-2)",
  cursor: "pointer",
};

/** Whether the backend answers right now, polled, and re-checked when the browser goes on- or offline. */
function useBackendLive() {
  const [state, setState] = useState("checking"); // "checking" | "live" | "offline"

  useEffect(() => {
    let cancelled = false;
    const check = async () => {
      if (!navigator.onLine) {
        setState("offline");
        return;
      }
      const abort = new AbortController();
      const timeout = setTimeout(() => abort.abort(), HEALTH_TIMEOUT_MS);
      try {
        const res = await fetch(`${API_BASE}/health`, { signal: abort.signal, cache: "no-store" });
        if (!cancelled) setState(res.ok ? "live" : "offline");
      } catch {
        if (!cancelled) setState("offline");
      } finally {
        clearTimeout(timeout);
      }
    };
    check();
    const id = setInterval(check, HEALTH_EVERY_MS);
    window.addEventListener("online", check);
    window.addEventListener("offline", check);
    return () => {
      cancelled = true;
      clearInterval(id);
      window.removeEventListener("online", check);
      window.removeEventListener("offline", check);
    };
  }, []);

  return state;
}

const LIVE_LOOK = {
  live: { label: "Live", color: "var(--tr-pass)", title: "Connected to the TestExpress server" },
  offline: { label: "Offline", color: "var(--tr-rec)", title: "The TestExpress server is not answering. Changes are kept in this browser and sync when it is back." },
  checking: { label: "Checking…", color: "var(--tr-dim)", title: "Checking the connection to the TestExpress server" },
};

/** "Live" with a dot while the backend answers; "Offline" when it does not. */
export function LiveStatus() {
  const look = LIVE_LOOK[useBackendLive()];
  return (
    <span
      role="status"
      title={look.title}
      style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "0 6px", fontSize: 12, fontWeight: 600, color: look.color, whiteSpace: "nowrap" }}
    >
      <Icon size={14}>
        <path d="M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0" />
        <circle cx="12" cy="19.5" r="0.6" fill="currentColor" />
      </Icon>
      {look.label}
    </span>
  );
}

const HELP_TOPICS = [
  ["Dashboard", "Pass rate, execution trend and the latest runs across every suite."],
  ["Automation Tests", "Record a test in the browser, replay it, and file it into suites."],
  ["Test Cases & Plans", "Write manual cases in folders, link them to recorded tests, and group them into plans to run."],
  ["Results", "Every run with its per-test breakdown, what is failing, and the Extent report."],
  ["CI/CD Pipelines", "Generate a pipeline or a browser schedule that runs your suites."],
  ["Settings", "Theme, browser and run options; MCP servers and API tokens; your plan."],
];

/** A "?" button that opens a short guide to the main areas, with a way to reach support. */
export function HelpButton() {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) return undefined;
    // Closes on a click anywhere else or on Escape, like the other menus in the bar.
    const onDown = (e) => box.current && !box.current.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={box} style={{ position: "relative" }}>
      <button type="button" style={iconButton} onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="dialog" title="Help" aria-label="Help">
        <Icon size={16}>
          <circle cx="12" cy="12" r="9" />
          <path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6" />
          <circle cx="12" cy="17" r="0.6" fill="currentColor" />
        </Icon>
      </button>
      {open && (
        <div
          role="dialog"
          aria-label="Help"
          style={{
            position: "absolute",
            right: 0,
            top: "calc(100% + 6px)",
            zIndex: 50,
            width: 320,
            maxWidth: "calc(100vw - 32px)",
            padding: 14,
            borderRadius: 10,
            border: "1px solid var(--tr-border)",
            background: "var(--tr-panel)",
            boxShadow: "0 12px 32px rgba(0,0,0,0.18)",
            display: "flex",
            flexDirection: "column",
            gap: 10,
          }}
        >
          <div style={{ fontSize: 13, fontWeight: 700, color: "var(--tr-text)" }}>Getting around</div>
          {HELP_TOPICS.map(([name, text]) => (
            <div key={name}>
              <div style={{ fontSize: 12.5, fontWeight: 600, color: "var(--tr-text)" }}>{name}</div>
              <div style={{ fontSize: 12, color: "var(--tr-text-2)", lineHeight: 1.45 }}>{text}</div>
            </div>
          ))}
          <button
            type="button"
            onClick={() => navigate("/Contact")}
            style={{ alignSelf: "flex-start", marginTop: 2, padding: 0, border: "none", background: "none", color: "var(--theme-500)", fontSize: 12.5, fontWeight: 600, cursor: "pointer" }}
          >
            Contact support →
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * Pushes unsynced changes to the database, then reloads so every view re-reads
 * its data. The push comes first because a reload alone would leave edits
 * waiting for the next automatic sync; nothing local is ever overwritten.
 */
export function RefreshButton() {
  const [busy, setBusy] = useState(false);
  const refresh = async () => {
    setBusy(true);
    try {
      await syncNow();
    } catch (err) {
      // Still reloads: the data is in this browser either way, and the next
      // automatic sync retries the push.
      console.warn("[refresh] sync before reload failed:", err.message);
    }
    window.location.reload();
  };
  return (
    <button
      type="button"
      style={{ ...iconButton, cursor: busy ? "progress" : "pointer", opacity: busy ? 0.6 : 1 }}
      onClick={refresh}
      disabled={busy}
      title="Sync changes and refresh"
      aria-label="Sync changes and refresh"
    >
      <Icon size={16} style={{ flexShrink: 0, display: "block", animation: busy ? "trspin 0.9s linear infinite" : "none" }}>
        <path d="M20 11a8 8 0 0 0-14.3-4.9L4 8" />
        <path d="M4 4v4h4" />
        <path d="M4 13a8 8 0 0 0 14.3 4.9L20 16" />
        <path d="M20 20v-4h-4" />
      </Icon>
    </button>
  );
}

/**
 * Flips between light and dark. An explicit choice, so it also turns off "auto"
 * (follow the time of day); the Preferences tab still offers auto.
 *
 * @param {{theme: "light"|"dark", onTheme: (choice: string) => void}} props
 */
export function ThemeToggle({ theme, onTheme }) {
  const next = theme === "dark" ? "light" : "dark";
  return (
    <button type="button" style={iconButton} onClick={() => onTheme(next)} title={`Switch to ${next} mode`} aria-label={`Switch to ${next} mode`}>
      {theme === "dark" ? (
        <Icon size={16}>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </Icon>
      ) : (
        <Icon size={16}>
          <path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z" />
        </Icon>
      )}
    </button>
  );
}

/**
 * The top bar's status and quick tools, in the order they read left to right.
 *
 * @param {{theme: "light"|"dark", onTheme: (choice: string) => void}} props
 */
export default function TopBarTools({ theme, onTheme }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 2 }}>
      <LiveStatus />
      <HelpButton />
      <RefreshButton />
      <ThemeToggle theme={theme} onTheme={onTheme} />
    </div>
  );
}
