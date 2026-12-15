// Why the last session ended, carried across the reload that ends it.
//
// The 401 interceptor signs out with window.location.assign, so nothing held in
// memory reaches the login page. sessionStorage survives that reload but not
// the tab, so the message is shown once, in the tab it concerns, and is never
// still there days later.

const KEY = "signOutNotice";

/** Notices for the 401 codes worth explaining, keyed by the server's code. */
const EXPLAINED = new Set(["account_deleted", "account_disabled"]);

/**
 * Keeps the server's explanation of a refused session, when it has one worth
 * showing. Any other refusal (an expired session, a failed sign-in) is left alone:
 * the login page already says what to do about those.
 *
 * @param {{code?: string, error?: string}|undefined} body the refusal's JSON body.
 */
export function rememberSignOutNotice(body) {
  if (!body || !EXPLAINED.has(body.code) || !body.error) return;
  try {
    sessionStorage.setItem(KEY, String(body.error));
  } catch (e) {
    // Blocked storage costs the explanation, not the sign-out.
  }
}

/** The kept explanation, or "" when there is none. */
export function readSignOutNotice() {
  try {
    return sessionStorage.getItem(KEY) || "";
  } catch (e) {
    return "";
  }
}

/** Forgets the explanation once it has been shown. */
export function clearSignOutNotice() {
  try {
    sessionStorage.removeItem(KEY);
  } catch (e) {
    // Nothing to clear.
  }
}
