// The look shared by the Test Runner's full-width views (Dashboard, Test
// Cases, Test Plans, Coverage, Defects): one card, one table, one header, so
// the views read as one product. Styled from the --tr-* custom properties,
// like the rest of ./testrunner, so they follow both themes.

export const card = {
  background: "var(--tr-panel)",
  border: "1px solid var(--tr-border)",
  borderRadius: 10,
  padding: 16,
  minWidth: 0,
};
export const muted = { fontSize: 11, color: "var(--tr-dim)" };
export const cardTitle = { fontSize: 13, fontWeight: 700, color: "var(--tr-text)" };
export const linkBtn = {
  background: "none",
  border: "none",
  padding: 0,
  cursor: "pointer",
  fontSize: 11,
  color: "var(--tr-dim)",
};
export const button = {
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  borderRadius: 8,
  border: "1px solid var(--tr-border-strong)",
  background: "var(--tr-panel)",
  color: "var(--tr-text-2)",
  padding: "6px 12px",
  fontSize: 12,
  fontWeight: 600,
  fontFamily: "inherit",
  cursor: "pointer",
};
export const primaryButton = {
  ...button,
  background: "var(--tr-accent-solid)",
  borderColor: "var(--tr-accent-solid)",
  color: "var(--tr-accent-ink)",
};
export const input = {
  background: "var(--tr-bg)",
  border: "1px solid var(--tr-border-strong)",
  borderRadius: 8,
  padding: "7px 10px",
  color: "var(--tr-text)",
  fontSize: 12.5,
  fontFamily: "inherit",
  outline: "none",
  minWidth: 0,
};
export const th = {
  ...muted,
  textAlign: "left",
  fontWeight: 600,
  padding: "8px 10px",
  textTransform: "uppercase",
  letterSpacing: 0.3,
  whiteSpace: "nowrap",
};
export const td = {
  fontSize: 12.5,
  color: "var(--tr-text-2)",
  padding: "9px 10px",
  borderTop: "1px solid var(--tr-border)",
  verticalAlign: "middle",
};

/** n as a whole percent of `of`, 0 when there is nothing to divide by. */
export const pct = (n, of) => (of ? Math.round((n / of) * 100) : 0);

/** "3 tests", "1 test". */
export const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Minutes, hours or a date, for "when did this last happen". */
export const ago = (ts, now = Date.now()) => {
  if (!ts) return "—";
  const diff = now - ts;
  if (diff < 60_000) return "just now";
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} min ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  return new Date(ts).toLocaleDateString();
};

/** "850ms", "4.2s", "3m"; "—" for no duration. */
export const fmtDuration = (ms) =>
  !ms ? "—" : ms < 1000 ? `${ms}ms` : ms < 60_000 ? `${(ms / 1000).toFixed(1)}s` : `${Math.round(ms / 60_000)}m`;

/** A view's title, a line under it, and its actions on the right. */
export function PageHeader({ title, subtitle, children }) {
  return (
    <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
      <div>
        <div style={{ fontSize: 20, fontWeight: 800, color: "var(--tr-text)" }}>{title}</div>
        {subtitle && <div style={{ fontSize: 13, color: "var(--tr-dim)", marginTop: 2 }}>{subtitle}</div>}
      </div>
      {children && <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>{children}</div>}
    </div>
  );
}

/** A small rounded label, tinted by `color` (a CSS colour or var). */
export function Pill({ color = "var(--tr-dim)", children, title }) {
  return (
    <span
      title={title}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 5,
        fontSize: 11,
        fontWeight: 600,
        color,
        background: `color-mix(in srgb, ${color} 10%, transparent)`,
        border: `1px solid color-mix(in srgb, ${color} 30%, transparent)`,
        borderRadius: 999,
        padding: "1px 8px",
        whiteSpace: "nowrap",
      }}
    >
      {children}
    </span>
  );
}

/** A test's latest verdict, as the rail colours it. */
export function Verdict({ latest }) {
  if (!latest) return <span style={{ ...muted, fontSize: 12 }}>not run</span>;
  const failed = latest.status === "failed";
  return (
    <span style={{ fontSize: 12, fontWeight: 700, color: failed ? "var(--tr-rec)" : "var(--tr-pass)" }}>
      {failed ? "✕ Failed" : "✓ Passed"}
    </span>
  );
}

/** What a view shows when it has nothing to show. */
export function EmptyNote({ children }) {
  return <div style={{ ...card, ...muted, fontSize: 13, textAlign: "center", padding: 28 }}>{children}</div>;
}

/** A Test Management page whose feature is not built yet. */
export function ComingSoon({ title, description }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <PageHeader title={title} subtitle={description} />
      <div style={{ ...card, padding: 28, display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 8 }}>
        <Pill color="var(--tr-warn)">Coming soon</Pill>
        <div style={{ fontSize: 13, color: "var(--tr-text-2)" }}>{title} is not available yet. When it is, you will find it here.</div>
      </div>
    </div>
  );
}

/**
 * Inline SVG rather than emoji. The 🗑 that used to be here had no glyph in the
 * default Windows UI font stack and rendered as an empty tofu box, and the rest
 * of the emoji this UI wants are a lottery across platforms. A path is not:
 * it inherits currentColor, stays sharp at any size, adds no request and cannot
 * 404. Every icon is drawn on the same 24×24 grid with the same stroke weight,
 * so they stay optically matched wherever they sit next to each other.
 */
export const Icon = ({ size = 13, children, ...rest }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    style={{ flexShrink: 0, display: "block" }}
    {...rest}
  >
    {children}
  </svg>
);

/** Two nodes feeding a third: the shape every CI product uses for a pipeline. Shared by the sidebar, the CI/CD dialog and the Git page. */
export const PipelineIcon = (props) => (
  <Icon {...props}>
    <circle cx="5" cy="6" r="2" />
    <circle cx="5" cy="18" r="2" />
    <circle cx="19" cy="12" r="2" />
    <path d="M7 6h4a2 2 0 0 1 2 2v2M7 18h4a2 2 0 0 0 2-2v-2M13 12h4" />
  </Icon>
);
