// Whether a failed Execute heals itself: asks the healer, applies a safe fix
// (see autoHealable), re-runs, and keeps the fix only if the re-run passes.
//
// A browser preference like Self-healing locators, and its own module so the
// Settings row and the Test Cases view read one value without threading it
// through the components between them. Read at the moment a run fails, so a
// change in Settings applies to the next failure without a reload.
const KEY = "testrunner.autoHeal";

/** On unless switched off: a team that wants every change reviewed turns it off. */
export const loadAutoHeal = () => {
  try {
    return localStorage.getItem(KEY) !== "0";
  } catch {
    return true;
  }
};

/** Saves the preference; a blocked store only costs the preference. */
export const persistAutoHeal = (on) => {
  try {
    localStorage.setItem(KEY, on ? "1" : "0");
  } catch {
    /* preference only */
  }
};
