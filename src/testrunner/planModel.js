// A test plan's data rules: its lifecycle status, its shareable link, and its
// cycles. Pure functions over plan records, so the list, the detail page, the
// execution screen and the dashboard figures all read a plan the same way.

/** A plan's lifecycle, in the order the status tabs list it. */
export const PLAN_STATUSES = ["Draft", "Active", "Completed", "Archived"];
export const STATUS_COLOR = { Draft: "var(--tr-dim)", Active: "var(--tr-info)", Completed: "var(--tr-pass)", Archived: "var(--tr-dim)" };

/** A plan's status. Plans saved before statuses existed were in use, so they read as Active. */
export const statusOf = (plan) => (PLAN_STATUSES.includes(plan.status) ? plan.status : "Active");

/** The link that opens a plan for anyone signed in (see linkedPlanId in TestRunner.jsx). */
export const planLink = (plan) => `${window.location.origin}/TestRunner?plan=${encodeURIComponent(plan.id)}`;

/**
 * Copies a plan's link. Clipboard access can be refused (an http origin, a
 * blocked permission), so the fallback shows the link to copy by hand rather
 * than failing silently. Answers whether it reached the clipboard.
 */
export async function copyPlanLink(plan) {
  const link = planLink(plan);
  try {
    await navigator.clipboard.writeText(link);
    return true;
  } catch {
    window.prompt("Copy this link to the plan:", link);
    return false;
  }
}

/**
 * A plan's cycles, oldest first. A cycle is one round of executing the plan
 * (the release candidate, then the retest) with its own manual verdicts, so a
 * case can fail in Cycle 1 and pass in Cycle 2 without either result being lost.
 *
 * Plans saved before cycles existed kept one `manualResults` map; it reads as
 * Cycle 1 so those verdicts carry over. It is converted for real on the plan's
 * next cycle change, never by reading.
 *
 * @param {object} plan
 * @returns {{id: string, name: string, createdAt: number, createdBy: string|null, results: object}[]}
 */
export function cyclesOf(plan) {
  if (Array.isArray(plan && plan.cycles)) return plan.cycles;
  const legacy = plan && plan.manualResults;
  if (!legacy || !Object.keys(legacy).length) return [];
  return [{ id: `cycle-${plan.id}-1`, name: "Cycle 1", createdAt: plan.createdAt || 0, createdBy: null, results: legacy }];
}

/** The newest cycle, or null. It is the one the plan card's progress and Execute manually use. */
export const latestCycle = (plan) => cyclesOf(plan).slice(-1)[0] || null;

/** The manual verdicts that count for a plan right now: its newest cycle's. */
export const currentResults = (plan) => (latestCycle(plan) || { results: {} }).results || {};

// Writes cycles back and drops the pre-cycle map, which cyclesOf has already folded in.
const withCycles = (plan, cycles, now) => {
  const { manualResults, ...rest } = plan;
  return { ...rest, cycles, updatedAt: now };
};

/** The default name for a plan's next cycle. */
export const nextCycleName = (plan) => `Cycle ${cyclesOf(plan).length + 1}`;

/**
 * The plan with a new, empty cycle appended, and that cycle.
 *
 * @returns {{plan: object, cycle: object}}
 */
export function startCycle(plan, name, createdBy, now = Date.now()) {
  const cycle = { id: `cycle-${now}`, name: String(name || "").trim() || nextCycleName(plan), createdAt: now, createdBy: createdBy || null, results: {} };
  return { plan: withCycles(plan, [...cyclesOf(plan), cycle], now), cycle };
}

/** The plan with a verdict recorded in one cycle, stamped with who and when; null clears it. */
export function recordInCycle(plan, cycleId, caseId, result, by, now = Date.now()) {
  const cycles = cyclesOf(plan).map((c) => {
    if (c.id !== cycleId) return c;
    const results = { ...c.results };
    if (result) results[caseId] = { ...result, at: now, by: by || null };
    else delete results[caseId];
    return { ...c, results };
  });
  return withCycles(plan, cycles, now);
}

/** The plan without one cycle. */
export const removeCycle = (plan, cycleId, now = Date.now()) =>
  withCycles(
    plan,
    cyclesOf(plan).filter((c) => c.id !== cycleId),
    now,
  );

/**
 * How far a cycle has got through the plan's manual cases. A verdict for a
 * case since removed from the plan is not counted.
 *
 * @returns {{total: number, passed: number, failed: number, blocked: number, untested: number}}
 */
export function cycleCounts(cycle, manualCases) {
  const counts = { total: manualCases.length, passed: 0, failed: 0, blocked: 0, untested: 0 };
  manualCases.forEach((c) => {
    const status = cycle.results[c.id] && cycle.results[c.id].status;
    if (status === "passed" || status === "failed" || status === "blocked") counts[status] += 1;
    else counts.untested += 1;
  });
  return counts;
}

const keyNumber = (plan) => Number(String(plan.key || "").replace(/^TP-/, "")) || 0;

/** The next free plan key, TP-1, TP-2…, never reusing a deleted plan's. */
export const nextPlanKey = (plans) => `TP-${Math.max(0, ...plans.map(keyNumber)) + 1}`;

/**
 * The plans with `caseIds` added to one of them, or to a new Draft plan named
 * `newName` when `planId` is null. Cases already in the plan are not added
 * twice. The plan resolves each case to its automated test when it runs (see
 * planTests), so only the case ids are stored.
 *
 * @param {object[]} plans every saved plan.
 * @param {string|null} planId the plan to add to; null to create one.
 * @param {string[]} caseIds the test cases to add.
 * @param {{newName?: string, now?: number}} [opts]
 * @returns {{plans: object[], plan: object, added: number}}
 */
export function addCasesToPlan(plans, planId, caseIds, { newName = "", now = Date.now() } = {}) {
  const base = planId
    ? plans.find((p) => p.id === planId)
    : { id: `plan-${now}`, key: nextPlanKey(plans), name: newName, description: "", version: "", sprint: "", status: "Draft", testIds: [], tags: [], caseIds: [], createdAt: now };
  const have = new Set(base.caseIds || []);
  const fresh = caseIds.filter((id) => !have.has(id));
  const plan = { ...base, caseIds: [...(base.caseIds || []), ...fresh], updatedAt: now };
  return { plans: planId ? plans.map((p) => (p.id === planId ? plan : p)) : [...plans, plan], plan, added: fresh.length };
}
