/**
 * The Super Admin dashboard's figures.
 *
 * Each number on the dashboard is a claim about the business, so each is
 * pinned here against a hand-counted fixture. Uses the shipped plan catalogue
 * (Free 0, Pro 2499/mo, Enterprise 4999/mo, Corporate 14999/mo corporate).
 */
import { accountStats, activityStats, cycleStats, paymentStats, relativeTime } from "./dashboardStats";

const DAY = 24 * 3600 * 1000;
const NOW = new Date(2026, 10, 27, 12, 0, 0).getTime(); // 27 Nov 2026, local time
const at = (days) => new Date(NOW + days * DAY).toISOString();

const ACCOUNTS = [
  { key: "a", email: "a@x.com", payment: "Pro", role: "User", canSignIn: true, planCycleExpiresAt: at(3) },
  { key: "b", email: "b@x.com", payment: "Corporate", role: "User", canSignIn: true, planCycleExpiresAt: at(40) },
  { key: "c", email: "c@x.com", payment: "Enterprise", role: "super admin", canSignIn: true, planCycleExpiresAt: null },
  { key: "d", email: "d@x.com", payment: "Pro", role: "User", canSignIn: false, planCycleExpiresAt: at(-2), planCycleLapsed: true },
  { key: "e", email: "e@x.com", payment: "Free", role: "User", canSignIn: true, planCycleExpiresAt: null },
  { key: "f", email: "f@x.com", payment: "Legacy", role: "User", canSignIn: true, planCycleExpiresAt: at(14) },
];

describe("accountStats", () => {
  const s = accountStats(ACCOUNTS);

  test("counts the headline groups, folding the role the way the gate does", () => {
    expect(s.total).toBe(6);
    expect(s.attention).toBe(1);
    expect(s.superAdmins).toBe(1); // stored as "super admin"
    expect(s.corporate).toBe(1);
  });

  test("lists every catalogue plan, even empty, and a plan it does not know under its own name", () => {
    const count = Object.fromEntries(s.byPlan.map((r) => [r.plan, r.count]));
    expect(count).toEqual({ Free: 1, Pro: 2, Enterprise: 1, Corporate: 1, Legacy: 1 });
    expect(s.byPlan.reduce((n, r) => n + r.count, 0)).toBe(s.total);
  });
});

describe("cycleStats", () => {
  const s = cycleStats(ACCOUNTS, NOW);

  test("lapsed is what the server marked lapsed", () => {
    expect(s.lapsed.map((a) => a.key)).toEqual(["d"]);
  });

  test("expiring is within 14 days, soonest first, inclusive of the 14th day", () => {
    expect(s.expiring.map((e) => [e.account.key, e.daysLeft])).toEqual([
      ["a", 3],
      ["f", 14],
    ]);
  });

  test("no cycle is a paid account with nothing to renew; free accounts are not counted", () => {
    expect(s.noCycle.map((a) => a.key)).toEqual(["c"]);
  });
});

describe("paymentStats", () => {
  const data = {
    summary: { currency: "INR", collected: 9997, paid: 3, pendingAmount: 2499, pending: 1, cancelled: 2, simulated: 1 },
    payments: [
      { token: "1", status: "paid", amount: 2499, paidAt: new Date(2026, 10, 3).toISOString(), createdAt: new Date(2026, 10, 3).toISOString() },
      { token: "2", status: "paid", amount: 4999, paidAt: new Date(2026, 10, 20).toISOString(), createdAt: new Date(2026, 10, 19).toISOString() },
      // Settled last month: all-time, not this month.
      { token: "3", status: "paid", amount: 2499, paidAt: new Date(2026, 9, 30).toISOString(), createdAt: new Date(2026, 9, 30).toISOString() },
      // Pending this month: never counted as collected.
      { token: "4", status: "pending", amount: 2499, paidAt: null, createdAt: new Date(2026, 10, 26).toISOString() },
    ],
  };
  const s = paymentStats(ACCOUNTS, data, NOW);

  test("this month is settled checkouts only, by when they settled", () => {
    expect(s.thisMonth).toBe(2499 + 4999);
    expect(s.thisMonthCount).toBe(2);
  });

  test("all-time figures are the server's summary, unchanged", () => {
    expect(s.collected).toBe(9997);
    expect(s.pending).toBe(1);
    expect(s.cancelled).toBe(2);
    expect(s.simulated).toBe(1);
  });

  test("recurring is the current plan mix per month; unknown plans add nothing", () => {
    // Pro x2 + Enterprise + Corporate + Free; Legacy is not in the catalogue.
    expect(s.monthlyRecurring).toBe(2499 * 2 + 4999 + 14999);
  });

  test("recent is newest first, by settlement or creation", () => {
    expect(s.recent.map((p) => p.token)).toEqual(["4", "2", "1", "3"]);
  });

  test("a failed feed reads as zeroes, not a crash", () => {
    const empty = paymentStats([], null, NOW);
    expect(empty.thisMonth).toBe(0);
    expect(empty.recent).toEqual([]);
  });
});

describe("activityStats", () => {
  test("unanswered means no replies yet, newest first, three shown but all counted", () => {
    const messages = [
      { id: 1, submittedAt: at(-5), replies: [] },
      { id: 2, submittedAt: at(-1) },
      { id: 3, submittedAt: at(-3), replies: [{ message: "hi" }] },
      { id: 4, submittedAt: at(-2), replies: [] },
      { id: 5, submittedAt: at(-4), replies: [] },
    ];
    const s = activityStats(messages, []);
    expect(s.unansweredCount).toBe(4);
    expect(s.unanswered.map((m) => m.id)).toEqual([2, 4, 5]);
  });

  test("login history is newest first and capped", () => {
    const logins = Array.from({ length: 7 }, (_, i) => ({ actorKey: "x", targetKey: "t" + i, at: at(-i) }));
    const s = activityStats(null, logins);
    expect(s.logins).toHaveLength(5);
    expect(s.logins[0].targetKey).toBe("t0");
  });
});

describe("relativeTime", () => {
  test("is empty for a missing timestamp rather than 'NaN days ago'", () => {
    expect(relativeTime(null, NOW)).toBe("");
  });

  test("reads in days past a day, either direction", () => {
    expect(relativeTime(at(3), NOW)).toMatch(/3 days/);
    expect(relativeTime(at(-2), NOW)).toMatch(/2 days/);
  });
});
