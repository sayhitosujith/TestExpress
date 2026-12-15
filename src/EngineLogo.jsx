import { SiK6 } from "react-icons/si";
import playwrightLogo from "./assets/engines/playwright.svg";
import mobilewrightLogo from "./assets/engines/mobilewright.png";

// Each engine's own mark: Playwright's from playwright.dev, Mobilewright's
// from its npm package, k6's from Simple Icons in its brand purple. Bundled
// rather than hot-linked, so Settings works offline and calls no one else.
const IMAGES = { playwright: playwrightLogo, mobilewright: mobilewrightLogo };
const K6_PURPLE = "#7D64FF";

const BOX = { display: "inline-block", width: 20, height: 20, marginRight: 8, verticalAlign: "-5px", flexShrink: 0 };

/**
 * The logo of an automation engine, sized to sit before its name in a
 * Settings row. Inline styles, not classes, so it looks the same in the Super
 * Admin's Tailwind dialog and the Test Runner's style-object one. Renders
 * nothing for an engine without a known logo.
 *
 * @param {{id: string}} props the engine id from /api/testrunner/engines.
 */
export default function EngineLogo({ id }) {
  if (id === "k6") return <SiK6 aria-hidden="true" style={{ ...BOX, color: K6_PURPLE }} />;
  const src = IMAGES[id];
  return src ? <img src={src} alt="" aria-hidden="true" style={{ ...BOX, objectFit: "contain" }} /> : null;
}
