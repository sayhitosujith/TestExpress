// A connector's brand logo, shared by the Super Admin screens (Tailwind) and
// the Test Runner's Settings (inline styles), so it styles itself inline.
//
// The logos are the brands' own full-colour marks. Vector ones (connectorLogos.js)
// sit on a white tile in both themes, as app catalogues show them: several are
// black (GitHub, OpenAI) and would vanish on a dark panel otherwise. Logos that
// are whole app icons, background included (Kiro, Groq, and RingCentral: the
// official mark from RingCentral, Inc.'s GitHub organisation), fill the tile
// rather than sitting inside one.
import ringcentralLogo from "./assets/connectors/ringcentral.png";
import CONNECTOR_LOGOS from "./connectorLogos";

const IMAGE_LOGOS = { ringcentral: ringcentralLogo };

/**
 * @param {object} props
 * @param {string} props.id the catalog id, e.g. "jira".
 * @param {string} [props.name] the app's name, for the lettermark of an app with no logo.
 * @param {number} [props.size] tile edge in px.
 */
export default function ConnectorIcon({ id, name = "", size = 32 }) {
  const radius = Math.round(size * 0.25);
  if (IMAGE_LOGOS[id]) {
    return <img src={IMAGE_LOGOS[id]} alt="" aria-hidden="true" width={size} height={size} style={{ flexShrink: 0, borderRadius: radius, display: "inline-block" }} />;
  }

  const logo = CONNECTOR_LOGOS[id];
  if (logo && logo.tile) {
    // A whole app icon (Kiro, Groq): drawn edge to edge, clipped to the tile's corners.
    return (
      <span aria-hidden="true" style={{ width: size, height: size, flexShrink: 0, borderRadius: radius, overflow: "hidden", display: "inline-flex" }}>
        <svg width={size} height={size} viewBox={logo.viewBox} dangerouslySetInnerHTML={{ __html: logo.body }} />
      </span>
    );
  }
  const tile = {
    width: size,
    height: size,
    flexShrink: 0,
    borderRadius: radius,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    background: "#fff",
    border: "1px solid rgba(15, 23, 42, 0.12)",
    boxSizing: "border-box",
  };
  const glyph = Math.round(size * 0.62);
  return (
    <span style={tile} aria-hidden="true">
      {logo ? (
        // fill: OpenAI's mark has no colour of its own and is black by design.
        // The body is static, checked SVG from connectorLogos.js, never user input.
        <svg width={glyph} height={glyph} viewBox={logo.viewBox} fill="#000" dangerouslySetInnerHTML={{ __html: logo.body }} />
      ) : (
        // A connector added to the catalog before its logo is: its initials.
        <span style={{ fontSize: Math.round(size * 0.38), fontWeight: 800, letterSpacing: -0.5, color: "#475569" }}>{name.slice(0, 2).toUpperCase()}</span>
      )}
    </span>
  );
}
