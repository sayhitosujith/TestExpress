import React, { createContext, useContext, useState, useEffect } from 'react';
// The session token lives beside the session, and dies with it. Kept in its own
// module because the axios interceptors that send it need it too, and they run
// before any component mounts.
import { clearToken, getToken, setToken } from '../api/authToken';
import { checkSession } from '../api/auth';
import { clearStash, readStash, restoreStash, stashCurrentSession } from '../impersonation';

const AuthContext = createContext();

/**
 * How often an open, signed-in tab asks whether its session still stands.
 *
 * A minute: a deleted or disabled account is out within about that long, and
 * one small request a minute per open tab is nothing next to what the screens
 * already send. Coming back to the tab checks at once, so a tab left open
 * overnight does not show a minute of a session that ended hours ago.
 */
const SESSION_CHECK_MS = 60 * 1000;

/**
 * Attach the account's profile picture to a session that has none.
 *
 * The picture is chosen at registration and lives with the registration
 * record, which is the one place it is edited. Copying it into the session
 * would spend the origin's storage quota twice over on the same data URL, and
 * would leave anyone already signed in with a stale copy — or none at all —
 * until they signed out and back in.
 *
 * Decoration only: a session that cannot be matched is returned untouched.
 */
const withPhoto = (u) => {
  if (!u || u.profilePicture || !u.email) return u;
  try {
    const registered = JSON.parse(localStorage.getItem('registeredUsers') || '[]');
    const match = registered.find(
      (r) => r && r.email && r.email.toLowerCase() === u.email.toLowerCase(),
    );
    return match && match.profilePicture ? { ...u, profilePicture: match.profilePicture } : u;
  } catch (e) {
    return u;
  }
};

/**
 * The session as it is written to storage: everything except the picture.
 *
 * The picture is a base64 data URL and can be megabytes. localStorage is a few
 * megabytes for the whole origin, shared with the recorded tests, the project
 * tree and the data sets — so storing it here does not merely waste room, it
 * throws. Observed exactly that way: an account with a large photo paid for a
 * plan and then could not be signed in, because setItem('user') exceeded the
 * quota and took the sign-in down with it.
 *
 * withPhoto above already puts the picture back on read, from the one place it
 * belongs. This is the write half of the same decision, which was missing.
 *
 * @param {object} user the session as the server sent it.
 * @returns {object} the same, minus the picture.
 */
const persistable = (user) => {
  if (!user || !user.profilePicture) return user;
  const { profilePicture, ...rest } = user;
  return rest;
};

/**
 * Copies the server's picture onto this browser's registration record, the one
 * place withPhoto reads it from after a reload.
 *
 * That record arrives once, when the browser first hydrates registrations, and
 * nothing refreshed it: a photo changed in Settings showed until the next
 * reload, then the old one came back (and a removed one reappeared). Only
 * written when the server's answer actually carries the field, so a session
 * update about something else (the plan) cannot blank the picture.
 *
 * Best effort, like persistSession: a full quota costs the stale photo, not
 * the sign-in or the save.
 *
 * @param {object} user the account as the server sent it.
 */
const rememberPhoto = (user) => {
  if (!user || !user.email || !('profilePicture' in user)) return;
  try {
    const registered = JSON.parse(localStorage.getItem('registeredUsers') || '[]');
    const email = user.email.toLowerCase();
    let changed = false;
    const next = registered.map((r) => {
      if (!r || !r.email || r.email.toLowerCase() !== email || r.profilePicture === user.profilePicture) return r;
      changed = true;
      return { ...r, profilePicture: user.profilePicture || '' };
    });
    if (changed) localStorage.setItem('registeredUsers', JSON.stringify(next));
  } catch (e) {
    console.warn('[auth] the profile picture was not written to storage:', e.message);
  }
};

/**
 * The session as it is in memory: the picture filled in from the registration
 * record when the session itself has none. An empty string is a removal the
 * server confirmed, not a missing picture, so it is kept as it is.
 */
const withSessionPhoto = (u) => (u && 'profilePicture' in u ? u : withPhoto(u));

/**
 * Writes the session, and never fails the sign-in for it.
 *
 * A session that could not be written still works for this tab — the user is in
 * memory — and losing it costs a reload, not access. Throwing here cost access:
 * every caller of login() treats a throw as "signing in failed".
 *
 * @param {object} user the session to keep.
 * @returns {boolean} whether it was written.
 */
const persistSession = (user) => {
  try {
    localStorage.setItem('user', JSON.stringify(persistable(user)));
    localStorage.setItem('isLoggedIn', 'true');
    return true;
  } catch (e) {
    console.warn('[auth] the session was not written to storage:', e.message);
    return false;
  }
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const raw = localStorage.getItem('user');
      return raw ? withPhoto(JSON.parse(raw)) : null;
    } catch (e) {
      return null;
    }
  });

  /**
   * Opens a session.
   *
   * @param {object} userObj the signed-in user.
   * @param {string} [token] the session token from /api/auth/login. Optional
   *   only so a caller that has no token to give does not silently wipe one it
   *   never had; a sign-in without a token cannot use any protected endpoint.
   */
  const login = (userObj, token) => {
    if (token) setToken(token);
    rememberPhoto(userObj);
    setUser(withSessionPhoto(userObj));
    persistSession(userObj);
  };

  // The Super Admin behind the current session, when they are logged in as
  // someone else; null otherwise. Drives the banner.
  const [impersonator, setImpersonator] = useState(() => (readStash() || {}).user || null);

  /**
   * Becomes another account, keeping the admin's own session to return to.
   *
   * @param {object} userObj the impersonated account's session.
   * @param {string} token the one-hour impersonation token from the server.
   */
  const impersonate = (userObj, token) => {
    stashCurrentSession();
    setImpersonator((readStash() || {}).user || null);
    login(userObj, token);
  };

  /**
   * Ends an impersonation and puts the admin's own session back.
   *
   * @returns {boolean} false when there was nothing to return to, in which case
   *   the caller should treat it as a sign-out.
   */
  const stopImpersonating = () => {
    const restored = restoreStash();
    setImpersonator(null);
    if (!restored) return false;
    setUser(withPhoto(restored));
    return true;
  };

  const logout = () => {
    // The token first. Whatever else fails, the credential must not outlive the
    // sign-out -- it is the part that can still do things.
    clearToken();
    // Signing out during an impersonation signs the admin out too: leaving
    // their token set aside in storage would outlive the sign-out.
    clearStash();
    setImpersonator(null);
    setUser(null);
    localStorage.removeItem('user');
    localStorage.removeItem('loggedInUser');
    localStorage.removeItem('isLoggedIn');
  };

  /**
   * Updates the signed-in user in place, without a new sign-in.
   *
   * For facts about the account that change while the session is open — the
   * plan, after an upgrade is paid for. The alternative is telling somebody who
   * has just paid to sign out and back in before they can use what they bought,
   * which is not an acceptable end to a payment.
   *
   * Deliberately narrow: it merges fields onto the session and leaves the token
   * alone. It is not a way to become somebody else — nothing here re-decides
   * who is signed in, and the server is still the only thing that grants
   * anything. A client that lied to itself about its plan would be caught by
   * the next request it made.
   *
   * Also how a saved profile reaches the header: a new picture is remembered
   * on the registration record too, so it survives a reload.
   *
   * @param {object} fields what changed, e.g. { payment: "Pro" }.
   */
  const updateUser = (fields) => {
    setUser((current) => {
      if (!current) return current;
      const next = { ...current, ...fields };
      rememberPhoto(next);
      persistSession(next);
      return withSessionPhoto(next);
    });
  };

  // Keyed on the email rather than the user object, which changes with every
  // profile save and would restart the timer each time.
  const signedInAs = user && user.email;
  useEffect(() => {
    if (!signedInAs) return undefined;
    // A refused session is handled by the 401 interceptor (src/index.js),
    // which signs out and tells the login page why, so nothing to do here
    // with the answer.
    const check = () => {
      if (getToken() && document.visibilityState !== 'hidden') checkSession();
    };
    const timer = setInterval(check, SESSION_CHECK_MS);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, [signedInAs]);

  useEffect(() => {
    const handleStorage = () => {
      const raw = localStorage.getItem('user');
      setUser(raw ? withPhoto(JSON.parse(raw)) : null);
      // Another tab starting or ending an impersonation changes this one too,
      // since they share the session; the banner has to follow.
      setImpersonator((readStash() || {}).user || null);
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, login, logout, updateUser, impersonator, impersonate, stopImpersonating }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);

export default AuthContext;
