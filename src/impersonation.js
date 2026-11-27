// The Super Admin's own session, set aside while they are logged in as someone
// else.
//
// Kept in localStorage beside the session it replaces, because that is where
// every page reads the session from at mount; the context and the 401 handler
// in index.js (which runs outside React) both need it, so it lives here rather
// than in either.
import { getToken, setToken } from "./api/authToken";

const STASH_KEY = "impersonator";

/**
 * The admin's set-aside session, or null when nobody is being impersonated.
 *
 * @returns {{user: object, token: string}|null}
 */
export function readStash() {
  try {
    const raw = localStorage.getItem(STASH_KEY);
    const stash = raw ? JSON.parse(raw) : null;
    return stash && stash.user && stash.token ? stash : null;
  } catch (e) {
    return null;
  }
}

/**
 * Sets the current session aside before it is replaced.
 *
 * Does nothing if one is already set aside: starting a second impersonation from
 * the first must still return to the admin, not to the first user.
 */
export function stashCurrentSession() {
  if (readStash()) return;
  try {
    const user = JSON.parse(localStorage.getItem("user") || "null");
    const token = getToken();
    if (user && token) localStorage.setItem(STASH_KEY, JSON.stringify({ user, token }));
  } catch (e) {
    // Without a stash the banner's Return becomes a sign-out, which is safe.
  }
}

/** Forgets the set-aside session without restoring it. */
export function clearStash() {
  try {
    localStorage.removeItem(STASH_KEY);
  } catch (e) {
    // Nothing to clear is not a failure.
  }
}

/**
 * Puts the admin's own session back in storage.
 *
 * Writes storage directly rather than through the auth context so the 401
 * handler can use it too; callers reload afterwards so every page re-reads it.
 *
 * @returns {object|null} the restored user, or null when there was nothing set aside.
 */
export function restoreStash() {
  const stash = readStash();
  clearStash();
  if (!stash) return null;
  try {
    setToken(stash.token);
    localStorage.setItem("user", JSON.stringify(stash.user));
    localStorage.setItem("isLoggedIn", "true");
  } catch (e) {
    return null;
  }
  return stash.user;
}
