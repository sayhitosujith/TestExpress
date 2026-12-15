import { getEngines } from "../api/runnerInfo";
import { describeUpdates, useLoaded } from "../settingsFeeds";

/**
 * The Test Runner dashboard's notice that an automation engine has a newer
 * release. Informational only: installing is a Super Admin action, so it says
 * who does it and where rather than offering a button most users could not
 * use. Renders nothing when everything is current or the check fails.
 */
export default function EngineUpdatesNotice() {
  const engines = useLoaded(getEngines);
  const pending = (engines.data || []).filter((e) => e.update);
  if (!pending.length) return null;
  return (
    <div
      role="status"
      style={{
        flex: 1,
        minWidth: 0,
        display: "flex",
        alignItems: "center",
        gap: 6,
        flexWrap: "wrap",
        padding: "7px 12px",
        borderRadius: 8,
        border: "1px solid var(--tr-warn)",
        color: "var(--tr-warn)",
        fontSize: 13,
      }}
    >
      {/* Real spaces between the parts, not just the flex gap: the gap is
          invisible to a screen reader, which would read "available:k6". */}
      <strong>{pending.length === 1 ? "Engine update available:" : "Engine updates available:"}</strong>{" "}
      <span>{describeUpdates(pending)}.</span>{" "}
      <span style={{ color: "var(--tr-dim)" }}>A Super Admin installs updates from Super Admin → Settings → Skills.</span>
    </div>
  );
}
