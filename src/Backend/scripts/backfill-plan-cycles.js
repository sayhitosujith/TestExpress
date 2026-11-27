// One-time: give every paid account that has no billing cycle a cycle starting
// now, so its Expires column reads three months from today instead of "—".
//
//   node src/Backend/scripts/backfill-plan-cycles.js          # report only
//   node src/Backend/scripts/backfill-plan-cycles.js --apply  # make the change
//
// A cycle is anchored on an account's latest plan_changes row (see
// planCycles.js), and an account whose plan was set at registration or by an
// edit made before plan history existed has no row, so it was exempt. This
// writes one same-plan row for each such account -- the same shape Readmit
// writes -- which starts its cycle at the moment the script runs.
//
// Re-runnable: an account it has already given a row is no longer missing one,
// so a second run finds nothing to do. Dry by default, because --apply writes
// to whatever DATABASE_URL points at, and here that is the shared database.
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });
const { store, registrationKey } = require('../registrationsDb');
const { catalogue } = require('../plansDb');
const planChanges = require('../planChangesDb');
const planCycles = require('../planCycles');

const APPLY = process.argv.includes('--apply');

// Recorded as the changer, so these rows can be told apart from a real plan
// change or a Readmit -- and found again if they ever need undoing.
const CHANGED_BY = 'backfill-plan-cycles';

async function main() {
  if (!store.isConfigured()) {
    throw new Error('No DATABASE_URL set in src/Backend/.env');
  }
  const { plans } = await catalogue();
  const paid = new Set(plans.filter((p) => p.price).map((p) => p.value));
  const withHistory = new Set((await planChanges.history({ limit: 5000 })).map((c) => c.accountKey));
  const users = await store.list({ limit: 5000 });

  const missing = users.filter(
    (u) => paid.has(u.payment) && !withHistory.has(registrationKey(u)),
  );

  const expires = planCycles.cycleExpiry(new Date().toISOString());
  console.log(
    `${missing.length} paid account(s) with no billing cycle` +
      (missing.length ? `; each would expire ${expires}` : '') + ':',
  );
  for (const u of missing) console.log(`  ${u.email || '(no email)'}  [${u.payment}]`);

  if (!APPLY) {
    console.log('\nReport only. Re-run with --apply to write the rows.');
    return;
  }
  for (const u of missing) {
    await planChanges.record({
      accountKey: registrationKey(u),
      accountEmail: u.email || '',
      fromPlan: u.payment,
      toPlan: u.payment,
      changedBy: CHANGED_BY,
    });
  }
  console.log(`\nWrote ${missing.length} row(s).`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
