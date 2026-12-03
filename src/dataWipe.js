// This browser's half of Super Admin "Clear all data" (see
// Backend/dataReset.js for the server's half and the full reasoning).
//
// The server records when data was last cleared (the epoch). This browser
// remembers the last epoch it acted on. When the server's is newer, the local
// copies of every cleared collection are deleted before anything is loaded or
// synced, so the sync loops have nothing stale to push back.
//
// Every request carries the remembered epoch in X-Data-Epoch. A browser that
// missed the boot check (a tab left open, or the check timed out) has its next
// sync write refused with DATA_CLEARED, clears itself here, and reloads.
//
// Kept, like on the server: sign-in state, accounts (registeredUsers), plan and
// settings caches, and per-browser preferences such as theme and browser choice.
import axios from "axios";
import { CASES_KEY, PLANS_KEY, PROJECTS_KEY, RECORDED_KEY, RUNS_KEY, SCHEDULES_KEY, TESTDATA_KEY } from "./testrunner/store";
import { pruneShots } from "./trShots";

const API_BASE = process.env.REACT_APP_API_URL || "";
const SEEN_KEY = "dataWipe.seen";
const HEADER = "X-Data-Epoch";

const DATA_KEYS = [
  RECORDED_KEY,
  RUNS_KEY,
  PROJECTS_KEY,
  SCHEDULES_KEY,
  TESTDATA_KEY,
  CASES_KEY,
  PLANS_KEY,
  "trReports.v1",
  "appointments",
  "appointmentHistory",
  "doctors",
  "allProfiles",
  "patients",
  "payments",
  // The sync engine's record of what the server holds. Left in place it would
  // describe rows that no longer exist; removed, the engine treats every
  // collection as new and only ever adds.
  "dbSync.baseline",
];

const seen = () => localStorage.getItem(SEEN_KEY) || "";

/**
 * Deletes this browser's copy of every cleared collection, including saved run
 * screenshots, and records `clearedAt` as handled.
 *
 * @param {string} clearedAt the server's epoch.
 * @returns {Promise<void>}
 */
export async function clearLocalData(clearedAt) {
  DATA_KEYS.forEach((key) => localStorage.removeItem(key));
  await pruneShots([]);
  localStorage.setItem(SEEN_KEY, clearedAt);
  axios.defaults.headers.common[HEADER] = clearedAt;
}

/**
 * Sends the remembered epoch with every request, and turns a DATA_CLEARED
 * refusal into clear-and-reload. Call once, before any request is made.
 */
export function installDataWipeGuard() {
  axios.defaults.headers.common[HEADER] = seen();
  let reloading = false;
  axios.interceptors.response.use(
    (res) => res,
    async (err) => {
      const body = err.response && err.response.data;
      if (err.response && err.response.status === 409 && body && body.code === "DATA_CLEARED" && !reloading) {
        reloading = true;
        await clearLocalData(body.clearedAt);
        window.location.reload();
      }
      return Promise.reject(err);
    },
  );
}

/**
 * Asks the server whether data was cleared since this browser last checked,
 * and clears the local copy if so. Never throws: an unreachable server leaves
 * the guard above to catch it on the first write.
 *
 * @returns {Promise<boolean>} whether local data was cleared.
 */
export async function applyPendingWipe() {
  try {
    const { data } = await axios.get(`${API_BASE}/api/data/epoch`);
    if (!data || !data.clearedAt || data.clearedAt <= seen()) return false;
    await clearLocalData(data.clearedAt);
    return true;
  } catch (err) {
    console.warn("[dataWipe] could not check for a data wipe:", err.message);
    return false;
  }
}

/**
 * Super Admin only: clears all data on the server (everything but accounts,
 * plans, connectors and settings), then this browser's copy.
 *
 * @param {string} confirm the confirmation phrase, exactly as the server asks.
 * @returns {Promise<{clearedAt: string, deleted: Record<string, number>, warnings: string[]}>}
 */
export async function wipeAllData(confirm) {
  try {
    const { data } = await axios.post(`${API_BASE}/api/data/wipe`, { confirm });
    await clearLocalData(data.clearedAt);
    return data;
  } catch (err) {
    const msg = (err.response && err.response.data && err.response.data.error) || err.message;
    throw new Error(msg);
  }
}
