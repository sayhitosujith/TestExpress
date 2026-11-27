// The colour themes a Super Admin can apply to the landing page.
//
// A stored theme is either a preset id or a custom "#rrggbb". Presets use the
// same shade steps as the original sky design (Tailwind's 50-600 scale plus two
// dark tones). A custom colour is expanded into that same set of shades by
// customPalette below, which also darkens the button shades until white text
// on them stays legible -- the page puts white text on --hp-500, and a
// picked colour as light as yellow would otherwise make every button unreadable.
//
// The ids and the hex rule are also in src/Backend/routes/settings.js, which
// validates what may be stored -- keep the two in step.

/** Keys of each palette, in the order the CSS variables are written. */
const SHADES = ["50", "100", "200", "300", "400", "500", "600", "900", "navy"];

export const THEME_COLORS = [
  {
    id: "sky",
    label: "Sky",
    palette: {
      50: "#f0f9ff", 100: "#e0f2fe", 200: "#bae6fd", 300: "#7dd3fc", 400: "#38bdf8",
      500: "#0ea5e9", 600: "#0284c7", 900: "#0c4a6e", navy: "#0b3b5c",
    },
  },
  {
    id: "emerald",
    label: "Emerald",
    palette: {
      50: "#ecfdf5", 100: "#d1fae5", 200: "#a7f3d0", 300: "#6ee7b7", 400: "#34d399",
      // One step darker than Tailwind's emerald-500/600: the lighter pair read
      // worse than the sky design for white button text and link text.
      500: "#059669", 600: "#047857", 900: "#064e3b", navy: "#053b2c",
    },
  },
  {
    id: "indigo",
    label: "Indigo",
    palette: {
      50: "#eef2ff", 100: "#e0e7ff", 200: "#c7d2fe", 300: "#a5b4fc", 400: "#818cf8",
      500: "#6366f1", 600: "#4f46e5", 900: "#312e81", navy: "#1e1b4b",
    },
  },
  {
    id: "violet",
    label: "Violet",
    palette: {
      50: "#f5f3ff", 100: "#ede9fe", 200: "#ddd6fe", 300: "#c4b5fd", 400: "#a78bfa",
      500: "#8b5cf6", 600: "#7c3aed", 900: "#4c1d95", navy: "#2e1065",
    },
  },
  {
    id: "rose",
    label: "Rose",
    palette: {
      50: "#fff1f2", 100: "#ffe4e6", 200: "#fecdd3", 300: "#fda4af", 400: "#fb7185",
      500: "#f43f5e", 600: "#e11d48", 900: "#881337", navy: "#4c0519",
    },
  },
  {
    id: "orange",
    label: "Orange",
    palette: {
      50: "#fff7ed", 100: "#ffedd5", 200: "#fed7aa", 300: "#fdba74", 400: "#fb923c",
      // One step darker, for the same reason as emerald.
      500: "#ea580c", 600: "#c2410c", 900: "#7c2d12", navy: "#431407",
    },
  },
];

/** The theme the landing page was designed in, used when none is chosen. */
export const DEFAULT_THEME_COLOR = "sky";

/** The ids a stored value may take. */
export const THEME_COLOR_IDS = THEME_COLORS.map((t) => t.id);

const HEX_RE = /^#[0-9a-f]{6}$/i;

/** True for a custom colour ("#rrggbb") rather than a preset id. */
export function isCustomColor(value) {
  return typeof value === "string" && HEX_RE.test(value);
}

/** True for anything a theme setting may hold: a preset id or a custom colour. */
export function isThemeColor(value) {
  return THEME_COLOR_IDS.includes(value) || isCustomColor(value);
}

const toRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const toHex = (rgb) =>
  "#" + rgb.map((c) => Math.round(c).toString(16).padStart(2, "0")).join("");

/** Moves `hex` a fraction `t` of the way towards `target` ([r, g, b]). */
const mix = (hex, target, t) =>
  toHex(toRgb(hex).map((c, i) => c + (target[i] - c) * t));

const WHITE = [255, 255, 255];
const BLACK = [0, 0, 0];

/** WCAG contrast ratio of white text on `hex`. */
function contrastWithWhite(hex) {
  const lum = toRgb(hex)
    .map((c) => c / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const l = 0.2126 * lum[0] + 0.7152 * lum[1] + 0.0722 * lum[2];
  return 1.05 / (l + 0.05);
}

/** `hex`, darkened in small steps until white text on it reaches `ratio`. */
function darkenFor(hex, ratio) {
  let out = hex;
  for (let t = 0.05; contrastWithWhite(out) < ratio && t <= 1; t += 0.05) {
    out = mix(hex, BLACK, t);
  }
  return out;
}

/**
 * The full shade set for a custom colour.
 *
 * The button fill (--hp-500) is held to "no worse than the shipped design"
 * rather than WCAG's 4.5:1: sky's own #0ea5e9 is 2.77:1, so a stricter bar
 * would repaint even a colour identical to the default. --hp-600, the hover and
 * link-text colour, is held to the full 4.5:1.
 *
 * @param {string} hex a "#rrggbb" colour.
 * @returns {Record<string, string>} keyed like a preset's palette.
 */
export function customPalette(hex) {
  const base = darkenFor(hex.toLowerCase(), 2.7);
  return {
    50: mix(hex, WHITE, 0.95),
    100: mix(hex, WHITE, 0.9),
    200: mix(hex, WHITE, 0.75),
    300: mix(hex, WHITE, 0.55),
    400: mix(hex, WHITE, 0.3),
    500: base,
    600: darkenFor(mix(base, BLACK, 0.15), 4.5),
    900: mix(base, BLACK, 0.6),
    navy: mix(base, BLACK, 0.72),
  };
}

/**
 * The theme for a stored value: a preset by id, a palette built from a custom
 * colour, or the default for anything else -- stored values are
 * hand-editable, and an unknown value must not blank the page.
 */
export function themeColor(id) {
  if (isCustomColor(id)) return { id, label: "Custom", palette: customPalette(id) };
  return THEME_COLORS.find((t) => t.id === id) || THEME_COLORS[0];
}

/** "#0ea5e9" -> "14 165 233", for rgb(var(--x) / alpha). */
const rgbTriplet = (hex) => toRgb(hex).join(" ");

/**
 * CSS custom properties for a theme, to spread into a root element's style.
 *
 * Each shade is written twice: as a colour (--hp-500) and as an RGB triplet
 * (--hp-500-rgb) for the translucent glows and shadows that need an alpha.
 *
 * @param {string} id a preset id or a custom "#rrggbb".
 * @returns {Record<string, string>}
 */
export function themeVars(id) {
  const { palette } = themeColor(id);
  const vars = {};
  SHADES.forEach((shade) => {
    vars[`--hp-${shade}`] = palette[shade];
    vars[`--hp-${shade}-rgb`] = rgbTriplet(palette[shade]);
  });
  return vars;
}
