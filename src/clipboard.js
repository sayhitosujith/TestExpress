/**
 * Copies text to the clipboard and answers whether it actually landed, because
 * callers show a tick and a tick that means "probably" is worse than no button.
 *
 * @param {string} text
 * @returns {Promise<boolean>}
 */
export async function writeClipboard(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Permission denied, or the document was not focused. Fall through.
  }
  // navigator.clipboard does not exist on an insecure origin, and serving this
  // app to another machine on the LAN — http://192.168.x.x:3000 — is exactly
  // that. execCommand is deprecated and still the only thing that works there.
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    // Off-screen but focusable: display:none or visibility:hidden cannot be
    // selected, so the copy would silently do nothing.
    ta.style.cssText = "position:fixed;top:0;left:-9999px;opacity:0";
    ta.setAttribute("readonly", "");
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}
