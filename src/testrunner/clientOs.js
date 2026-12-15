// The operating system this browser runs on, for the run record of a test
// played in-page (a backend-browser run records the server's instead).

/**
 * A short OS name such as "Windows", "macOS" or "Android"; "" when unknown.
 *
 * userAgentData is preferred because the user-agent string is frozen in
 * Chromium (Windows 11 still reports "Windows NT 10.0"); the string is the
 * fallback for Firefox and Safari, which do not offer it.
 *
 * @param {Navigator} [nav] the navigator to read; the page's own by default.
 * @returns {string}
 */
export function clientOs(nav = typeof navigator === "undefined" ? null : navigator) {
  if (!nav) return "";
  const hinted = nav.userAgentData && nav.userAgentData.platform;
  if (hinted) return hinted === "macOS" || hinted === "Windows" ? hinted : hinted.replace(/^\w/, (c) => c.toUpperCase());
  const ua = String(nav.userAgent || "");
  if (/Android/i.test(ua)) return "Android";
  if (/iPhone|iPad|iPod/i.test(ua)) return "iOS";
  if (/Windows/i.test(ua)) return "Windows";
  if (/Mac OS X|Macintosh/i.test(ua)) return "macOS";
  if (/CrOS/i.test(ua)) return "ChromeOS";
  if (/Linux/i.test(ua)) return "Linux";
  return "";
}
