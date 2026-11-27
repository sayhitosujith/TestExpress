import React, { useEffect, useState } from "react";
import {
  BanknotesIcon,
  CalendarDaysIcon,
  ClockIcon,
  EnvelopeIcon,
  UsersIcon,
} from "@heroicons/react/24/solid";
import { fullName } from "./accountName";
import { money } from "./plans";
import { getPayments } from "./api/payments";
import { getContactMessages } from "./api/contact";
import { getHomePageAnalytics } from "./api/homePageAnalytics";
import { listImpersonations } from "./api/admin";
import {
  EXPIRING_WITHIN_DAYS,
  accountStats,
  activityStats,
  cycleStats,
  paymentStats,
  relativeTime,
} from "./dashboardStats";

/** Days of landing-page traffic the Activity panel summarises. */
const VISIT_DAYS = 7;

/**
 * The feeds the dashboard needs beyond the account list, which the page
 * already holds.
 *
 * Each settles on its own: a dashboard where one failing endpoint blanks all
 * four panels is worse than one panel saying it could not load. Re-read
 * whenever `refreshKey` changes, so the header's Refresh and the
 * auto-refresh cadence cover these figures too instead of leaving them stale
 * beside a fresh table.
 *
 * Each call is started inside a `then` so a missing function (a test's partial
 * mock, say) becomes that feed's error rather than a crash of the page.
 */
function useFeeds(refreshKey) {
  const [feeds, setFeeds] = useState({ loading: true });
  useEffect(() => {
    let live = true;
    const start = (fn) => Promise.resolve().then(fn);
    Promise.allSettled([
      start(() => getPayments({ limit: 500 })),
      start(() => getContactMessages({ limit: 200 })),
      start(() => listImpersonations()),
      start(() => getHomePageAnalytics({ days: VISIT_DAYS })),
    ]).then(([payments, messages, logins, visits]) => {
      if (!live) return;
      const value = (r) => (r.status === "fulfilled" ? r.value : null);
      const error = (r) => (r.status === "rejected" ? (r.reason && r.reason.message) || "Could not load" : null);
      setFeeds({
        loading: false,
        payments: value(payments),
        paymentsError: error(payments),
        messages: value(messages),
        messagesError: error(messages),
        logins: value(logins),
        loginsError: error(logins),
        visits: value(visits),
        visitsError: error(visits),
      });
    });
    return () => {
      live = false;
    };
  }, [refreshKey]);
  return feeds;
}

/** One dashboard card: a titled panel with a way through to the full screen. */
function Panel({ title, icon: Icon, action, onAction, children }) {
  return (
    <section
      aria-label={title}
      className="flex flex-col rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-4 shadow-sm"
    >
      <header className="mb-3 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-gray-700 dark:text-gray-200">
          <Icon className="h-4 w-4 text-green-600 dark:text-green-400" />
          {title}
        </h2>
        {action && (
          <button
            type="button"
            onClick={onAction}
            className="text-xs font-semibold text-green-700 hover:underline dark:text-green-400"
          >
            {action} →
          </button>
        )}
      </header>
      {children}
    </section>
  );
}

/**
 * A headline number. A button when it leads somewhere, so every figure that
 * names a set of accounts opens exactly that set.
 */
function Stat({ label, value, note, tone, onClick }) {
  const body = (
    <>
      <span className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
        {label}
      </span>
      <span className={"mt-1 block text-2xl font-bold tabular-nums " + (tone || "text-gray-900 dark:text-gray-100")}>
        {value}
      </span>
      {note && <span className="mt-0.5 block text-xs text-gray-500 dark:text-gray-400">{note}</span>}
    </>
  );
  const box = "rounded-lg border border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/40 px-3 py-2.5 text-left";
  return onClick ? (
    <button type="button" onClick={onClick} className={box + " transition hover:border-green-300 dark:hover:border-green-700"}>
      {body}
    </button>
  ) : (
    <div className={box}>{body}</div>
  );
}

/** A panel's message for a feed that failed or has nothing in it. */
function Quiet({ children, error }) {
  return (
    <p className={"py-2 text-sm " + (error ? "text-red-700 dark:text-red-400" : "text-gray-500 dark:text-gray-400")}>
      {children}
    </p>
  );
}

/** A compact list row: who, a second line, and something on the right. */
function Row({ title, sub, right, onClick }) {
  const inner = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-gray-900 dark:text-gray-100">{title}</span>
        {sub && <span className="block truncate text-xs text-gray-500 dark:text-gray-400">{sub}</span>}
      </span>
      {right}
    </>
  );
  return (
    <li className="flex items-center gap-3 py-2">
      {onClick ? (
        <button type="button" onClick={onClick} className="flex min-w-0 flex-1 items-center gap-3 text-left hover:underline">
          {inner}
        </button>
      ) : (
        inner
      )}
    </li>
  );
}

const nameOf = (a) => fullName(a) || a.email || "—";

/**
 * The Super Admin page's landing view: the four questions an administrator
 * opens the page to answer -- who is here, whose plan needs attention, what
 * came in, and what happened -- each linking through to the screen that acts
 * on it.
 *
 * Accounts arrive as a prop because the page already holds the list for its
 * table; reading it twice would let the dashboard and the table disagree.
 * Everything else is fetched here, only while the dashboard is showing.
 *
 * @param {object} props
 * @param {object[]} props.accounts the admin account list.
 * @param {boolean} props.loading whether that list is still loading.
 * @param {number|null} props.refreshKey changes whenever the page re-reads its data.
 * @param {string|null} props.busyKey the account an action is running on.
 * @param {(filter: string) => void} props.onShowAccounts opens the table on a rail filter.
 * @param {(text: string) => void} props.onFindAccount opens the table searched for `text`.
 * @param {(account: object) => void} props.onReadmit asks to readmit a lapsed account.
 * @param {() => void} props.onPayments
 * @param {() => void} props.onSubscriptions
 * @param {() => void} props.onContactMessages
 * @param {() => void} props.onLoginHistory
 * @param {() => void} props.onAnalytics
 */
export default function SuperAdminDashboard({
  accounts,
  loading,
  refreshKey,
  busyKey,
  onShowAccounts,
  onFindAccount,
  onReadmit,
  onPayments,
  onSubscriptions,
  onContactMessages,
  onLoginHistory,
  onAnalytics,
}) {
  const feeds = useFeeds(refreshKey);
  // Read once per render rather than ticking: every figure here is "as of the
  // last load", which the header already states.
  const now = Date.now();
  const people = accountStats(accounts);
  const cycles = cycleStats(accounts, now);
  const cash = paymentStats(accounts, feeds.payments, now);
  const activity = activityStats(feeds.messages, feeds.logins);
  const fmt = (n) => money(n, cash.currency);
  const maxPlan = Math.max(1, ...people.byPlan.map((r) => r.count));

  return (
    <div aria-label="Dashboard" role="region" className="grid gap-4 pb-6 lg:grid-cols-2">
      <Panel title="Accounts" icon={UsersIcon} action="All accounts" onAction={() => onShowAccounts("all")}>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label="Total" value={loading ? "…" : people.total} onClick={() => onShowAccounts("all")} />
          <Stat
            label="Can't sign in"
            value={loading ? "…" : people.attention}
            tone={people.attention ? "text-amber-700 dark:text-amber-400" : undefined}
            onClick={() => onShowAccounts("attention")}
          />
          <Stat label="Super Admins" value={loading ? "…" : people.superAdmins} onClick={() => onShowAccounts("role:Super Admin")} />
          <Stat label="Corporate" value={loading ? "…" : people.corporate} onClick={() => onShowAccounts("kind:corporate")} />
        </div>
        <p className="mb-1 mt-4 text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">By plan</p>
        <ul>
          {people.byPlan.map((r) => (
            <li key={r.plan}>
              <button
                type="button"
                onClick={() => onFindAccount(r.plan)}
                title={`Show the ${r.label} accounts`}
                className="flex w-full items-center gap-3 rounded py-1.5 text-left text-sm hover:bg-gray-50 dark:hover:bg-gray-700/40"
              >
                <span className="w-24 flex-shrink-0 truncate font-medium text-gray-700 dark:text-gray-200">{r.label}</span>
                <span className="h-2 flex-1 overflow-hidden rounded bg-gray-100 dark:bg-gray-900">
                  <span className="block h-full rounded bg-green-500" style={{ width: (r.count / maxPlan) * 100 + "%" }} />
                </span>
                <span className="w-6 flex-shrink-0 text-right tabular-nums text-gray-600 dark:text-gray-300">{r.count}</span>
              </button>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel title="Billing cycles" icon={CalendarDaysIcon} action="Subscriptions" onAction={onSubscriptions}>
        <div className="grid grid-cols-3 gap-2">
          <Stat
            label={`Expiring ≤ ${EXPIRING_WITHIN_DAYS}d`}
            value={loading ? "…" : cycles.expiring.length}
            tone={cycles.expiring.length ? "text-amber-700 dark:text-amber-400" : undefined}
          />
          <Stat
            label="Lapsed"
            value={loading ? "…" : cycles.lapsed.length}
            tone={cycles.lapsed.length ? "text-red-700 dark:text-red-400" : undefined}
          />
          <Stat label="No cycle" value={loading ? "…" : cycles.noCycle.length} note="paid, never expires" />
        </div>
        <ul className="mt-3 divide-y divide-gray-100 dark:divide-gray-700">
          {cycles.lapsed.map((a) => (
            <Row
              key={"l" + a.key}
              title={nameOf(a)}
              sub={`${a.payment || "No plan"} · lapsed ${relativeTime(a.planCycleExpiresAt, now)}`}
              right={
                <button
                  type="button"
                  disabled={busyKey === a.key}
                  onClick={() => onReadmit(a)}
                  className="flex-shrink-0 rounded-md border border-green-600 px-2.5 py-1 text-xs font-semibold text-green-700 hover:bg-green-50 disabled:opacity-50 dark:text-green-400 dark:hover:bg-green-900/30"
                >
                  Readmit
                </button>
              }
            />
          ))}
          {cycles.expiring.map(({ account: a, daysLeft }) => (
            <Row
              key={"e" + a.key}
              title={nameOf(a)}
              sub={a.payment || "No plan"}
              onClick={() => onFindAccount(a.email)}
              right={
                <span className="flex-shrink-0 text-xs font-semibold text-amber-700 dark:text-amber-400">
                  {daysLeft === 1 ? "in 1 day" : `in ${daysLeft} days`}
                </span>
              }
            />
          ))}
        </ul>
        {!loading && !cycles.lapsed.length && !cycles.expiring.length && (
          <Quiet>No plan lapses in the next {EXPIRING_WITHIN_DAYS} days.</Quiet>
        )}
      </Panel>

      <Panel title="Revenue & payments" icon={BanknotesIcon} action="All payments" onAction={onPayments}>
        {feeds.paymentsError ? (
          <Quiet error>{feeds.paymentsError}</Quiet>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Stat label="This month" value={feeds.loading ? "…" : fmt(cash.thisMonth)} note={cash.thisMonthCount + " settled"} />
              <Stat label="All time" value={feeds.loading ? "…" : fmt(cash.collected)} note={cash.paid + " settled"} />
              <Stat
                label="Pending"
                value={feeds.loading ? "…" : fmt(cash.pendingAmount)}
                note={cash.pending + " checkouts"}
                tone={cash.pending ? "text-amber-700 dark:text-amber-400" : undefined}
              />
              <Stat label="Recurring / mo" value={fmt(cash.monthlyRecurring)} note="current plan mix" />
            </div>
            {cash.simulated > 0 && (
              <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
                {cash.simulated} settled checkout{cash.simulated === 1 ? " was" : "s were"} simulated — no money moved.
              </p>
            )}
            <ul className="mt-3 divide-y divide-gray-100 dark:divide-gray-700">
              {cash.recent.map((p) => (
                <Row
                  key={p.token || p.email + p.when}
                  title={p.email || "—"}
                  sub={`${p.plan || ""} · ${relativeTime(p.when, now)}`}
                  right={
                    <span className="flex flex-shrink-0 items-center gap-2 text-xs">
                      <span className="tabular-nums font-semibold text-gray-800 dark:text-gray-100">{money(Number(p.amount) || 0, p.currency || cash.currency)}</span>
                      <span
                        className={
                          "rounded-full px-2 py-0.5 font-semibold " +
                          (p.status === "paid"
                            ? "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300"
                            : p.status === "pending"
                              ? "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300"
                              : "bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300")
                        }
                      >
                        {p.status}
                      </span>
                    </span>
                  }
                />
              ))}
            </ul>
            {!feeds.loading && !cash.recent.length && <Quiet>No checkouts yet.</Quiet>}
          </>
        )}
      </Panel>

      <Panel title="Activity" icon={ClockIcon}>
        <div className="grid grid-cols-3 gap-2">
          <Stat
            label="Unanswered"
            value={feeds.loading ? "…" : feeds.messagesError ? "—" : activity.unansweredCount}
            note="contact messages"
            tone={activity.unansweredCount ? "text-amber-700 dark:text-amber-400" : undefined}
            onClick={onContactMessages}
          />
          <Stat
            label={`Visits ${VISIT_DAYS}d`}
            value={feeds.loading ? "…" : feeds.visits ? feeds.visits.visits : "—"}
            note={feeds.visits ? feeds.visits.ctaClicks + " CTA clicks" : "landing page"}
            onClick={onAnalytics}
          />
          <Stat
            label="Log-ins as"
            value={feeds.loading ? "…" : feeds.logins ? feeds.logins.length : "—"}
            note="all time"
            onClick={onLoginHistory}
          />
        </div>

        <div className="mt-3 flex items-center justify-between">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
            <EnvelopeIcon className="h-3.5 w-3.5" /> Waiting for a reply
          </p>
          <button type="button" onClick={onContactMessages} className="text-xs font-semibold text-green-700 hover:underline dark:text-green-400">
            Messages →
          </button>
        </div>
        {feeds.messagesError ? (
          <Quiet error>{feeds.messagesError}</Quiet>
        ) : (
          <ul className="divide-y divide-gray-100 dark:divide-gray-700">
            {activity.unanswered.map((m) => (
              <Row
                key={m.id || m.email + m.submittedAt}
                title={m.subject || m.name || m.email}
                sub={`${m.name || m.email} · ${relativeTime(m.submittedAt, now)}`}
                onClick={onContactMessages}
              />
            ))}
            {!feeds.loading && !activity.unanswered.length && <Quiet>Every message has a reply.</Quiet>}
          </ul>
        )}

        <div className="mt-3 flex items-center justify-between">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
            <ClockIcon className="h-3.5 w-3.5" /> Latest log-ins as another account
          </p>
          <button type="button" onClick={onLoginHistory} className="text-xs font-semibold text-green-700 hover:underline dark:text-green-400">
            Login History →
          </button>
        </div>
        {feeds.loginsError ? (
          <Quiet error>{feeds.loginsError}</Quiet>
        ) : (
          <ul className="divide-y divide-gray-100 dark:divide-gray-700">
            {activity.logins.map((r) => (
              <Row
                key={r.actorKey + ">" + r.targetKey + "@" + r.at}
                title={r.targetEmail || "—"}
                sub={"by " + (r.actorEmail || "—")}
                right={<span className="flex-shrink-0 text-xs text-gray-500 dark:text-gray-400">{relativeTime(r.at, now)}</span>}
              />
            ))}
            {!feeds.loading && !activity.logins.length && <Quiet>Nobody has logged in as another account yet.</Quiet>}
          </ul>
        )}
      </Panel>
    </div>
  );
}
