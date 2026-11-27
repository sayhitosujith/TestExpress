// The figures the Super Admin dashboard shows, derived from data the page
// already has or fetches.
//
// Pure functions, kept out of the component: every number on the dashboard is
// a claim about the business, and a claim is worth being able to check without
// rendering anything. `now` is passed in rather than read, for the same reason.
import { PLANS, planKind, revenueOf } from "./plans";
import { roleAllowed } from "./routeAccess";

const DAY_MS = 24 * 3600 * 1000;

/** How far ahead "expiring soon" looks. Two weeks: enough notice to chase a renewal. */
export const EXPIRING_WITHIN_DAYS = 14;

/** How many entries a dashboard list shows before pointing at the full screen. */
export const LIST_LIMIT = 5;

const time = (iso) => (iso ? new Date(iso).getTime() : NaN);
const newestFirst = (field) => (a, b) => String(b[field] || "").localeCompare(String(a[field] || ""));

/**
 * Headcounts, and how the accounts spread across the plans.
 *
 * Plans come from the catalogue so an empty tier still reads as a zero rather
 * than vanishing; an account on a plan the catalogue no longer has is counted
 * under its own name, so the per-plan rows always add up to the total.
 *
 * @param {object[]} accounts the admin account list.
 * @returns {{total: number, attention: number, superAdmins: number,
 *   corporate: number, byPlan: {plan: string, label: string, count: number}[]}}
 */
export function accountStats(accounts) {
  const list = accounts || [];
  const byPlan = PLANS.map((p) => ({
    plan: p.value,
    label: p.label || p.value,
    count: list.filter((a) => a.payment === p.value).length,
  }));
  const known = new Set(PLANS.map((p) => p.value));
  list
    .filter((a) => !known.has(a.payment))
    .forEach((a) => {
      const name = a.payment || "No plan";
      const row = byPlan.find((r) => r.plan === name);
      if (row) row.count += 1;
      else byPlan.push({ plan: name, label: name, count: 1 });
    });
  return {
    total: list.length,
    attention: list.filter((a) => !a.canSignIn).length,
    superAdmins: list.filter((a) => roleAllowed(["Super Admin"], a.role)).length,
    corporate: list.filter((a) => planKind(a.payment) === "corporate").length,
    byPlan,
  };
}

/**
 * Billing cycles that need a Super Admin's attention.
 *
 * "No cycle" is a paid account with nothing to renew: its plan predates plan
 * history, so it never expires. Worth surfacing because it is unbilled access,
 * not because anything is broken.
 *
 * @param {object[]} accounts the admin account list.
 * @param {number} now epoch ms.
 * @returns {{lapsed: object[], expiring: {account: object, daysLeft: number}[],
 *   noCycle: object[]}}
 */
export function cycleStats(accounts, now) {
  const list = accounts || [];
  const paid = new Set(PLANS.filter((p) => p.price > 0).map((p) => p.value));
  const horizon = now + EXPIRING_WITHIN_DAYS * DAY_MS;
  const lapsed = list.filter((a) => a.planCycleLapsed);
  const expiring = list
    .filter((a) => !a.planCycleLapsed && a.planCycleExpiresAt)
    .map((a) => ({ account: a, at: time(a.planCycleExpiresAt) }))
    .filter(({ at }) => at > now && at <= horizon)
    .sort((x, y) => x.at - y.at)
    .map(({ account, at }) => ({ account, daysLeft: Math.ceil((at - now) / DAY_MS) }));
  const noCycle = list.filter((a) => paid.has(a.payment) && !a.planCycleExpiresAt);
  return { lapsed, expiring, noCycle };
}

/**
 * Money: what settled this calendar month, the server's all-time totals, the
 * recurring value of the current plan mix, and the latest checkouts.
 *
 * This month counts only settled checkouts, by when they settled -- the same
 * rule the server's summary uses for "collected", so the two figures agree.
 *
 * @param {object[]} accounts the admin account list, for the recurring figure.
 * @param {{payments: object[], summary: object}|null} data from getPayments.
 * @param {number} now epoch ms.
 */
export function paymentStats(accounts, data, now) {
  const payments = (data && data.payments) || [];
  const summary = (data && data.summary) || {};
  const today = new Date(now);
  const sameMonth = (iso) => {
    const d = new Date(iso);
    return d.getFullYear() === today.getFullYear() && d.getMonth() === today.getMonth();
  };
  const settledThisMonth = payments.filter((p) => p.status === "paid" && sameMonth(p.paidAt || p.createdAt));
  const recurring = revenueOf(accounts);
  return {
    currency: summary.currency || recurring.currency,
    thisMonth: settledThisMonth.reduce((n, p) => n + (Number(p.amount) || 0), 0),
    thisMonthCount: settledThisMonth.length,
    collected: summary.collected || 0,
    paid: summary.paid || 0,
    pendingAmount: summary.pendingAmount || 0,
    pending: summary.pending || 0,
    cancelled: summary.cancelled || 0,
    simulated: summary.simulated || 0,
    monthlyRecurring: recurring.monthly,
    recent: payments
      .map((p) => ({ ...p, when: p.paidAt || p.createdAt }))
      .sort(newestFirst("when"))
      .slice(0, LIST_LIMIT),
  };
}

/**
 * Contact messages still waiting for a reply, and the latest "log in as" entries.
 *
 * "Unanswered" rather than "unread": a message carries no read flag, only the
 * replies sent to it, and a reply is the thing an administrator owes anyway.
 *
 * @param {object[]|null} messages from getContactMessages.
 * @param {object[]|null} logins from listImpersonations.
 */
export function activityStats(messages, logins) {
  const unanswered = (messages || []).filter((m) => !(m.replies || []).length).sort(newestFirst("submittedAt"));
  return {
    unansweredCount: unanswered.length,
    unanswered: unanswered.slice(0, 3),
    logins: (logins || []).slice().sort(newestFirst("at")).slice(0, LIST_LIMIT),
  };
}

/**
 * "3 days ago" / "in 2 hours", in the browser's language.
 *
 * @param {string} iso a timestamp.
 * @param {number} now epoch ms.
 * @returns {string} empty for a missing or unreadable timestamp.
 */
export function relativeTime(iso, now) {
  const at = time(iso);
  if (Number.isNaN(at)) return "";
  const diff = at - now;
  const abs = Math.abs(diff);
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  if (abs < 3600 * 1000) return rtf.format(Math.round(diff / 60000), "minute");
  if (abs < DAY_MS) return rtf.format(Math.round(diff / 3600000), "hour");
  return rtf.format(Math.round(diff / DAY_MS), "day");
}
