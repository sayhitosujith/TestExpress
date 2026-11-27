import React from "react";
import { useAuth } from "./context/AuthContext";
import useSwitchBack from "./useSwitchBack";

/**
 * The strip shown on every page while a Super Admin is logged in as someone else.
 *
 * Mounted once above the router rather than per page, so no screen can forget
 * it: the risk it guards against is an admin who has lost track of whose
 * account they are acting in.
 */
export default function ImpersonationBanner() {
  const { user } = useAuth() || {};
  const { impersonator, switchBack } = useSwitchBack();
  if (!switchBack || !user) return null;

  const who = user.name || user.email || "another user";

  return (
    <div
      role="status"
      className="sticky top-0 z-[60] flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-amber-400 px-4 py-2 text-sm font-semibold text-amber-950"
    >
      <span>
        {impersonator.name || impersonator.email}, you are logged in as <b>{who}</b>
        {user.email && user.email !== who ? ` (${user.email})` : ""}. Changes you make are saved to their account.
      </span>
      <button
        type="button"
        onClick={switchBack}
        className="rounded-full bg-amber-950 px-3 py-1 text-xs font-bold text-amber-50 hover:bg-amber-900"
      >
        Return to Super Admin
      </button>
    </div>
  );
}
