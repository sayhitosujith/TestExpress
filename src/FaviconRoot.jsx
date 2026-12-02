import { useEffect } from "react";
import { DEFAULT_NAME, useBranding } from "./appBranding";
import { markSvg } from "./brandMark";
import { tabIconFromLogo } from "./tabIcon";
import { themeColor } from "./themeColors";

/**
 * The icon the browser tab should wear for the current branding: the logo a
 * Super Admin uploaded, or else the TestExpress mark in the theme colour.
 *
 * @param {{logo: string|null, color: string}} branding
 * @returns {string} a URL for <link rel="icon">.
 */
export function faviconHref({ logo, color }) {
  if (logo) return logo;
  const { palette } = themeColor(color);
  return `data:image/svg+xml,${encodeURIComponent(markSvg(palette[300], palette[500]))}`;
}

/**
 * The browser-tab title for the current branding. The default name keeps the
 * product's own spelling, since the wordmark's capitals read as shouting in a tab.
 *
 * @param {string} name the branded app name ("" for the default).
 * @returns {string}
 */
export function tabTitle(name) {
  const n = String(name || "").trim();
  return !n || n.toUpperCase() === DEFAULT_NAME ? "TestExpress" : n;
}

/**
 * Keeps the browser tab (icon and title) in step with the branding, for every route.
 *
 * public/index.html ships a static mark and title so the tab is never blank
 * before the app loads; this takes over once branding is known, so an uploaded
 * logo, a theme colour or a renamed app reaches the tab too, as it already
 * reaches every on-screen logo. Mounted once beside ThemeColorRoot. Renders nothing.
 */
export default function FaviconRoot() {
  const { logo, color, name } = useBranding();
  useEffect(() => {
    let live = true;
    const apply = (href) => {
      if (live) setIcon(href);
    };
    apply(faviconHref({ logo, color }));
    // An uploaded logo is first shown as it is, then swapped for a version
    // with its background and margins removed, so the mark fills the tab.
    if (logo) tabIconFromLogo(logo).then(apply, () => {});
    return () => {
      live = false;
    };
  }, [logo, color]);
  useEffect(() => {
    document.title = tabTitle(name);
  }, [name]);
  return null;
}

/** Points every icon link at `href`. */
function setIcon(href) {
  // Every icon link, not just rel="icon": index.html also declares
  // rel="alternate icon" (favicon.ico), and a browser left with an untouched
  // one may keep showing it instead of the uploaded logo.
  const links = [...document.querySelectorAll('link[rel~="icon"]')];
  if (!links.length) {
    const link = document.createElement("link");
    link.rel = "icon";
    document.head.appendChild(link);
    links.push(link);
  }
  links.forEach((link) => {
    // The static file is image/svg+xml; an uploaded logo may be a PNG or JPEG,
    // and a stale type attribute would make some browsers ignore it.
    link.removeAttribute("type");
    link.href = href;
  });
}
