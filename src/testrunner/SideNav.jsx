import { useState } from "react";

/**
 * The Test Runner's left navigation: grouped links to its views and tools.
 *
 * Deliberately dumb. It knows nothing about what an item does: TestRunner
 * hands it the groups with their handlers, active and disabled states, so
 * the one place that owns the modals and views also owns which links exist.
 * Styled from the --tr-* custom properties, like the other files here.
 *
 * Collapses to an icon strip on a desktop. On a phone it is a drawer opened
 * from the top bar's menu button instead (see the 760px media rules in
 * TestRunner's stylesheet), which is what `open` drives.
 */

const COLLAPSED_KEY = "testrunner.navCollapsed";

const loadCollapsed = () => {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === "1";
  } catch {
    return false;
  }
};

const item = {
  display: "flex",
  alignItems: "center",
  gap: 10,
  width: "100%",
  padding: "7px 10px",
  borderRadius: 6,
  border: "none",
  background: "transparent",
  color: "var(--tr-text-2)",
  font: "inherit",
  fontSize: 13,
  textAlign: "left",
  cursor: "pointer",
  whiteSpace: "nowrap",
};
const itemActive = {
  background: "var(--tr-hover-2)",
  color: "var(--tr-text)",
  fontWeight: 600,
};
// The pinned footer's height, which the link column leaves free: its padding
// plus one row per item.
const FOOTER_PAD = 12;
const FOOTER_ROW = 34;
const groupTitle = {
  fontSize: 10,
  fontWeight: 700,
  letterSpacing: "0.08em",
  textTransform: "uppercase",
  color: "var(--tr-dim)",
  padding: "14px 10px 6px",
};

/**
 * @param {object} props
 * @param {{title: string, items: {key: string, label: string, icon: JSX.Element,
 *   onClick: () => void, active?: boolean, disabled?: boolean, hint?: string,
 *   badge?: JSX.Element|null, badgeInline?: boolean}[]}[]} props.groups the
 *   links, grouped. A badge sits at the row's right edge, where counts line up;
 *   badgeInline puts it right after the label instead, for a status beside the
 *   word it qualifies.
 * @param {object|object[]} [props.footer] items in the same shape, pinned to
 *   the bottom of the nav (the AI model, Connect), apart from the page links above.
 * @param {boolean} props.open whether the phone drawer is open.
 * @param {() => void} props.onNavigate called after any item is used, so the
 *   phone drawer can close over whatever the item opened.
 */
export default function SideNav({ groups, footer, open, onNavigate }) {
  const [collapsed, setCollapsed] = useState(loadCollapsed);
  const toggle = () => {
    const next = !collapsed;
    try {
      localStorage.setItem(COLLAPSED_KEY, next ? "1" : "0");
    } catch {
      // A preference that does not survive a reload is not worth an error.
    }
    setCollapsed(next);
  };
  // The phone drawer always shows labels, whatever the desktop preference is.
  const iconOnly = collapsed && !open;
  const footers = footer ? [].concat(footer).filter(Boolean) : [];
  const footerH = footers.length ? FOOTER_PAD + FOOTER_ROW * footers.length : 0;

  return (
    <nav
      id="tr-sidenav"
      aria-label="Test Runner"
      className={`tr-sidenav${open ? " is-open" : ""}${iconOnly ? " is-collapsed" : ""}`}
      style={{
        width: iconOnly ? 52 : 210,
        flexShrink: 0,
        display: "flex",
        flexDirection: "column",
        borderRight: "1px solid var(--tr-border)",
        background: "var(--tr-panel)",
      }}
    >
      {/* The nav stretches the full height of the page for its border and
          background; this inner column sticks to the viewport, so the links
          stay in reach while a long dashboard scrolls the page under them. */}
      <div
        style={{
          position: "sticky",
          top: 0,
          // Leaves room for the pinned footer, which sticks below this column.
          maxHeight: footerH ? `calc(100vh - ${footerH}px)` : "100vh",
          display: "flex",
          flexDirection: "column",
          padding: "4px 8px 8px",
          overflowY: "auto",
          overflowX: "hidden",
          boxSizing: "border-box",
        }}
      >
        {groups.map((g) => (
          <div key={g.title}>
            {iconOnly ? (
              <div
                style={{
                  borderTop: "1px solid var(--tr-border)",
                  margin: "10px 4px",
                }}
              />
            ) : (
              <div style={groupTitle}>{g.title}</div>
            )}
            {g.items.map((it) => (
              <NavItem key={it.key} item={it} iconOnly={iconOnly} onNavigate={onNavigate} />
            ))}
          </div>
        ))}
        <button
          type="button"
          className="tr-sidenav-collapse"
          onClick={toggle}
          title={collapsed ? "Expand navigation" : "Collapse navigation"}
          aria-label={collapsed ? "Expand navigation" : "Collapse navigation"}
          style={{
            ...item,
            marginTop: 12,
            justifyContent: iconOnly ? "center" : "flex-start",
            color: "var(--tr-dim)",
          }}
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <rect x="3" y="4" width="18" height="16" rx="2" />
            <path d="M9 4v16" />
            <path d={iconOnly ? "M13 10l2 2-2 2" : "M16 10l-2 2 2 2"} />
          </svg>
          {!iconOnly && "Collapse"}
        </button>
      </div>
      {/* Outside the link column and sticky to the viewport's bottom, so it
          stays in view whether the top bar is on screen or scrolled away. */}
      {footers.length > 0 && (
        <div
          style={{
            marginTop: "auto",
            position: "sticky",
            bottom: 0,
            height: footerH,
            boxSizing: "border-box",
            padding: "6px 8px",
            borderTop: "1px solid var(--tr-border)",
            background: "var(--tr-panel)",
          }}
        >
          {footers.map((f) => (
            <NavItem key={f.key} item={f} iconOnly={iconOnly} onNavigate={onNavigate} />
          ))}
        </div>
      )}
    </nav>
  );
}

/** One nav link: icon, label and optional badge; the label hides when collapsed. */
function NavItem({ item: it, iconOnly, onNavigate }) {
  return (
    <button
      type="button"
      disabled={it.disabled}
      aria-current={it.active ? "page" : undefined}
      title={it.hint || it.label}
      style={{
        ...item,
        ...(it.active ? itemActive : {}),
        ...(it.disabled ? { opacity: 0.4, cursor: "default" } : {}),
        justifyContent: iconOnly ? "center" : "flex-start",
      }}
      onClick={() => {
        it.onClick();
        onNavigate();
      }}
    >
      <span style={{ display: "inline-flex", flexShrink: 0, color: "var(--tr-soft)" }}>{it.icon}</span>
      {!iconOnly && (
        <>
          <span style={{ flex: it.badgeInline ? "0 1 auto" : 1, overflow: "hidden", textOverflow: "ellipsis" }}>{it.label}</span>
          {it.badge}
        </>
      )}
    </button>
  );
}
