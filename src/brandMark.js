// The geometry of the TestExpress mark, in one place.
//
// Two renderers draw it: TestExpressMark (JSX, in the page) and the browser-tab
// icon (an SVG string, in a data URL). Sharing the numbers rather than the
// markup keeps the tab icon from drifting from the logo on screen.

/** The "T", on a 100×100 canvas. */
export const MARK_PATH = "M20 24 H80 V45 H62 V80 H38 V45 H20 Z";

/** Corner radius of the black tile behind the T, on the same canvas. */
export const MARK_RADIUS = 22;

/**
 * The mark as a standalone SVG document, with the T in a vertical gradient.
 *
 * @param {string} top colour at the top of the T (the theme's 300 shade).
 * @param {string} bottom colour at the bottom of the T (the theme's 500 shade).
 * @returns {string} SVG markup.
 */
export function markSvg(top, bottom) {
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">' +
    '<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">' +
    `<stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/>` +
    "</linearGradient></defs>" +
    `<rect width="100" height="100" rx="${MARK_RADIUS}" fill="#000"/>` +
    `<path d="${MARK_PATH}" fill="url(#g)"/>` +
    "</svg>"
  );
}
