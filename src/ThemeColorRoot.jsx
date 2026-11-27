import { useLayoutEffect } from "react";
import { useBranding } from "./appBranding";
import { applyThemeColor } from "./themeColors";

/**
 * Keeps the document root's theme variables in step with the branding's
 * theme colour, for every route.
 *
 * Mounted once, above the router, so no screen has to apply the theme itself
 * and a screen added later cannot forget to. A layout effect rather than a
 * plain effect so the first paint already wears the theme instead of
 * flashing the unthemed palette for a frame. Renders nothing.
 */
export default function ThemeColorRoot() {
  const { color } = useBranding();
  useLayoutEffect(() => applyThemeColor(color), [color]);
  return null;
}
