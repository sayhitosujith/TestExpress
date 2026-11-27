import { useAuth } from "./context/AuthContext";

/**
 * Switching back from a "log in as" session to the Super Admin's own.
 *
 * One definition shared by the banner and the account menu, so both buttons end
 * the impersonation the same way.
 *
 * A full page load rather than navigate(): pages read the session in their
 * useState initialisers and would otherwise keep showing the impersonated user.
 * If the admin's own session could not be restored, falls back to a clean
 * sign-out rather than leaving them half in someone else's account.
 *
 * @returns {{impersonator: object|null, switchBack: (() => void)|null}}
 *   `switchBack` is null when nobody is being impersonated.
 */
export default function useSwitchBack() {
  const { impersonator, stopImpersonating, logout } = useAuth() || {};
  if (!impersonator) return { impersonator: null, switchBack: null };

  const switchBack = () => {
    if (stopImpersonating()) {
      window.location.assign("/SuperAdmin");
    } else {
      logout();
      window.location.assign("/my-app");
    }
  };
  return { impersonator, switchBack };
}
