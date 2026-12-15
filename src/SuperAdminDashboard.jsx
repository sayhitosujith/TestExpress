import React, { useEffect, useState } from "react";
import {
  ArrowRightIcon,
  ArrowTrendingUpIcon,
  BanknotesIcon,
  CalendarDaysIcon,
  ClockIcon,
  EnvelopeIcon,
  ExclamationTriangleIcon,
  UsersIcon,
} from "@heroicons/react/24/solid";
import { fullName } from "./accountName";
import { money } from "./plans";
import { getPayments } from "./api/payments";
import { getContactMessages } from "./api/contact";
import { getHomePageAnalytics } from "./api/homePageAnalytics";
import { listImpersonations } from "./api/admin";
import EngineUpdatesAlert from "./EngineUpdatesAlert";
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

/** A card that titles a section and offers a way through to the full screen. */
function Panel({ title, subtitle, icon: Icon, action, onAction, children }) {
  return (
    <section
      aria-label={title}
      className="flex flex-col overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-800"
    >
      <header className="flex items-start justify-between gap-3 border-b border-gray-100 px-5 py-4 dark:border-gray-700">
        <div className="flex min-w-0 items-start gap-3">
          <span className="mt-0.5 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-green-50 text-green-700 dark:bg-green-900/30 dark:text-green-400">
            <Icon className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">{title}</h2>
            {subtitle && <p className="text-xs text-gray-500 dark:text-gray-400">{subtitle}</p>}
          </div>
        </div>
        {action && <LinkButton onClick={onAction}>{action}</LinkButton>}
      </header>
      <div className="flex flex-1 flex-col px-5 py-4">{children}</div>
    </section>
  );
}

/** The quiet "go to the full screen" link used in panel and section headers. */
function LinkButton({ onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex flex-shrink-0 items-center gap-1 rounded-md px-2 py-1 text-sm font-medium text-green-700 hover:bg-green-50 dark:text-green-400 dark:hover:bg-green-900/30"
    >
      {children}
      <ArrowRightIcon className="h-3.5 w-3.5" />
    </button>
  );
}

/**
 * A headline figure across the top of the dashboard. A button when it leads
 * somewhere, so every number that names a set opens exactly that set.
 */
function Kpi({ label, value, footnote, icon: Icon, tone = "neutral", onClick }) {
  const chip = {
    neutral: "bg-green-50 text-green-700 dark:bg-green-900/30 dark:text-green-400",
    warn: "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400",
  }[tone];
  const body = (
    <>
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-medium text-gray-500 dark:text-gray-400">{label}</span>
        <span className={"flex h-9 w-9 items-center justify-center rounded-lg " + chip}>
          <Icon className="h-5 w-5" />
        </span>
      </div>
      <div
        className={
          "mt-2 text-3xl font-semibold tracking-tight tabular-nums " +
          (tone === "warn" ? "text-amber-700 dark:text-amber-400" : "text-gray-900 dark:text-gray-100")
        }
      >
        {value}
      </div>
      {footnote && <div className="mt-1 truncate text-xs text-gray-500 dark:text-gray-400">{footnote}</div>}
    </>
  );
  const box =
    "rounded-xl border border-gray-200 bg-white p-5 text-left shadow-sm dark:border-gray-700 dark:bg-gray-800";
  return onClick ? (
    <button type="button" onClick={onClick} className={box + " transition hover:border-green-400 hover:shadow dark:hover:border-green-700"}>
      {body}
    </button>
  ) : (
    <div className={box}>{body}</div>
  );
}

/**
 * A row of figures inside a panel, ruled into equal cells. Each cell is a
 * button when it leads somewhere.
 */
function StatStrip({ items }) {
  return (
    <div
      className="grid divide-x divide-gray-100 overflow-hidden rounded-lg border border-gray-100 dark:divide-gray-700 dark:border-gray-700"
      style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
    >
      {items.map(({ label, value, note, tone, onClick }) => {
        const body = (
          <>
            <span className="block truncate text-xs font-medium text-gray-500 dark:text-gray-400">{label}</span>
            <span
              className={
                "mt-1 block text-xl font-semibold tabular-nums " +
                (tone === "warn"
                  ? "text-amber-700 dark:text-amber-400"
                  : tone === "bad"
                    ? "text-red-700 dark:text-red-400"
                    : "text-gray-900 dark:text-gray-100")
              }
            >
              {value}
            </span>
            {note && <span className="block truncate text-xs text-gray-400 dark:text-gray-500">{note}</span>}
          </>
        );
        const cell = "px-4 py-3 text-left";
        return onClick ? (
          <button key={label} type="button" onClick={onClick} className={cell + " transition hover:bg-gray-50 dark:hover:bg-gray-700/40"}>
            {body}
          </button>
        ) : (
          <div key={label} className={cell}>
            {body}
          </div>
        );
      })}
    </div>
  );
}

/** A small heading for a list inside a panel. */
function ListHeading({ icon: Icon, children, action, onAction }) {
  return (
    <div className="mb-1 mt-5 flex items-center justify-between">
      <p className="flex items-center gap-1.5 text-xs font-semibold text-gray-500 dark:text-gray-400">
        <Icon className="h-3.5 w-3.5" /> {children}
      </p>
      {action && <LinkButton onClick={onAction}>{action}</LinkButton>}
    </div>
  );
}

/** A panel's message for a feed that failed or has nothing in it. */
function Quiet({ children, error }) {
  return (
    <p className={"py-3 text-sm " + (error ? "text-red-700 dark:text-red-400" : "text-gray-500 dark:text-gray-400")}>
      {children}
    </p>
  );
}

/** Initials for a name or an email, for the round marker at the start of a row. */
const initialsOf = (text) => {
  const s = String(text || "?").split("@")[0];
  const parts = s.split(/[\s._-]+/).filter(Boolean);
  return ((parts[0] || "?")[0] + (parts[1] ? parts[1][0] : "")).toUpperCase();
};

/** A list row: an initials marker, who, a second line, and something on the right. */
function Row({ title, sub, right, onClick }) {
  const inner = (
    <>
      <span
        aria-hidden="true"
        className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-gray-100 text-[11px] font-semibold text-gray-600 dark:bg-gray-700 dark:text-gray-300"
      >
        {initialsOf(title)}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-gray-900 dark:text-gray-100">{title}</span>
        {sub && <span className="block truncate text-xs text-gray-500 dark:text-gray-400">{sub}</span>}
      </span>
    </>
  );
  return (
    <li className="flex items-center gap-3 py-2.5">
      {onClick ? (
        <button type="button" onClick={onClick} className="-mx-2 flex min-w-0 flex-1 items-center gap-3 rounded-md px-2 py-1 text-left hover:bg-gray-50 dark:hover:bg-gray-700/40">
          {inner}
        </button>
      ) : (
        inner
      )}
      {right}
    </li>
  );
}

/** A status label: paid, pending, or anything else. */
function Badge({ status }) {
  const cls =
    status === "paid"
      ? "bg-green-50 text-green-700 ring-green-600/20 dark:bg-green-900/30 dark:text-green-300 dark:ring-green-500/30"
      : status === "pending"
        ? "bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-900/30 dark:text-amber-300 dark:ring-amber-500/30"
        : "bg-gray-50 text-gray-600 ring-gray-500/20 dark:bg-gray-700 dark:text-gray-300 dark:ring-gray-500/30";
  return (
    <span className={"inline-flex rounded-full px-2 py-0.5 text-xs font-medium capitalize ring-1 ring-inset " + cls}>
      {status}
    </span>
  );
}

const nameOf = (a) => fullName(a) || a.email || "—";
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

/**
 * The Super Admin page's landing view: the four questions an administrator
 * opens the page to answer -- who is here, whose plan needs attention, what
 * came in, and what happened -- each linking through to the screen that acts
 * on it. The headline row answers each in one number; the panels below give
 * the detail.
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
 * @param {() => void} props.onEngineUpdates opens Settings → Skills from the engine update notice.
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
  onEngineUpdates,
}) {
  const feeds = useFeeds(refreshKey);
  // Read once per render rather than ticking: every figure here is "as of the
  // last load", which the header states.
  const now = Date.now();
  const people = accountStats(accounts);
  const cycles = cycleStats(accounts, now);
  const cash = paymentStats(accounts, feeds.payments, now);
  const activity = activityStats(feeds.messages, feeds.logins);
  const fmt = (n) => money(n, cash.currency);
  const maxPlan = Math.max(1, ...people.byPlan.map((r) => r.count));
  const waiting = loading ? "…" : null;
  const attention = people.attention + cycles.lapsed.length;

  return (
    <div aria-label="Dashboard" role="region" className="space-y-5 pb-8">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-gray-900 dark:text-gray-100">Overview</h2>
          <p className="text-sm text-gray-500 dark:text-gray-400">Accounts, billing, revenue and activity across the app.</p>
        </div>
        {refreshKey && (
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Updated {new Date(refreshKey).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
          </p>
        )}
      </div>

      <EngineUpdatesAlert onReview={onEngineUpdates} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          label="Total accounts"
          icon={UsersIcon}
          value={waiting || people.total}
          footnote={`${plural(people.superAdmins, "Super Admin")} · ${people.corporate} corporate`}
          onClick={() => onShowAccounts("all")}
        />
        <Kpi
          label="Revenue this month"
          icon={BanknotesIcon}
          value={feeds.loading ? "…" : feeds.paymentsError ? "—" : fmt(cash.thisMonth)}
          footnote={feeds.paymentsError ? "Payments could not load" : `${plural(cash.thisMonthCount, "payment")} · ${fmt(cash.collected)} all time`}
          onClick={onPayments}
        />
        <Kpi
          label="Recurring revenue"
          icon={ArrowTrendingUpIcon}
          value={waiting || fmt(cash.monthlyRecurring)}
          footnote="per month, from the current plan mix"
          onClick={onSubscriptions}
        />
        <Kpi
          label="Needs attention"
          icon={ExclamationTriangleIcon}
          tone={attention ? "warn" : "neutral"}
          value={waiting || attention}
          footnote={`${people.attention} can't sign in · ${cycles.lapsed.length} lapsed`}
          onClick={() => onShowAccounts("attention")}
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel
          title="Accounts by plan"
          subtitle={loading ? "Loading…" : `${plural(people.total, "account")} across ${people.byPlan.length} plans`}
          icon={UsersIcon}
          action="All accounts"
          onAction={() => onShowAccounts("all")}
        >
          <ul className="space-y-1">
            {people.byPlan.map((r) => (
              <li key={r.plan}>
                <button
                  type="button"
                  onClick={() => onFindAccount(r.plan)}
                  title={`Show the ${r.label} accounts`}
                  className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-4 rounded-md px-2 py-2 text-left text-sm hover:bg-gray-50 dark:hover:bg-gray-700/40"
                >
                  <span className="w-24 flex-shrink-0 truncate font-medium text-gray-700 dark:text-gray-200">{r.label}</span>
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-900">
                    <span className="block h-full rounded-full bg-green-500" style={{ width: (r.count / maxPlan) * 100 + "%" }} />
                  </span>
                  <span className="w-8 flex-shrink-0 text-right font-semibold tabular-nums text-gray-900 dark:text-gray-100">{r.count}</span>
                  <span className="w-10 flex-shrink-0 text-right text-xs tabular-nums text-gray-500 dark:text-gray-400">
                    {people.total ? Math.round((r.count / people.total) * 100) : 0}%
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel
          title="Billing cycles"
          subtitle={`Plans lapsing in the next ${EXPIRING_WITHIN_DAYS} days, and those already lapsed`}
          icon={CalendarDaysIcon}
          action="Subscriptions"
          onAction={onSubscriptions}
        >
          <StatStrip
            items={[
              { label: `Expiring ≤ ${EXPIRING_WITHIN_DAYS}d`, value: waiting || cycles.expiring.length, tone: cycles.expiring.length ? "warn" : undefined },
              { label: "Lapsed", value: waiting || cycles.lapsed.length, tone: cycles.lapsed.length ? "bad" : undefined },
              { label: "No cycle", value: waiting || cycles.noCycle.length, note: "paid, never expires" },
            ]}
          />
          <ul className="mt-2 divide-y divide-gray-100 dark:divide-gray-700">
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
                    className="flex-shrink-0 rounded-md bg-green-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-green-700 disabled:opacity-50"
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

        <Panel
          title="Revenue & payments"
          subtitle="Latest checkouts and what is still outstanding"
          icon={BanknotesIcon}
          action="All payments"
          onAction={onPayments}
        >
          {feeds.paymentsError ? (
            <Quiet error>{feeds.paymentsError}</Quiet>
          ) : (
            <>
              <StatStrip
                items={[
                  { label: "All time", value: feeds.loading ? "…" : fmt(cash.collected), note: `${cash.paid} settled` },
                  {
                    label: "Pending",
                    value: feeds.loading ? "…" : fmt(cash.pendingAmount),
                    note: plural(cash.pending, "checkout"),
                    tone: cash.pending ? "warn" : undefined,
                  },
                ]}
              />
              {cash.simulated > 0 && (
                <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
                  {cash.simulated} settled checkout{cash.simulated === 1 ? " was" : "s were"} simulated, so no money moved.
                </p>
              )}
              <ul className="mt-2 divide-y divide-gray-100 dark:divide-gray-700">
                {cash.recent.map((p) => (
                  <Row
                    key={p.token || p.email + p.when}
                    title={p.email || "—"}
                    sub={`${p.plan || "No plan"} · ${relativeTime(p.when, now)}`}
                    right={
                      <span className="flex flex-shrink-0 items-center gap-3">
                        <span className="text-sm font-semibold tabular-nums text-gray-900 dark:text-gray-100">
                          {money(Number(p.amount) || 0, p.currency || cash.currency)}
                        </span>
                        <Badge status={p.status} />
                      </span>
                    }
                  />
                ))}
              </ul>
              {!feeds.loading && !cash.recent.length && <Quiet>No checkouts yet.</Quiet>}
            </>
          )}
        </Panel>

        <Panel title="Activity" subtitle="Messages, site traffic and log-ins as other accounts" icon={ClockIcon}>
          <StatStrip
            items={[
              {
                label: "Unanswered",
                value: feeds.loading ? "…" : feeds.messagesError ? "—" : activity.unansweredCount,
                note: "contact messages",
                tone: activity.unansweredCount ? "warn" : undefined,
                onClick: onContactMessages,
              },
              {
                label: `Visits ${VISIT_DAYS}d`,
                value: feeds.loading ? "…" : feeds.visits ? feeds.visits.visits : "—",
                note: feeds.visits ? `${feeds.visits.ctaClicks} CTA clicks` : "landing page",
                onClick: onAnalytics,
              },
              {
                label: "Log-ins as",
                value: feeds.loading ? "…" : feeds.logins ? feeds.logins.length : "—",
                note: "all time",
                onClick: onLoginHistory,
              },
            ]}
          />

          <ListHeading icon={EnvelopeIcon} action="Messages" onAction={onContactMessages}>
            Waiting for a reply
          </ListHeading>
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

          <ListHeading icon={ClockIcon} action="Login History" onAction={onLoginHistory}>
            Latest log-ins as another account
          </ListHeading>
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
    </div>
  );
}
