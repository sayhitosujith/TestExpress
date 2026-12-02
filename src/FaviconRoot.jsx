import { useEffect } from "react";
import { useBranding } from "./appBranding";
import { markSvg } from "./brandMark";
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
 * Keeps the browser-tab icon in step with the branding, for every route.
 *
 * public/index.html ships a static mark in the default theme so the tab is
 * never blank or wrong before the app loads; this takes over once branding is
 * known, so a changed theme colour or uploaded logo reaches the tab too, as it
 * already reaches every on-screen logo. Mounted once beside ThemeColorRoot.
 * Renders nothing.
 */
export default function FaviconRoot() {
  const { logo, color } = useBranding();
  useEffect(() => {
    let link = document.querySelector('link[rel="icon"]');
    if (!link) {
      link = document.createElement("link");
      link.rel = "icon";
      document.head.appendChild(link);
    }
    // The static file is image/svg+xml; an uploaded logo may be a PNG or JPEG,
    // and a stale type attribute would make some browsers ignore it.
    link.removeAttribute("type");
    link.href = faviconHref({ logo, color });
  }, [logo, color]);
  return null;
}
