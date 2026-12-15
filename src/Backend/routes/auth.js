// Sign-in and registration, verified on the server.
//
// This route exists because the check it replaces could not work. Sign-in used
// to read `registeredUsers` out of localStorage and compare the password as a
// plain string in App.js, which meant two things: every password was readable in
// devtools, and the comparison could be skipped altogether by editing
// localStorage to add a Super Admin. Hashing alone would have fixed neither --
// with a client-side check the hash simply becomes the password.
//
// So the authority moves here. The browser sends what was typed, the server
// compares it against a bcrypt hash it alone can read, and answers with a user
// object that has never contained a password or a hash.
//
// /login now also issues a session token, which is what closed the gap this
// comment used to describe as remaining. Before it, a successful sign-in
// answered with a user object and nothing else, so every request afterwards was
// anonymous and the client was simply believed about who it was; the role gate
// on /SuperAdmin hid a screen while /api/admin answered anybody. The token is an
// HMAC the server signs and checks -- see ../sessions.js for what is in it, and
// ../requireRole.js for how a protected route uses it.
const express = require('express');
// Google sign-in. The whole of the trust in it lives in that module — see the
// note at the top of it, and note especially that a decoded token proves
// nothing.
const google = require('../googleAuth');
const { store, registrationKey } = require('../registrationsDb');
const { verifyPassword } = require('../passwords');
const { issue } = require('../sessions');
const { generateAccessKey, accessKeyExpiry, isAccessKeyExpired } = require('../accessKeys');
const { sendAccountAccessKey, sendPlanRenewalReminder } = require('../emailNotify');
const planChanges = require('../planChangesDb');
const planCycles = require('../planCycles');
const { catalogue } = require('../plansDb');
const checkouts = require('../checkoutsDb');
// Registration is public but writes the role, so it needs to know whether the
// caller happens to be a Super Admin. `identify` attaches one if the request
// carries a token and shrugs if it does not.
const { identify, authenticate, refuseWhileImpersonating } = require('../requireRole');
// Account lookups and the what-may-leave-the-server allow-list are shared
// with the Super Admin route -- see the note at the top of ../accounts.
const {
  publicUser,
  normalisedEmail,
  resolveRole,
  isPrivilegedRole,
  findAllByEmail,
  findByEmail,
  findByKey,
  requireConfig,
} = require('../accounts');

const router = express.Router();

/**
 * The account's current paid billing cycle, or null when there is none to
 * enforce -- no plan_changes history to anchor it, or a free plan.
 *
 * @param {object} user a stored registration.
 * @returns {Promise<{plan: object, lastChange: object, expiresAt: string, lapsed: boolean}|null>}
 */
async function paidCycle(user) {
  // Not enforced on a Super Admin -- see isLapseExempt -- so no block and no
  // renewal reminder either.
  if (planCycles.isLapseExempt(user.role)) return null;
  const [lastChange] = await planChanges.history({ limit: 1, accountKey: registrationKey(user) });
  if (!lastChange) return null;
  const { plans } = await catalogue();
  const plan = plans.find((p) => p.value === lastChange.toPlan);
  if (!plan || !plan.price) return null;
  const expiresAt = planCycles.cycleExpiry(lastChange.at);
  return { plan, lastChange, expiresAt, lapsed: planCycles.isCycleLapsed(expiresAt) };
}

const DISABLED_MESSAGE = 'This account has been disabled. Ask an administrator to switch it back on.';

/**
 * Blocks an account whose paid cycle has lapsed.
 *
 * No renewal email: renewal goes through an administrator, so the refusal
 * says so instead of pointing at a self-serve link.
 *
 * @param {object} user a stored registration, password already verified.
 * @param {{plan: object}} cycle from paidCycle, lapsed.
 * @returns {Promise<string>} the refusal to show.
 */
async function refuseLapsed(user, { plan }) {
  if (!user.signInDisabled) await store.upsert({ ...user, signInDisabled: true });
  return `Your ${plan.value} plan has expired. Contact admin for renewal.`;
}

router.post('/login', requireConfig, async (req, res) => {
  const { email, password } = req.body || {};
  try {
    // Checked against every account on this address, not just the first, and
    // sequentially rather than in parallel: bcrypt at cost 12 is deliberately
    // expensive, and firing one per duplicate row at once would turn a repeated
    // login attempt into a way to load the server.
    const candidates = await findAllByEmail(email);
    let user = null;
    for (const candidate of candidates) {
      if (await verifyPassword(password, candidate.passwordHash)) {
        user = candidate;
        break;
      }
    }
    if (!user) {
      // One message for both "no such account" and "wrong password". Telling
      // them apart hands an attacker a way to enumerate who has an account.
      res.status(401).json({ error: 'Invalid credentials' });
      return;
    }
    // Checked AFTER the password, deliberately. Answering "disabled" before
    // verifying would let anyone discover which addresses have accounts by
    // reading which ones say something other than "invalid credentials";
    // reaching this line means the password was already correct, so nothing
    // is revealed that the caller did not already know.
    //
    // Named plainly rather than folded into "invalid credentials": someone
    // whose password is right and who is told it is wrong raises a support
    // ticket, and the honest answer is the one that resolves it.
    //
    // The cycle is resolved before the disabled check because a lapse is
    // itself one of the things that sets signInDisabled (below). Without this,
    // only the first sign-in after a lapse was told the truth; every later one
    // was sent to an administrator who has nothing to switch back on.
    const cycle = await paidCycle(user);
    if (user.signInDisabled) {
      res.status(403).json({ error: cycle && cycle.lapsed ? await refuseLapsed(user, cycle) : DISABLED_MESSAGE });
      return;
    }
    // A temporary access key that was never used in time. Checked after the
    // password for the same reason signInDisabled is: the password already
    // being right means nothing more is revealed by naming why sign-in still
    // refuses it.
    if (isAccessKeyExpired(user.accessKeyExpiresAt)) {
      res.status(403).json({
        error: 'Your access key has expired. Ask an administrator to send a new one.',
      });
      return;
    }
    // A key that worked has done its job -- clearing it here means this check
    // only ever runs once per key, rather than racing the clock on every
    // future sign-in. Awaited so a login response never claims success before
    // the account it describes has actually stopped being time-limited.
    if (user.accessKeyExpiresAt) {
      await store.upsert({ ...user, accessKeyExpiresAt: null });
      user = { ...user, accessKeyExpiresAt: null };
    }

    // A paid plan's billing cycle running out, enforced last and only for an
    // account that has plan_changes history to anchor a cycle to -- one with
    // none (payment set directly at registration, or by an admin edit made
    // before this feature existed) is exempt until its plan next genuinely
    // changes. See planCycles.js for why renewal is manual rather than an
    // auto-charge.
    if (cycle) {
      const { plan, lastChange } = cycle;
      if (cycle.lapsed) {
        res.status(403).json({ error: await refuseLapsed(user, cycle) });
        return;
      }
      // Not lapsed yet, but close -- a heads-up rather than a block. Sent at
      // most once per cycle: `planRenewalReminderSentFor` records which
      // cycle's `at` it was sent for, so a second login inside the same
      // window is silent, and a NEW cycle (a different `at`, after the
      // account renews or changes plan again) is free to remind again.
      if (
        planCycles.isCycleNearExpiry(cycle.expiresAt) &&
        user.planRenewalReminderSentFor !== lastChange.at
      ) {
        let checkoutToken = null;
        try {
          checkoutToken = (await checkouts.open({ email: user.email, plan })).token;
        } catch (err) {
          console.error('[auth] reminder checkout not opened:', err.message);
        }
        if (checkoutToken) {
          const daysLeft = Math.ceil(
            (new Date(cycle.expiresAt).getTime() - Date.now()) / (24 * 3600 * 1000),
          );
          const { sent, reason } = await sendPlanRenewalReminder({
            name: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
            email: user.email,
            plan: plan.value,
            checkoutToken,
            daysLeft,
          });
          if (!sent) console.error('[auth] renewal reminder not sent:', reason);
        }
        await store.upsert({ ...user, planRenewalReminderSentFor: lastChange.at });
        user = { ...user, planRenewalReminderSentFor: lastChange.at };
      }
    }

    // Keyed on the registration key, not the email: the key is the record's
    // identity, and an account whose address is later corrected must not have
    // its session silently point at nothing -- or, worse, at whoever else is
    // sharing that address (findAllByEmail exists because rows can).
    const { token, expiresAt } = issue({
      key: registrationKey(user),
      email: normalisedEmail(user.email),
    });
    res.json({ user: publicUser(user), token, expiresAt });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// A real password, chosen by the account holder, is required before this
// long-lived route lets anyone in with it.
const MIN_PASSWORD_LENGTH = 8;

/**
 * The account an access key belongs to, or null.
 *
 * Same shape as /login's own search -- every candidate on the address is
 * tried, not just the first, for the reason findAllByEmail exists: rows can
 * share an address. `accessKeyExpiresAt` being unset rules out a match
 * against an ordinary chosen password reaching this endpoint by coincidence
 * -- this is specifically for a key an administrator issued, not a second
 * way to try a guessed password.
 *
 * @param {string} email
 * @param {string} key the plaintext access key.
 * @returns {Promise<object|null>}
 */
async function findByAccessKey(email, key) {
  const candidates = await findAllByEmail(email);
  for (const candidate of candidates) {
    if (candidate.accessKeyExpiresAt && (await verifyPassword(key, candidate.passwordHash))) {
      return candidate;
    }
  }
  return null;
}

/**
 * POST /api/auth/verify-access-key  { email, key }
 *
 * What the "verify access key" page calls before it ever shows a password
 * field -- whether this link is real and still good, without changing
 * anything yet. /reset-access-key checks the same two things again rather
 * than trust this call's answer; verifying twice costs one extra bcrypt
 * compare and closes the gap between "was valid when checked" and "still
 * valid when used".
 */
router.post('/verify-access-key', requireConfig, async (req, res) => {
  const { email, key } = req.body || {};
  try {
    const user = await findByAccessKey(email, key);
    if (!user) {
      res.status(401).json({ error: 'This access key is invalid.' });
      return;
    }
    if (isAccessKeyExpired(user.accessKeyExpiresAt)) {
      res.status(401).json({
        error: 'This access key has expired. Ask an administrator to send a new one.',
      });
      return;
    }
    res.json({
      valid: true,
      name: `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/auth/reset-access-key  { email, key, newPassword }
 *
 * What that page's form actually submits: the key proves who is asking, and
 * in the same request it is replaced by a password only this person has ever
 * typed -- an access key is a one-time credential by design (see
 * accessKeys.js), and letting it go on working after this step would leave
 * it as a permanent password nobody chose. Signs the account in immediately
 * afterwards, since proving the key is exactly as much proof of identity as
 * a normal login's password is.
 */
router.post('/reset-access-key', requireConfig, async (req, res) => {
  const { email, key, newPassword } = req.body || {};
  try {
    if (typeof newPassword !== 'string' || newPassword.length < MIN_PASSWORD_LENGTH) {
      res.status(400).json({
        error: `a password of at least ${MIN_PASSWORD_LENGTH} characters is required`,
      });
      return;
    }

    const user = await findByAccessKey(email, key);
    if (!user) {
      res.status(401).json({ error: 'This access key is invalid.' });
      return;
    }
    if (isAccessKeyExpired(user.accessKeyExpiresAt)) {
      res.status(401).json({
        error: 'This access key has expired. Ask an administrator to send a new one.',
      });
      return;
    }

    await store.upsert({ ...user, password: newPassword, accessKeyExpiresAt: null });
    const saved = await findByEmail(user.email);

    if (saved.signInDisabled) {
      // The password change still happened -- only the account is disabled,
      // a separate and pre-existing state this request has no reason to
      // touch. Reported plainly rather than as an error, since nothing here
      // actually failed.
      res.json({
        reset: true,
        signedIn: false,
        error: 'Password set, but this account has been disabled. Ask an administrator to switch it back on.',
      });
      return;
    }

    const { token, expiresAt } = issue({
      key: registrationKey(saved),
      email: normalisedEmail(saved.email),
    });
    res.json({ reset: true, signedIn: true, user: publicUser(saved), token, expiresAt });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * Creates or updates a registration, hashing its password on the way in.
 *
 * The hashing itself is the store's job (see sanitize in registrationsDb.js), so
 * a record pushed by any other path is hashed too. This route exists so the
 * screen can hand over the plaintext exactly once, get back a record that is
 * safe to keep in localStorage, and never hold the password again.
 */
router.post('/register', requireConfig, identify, async (req, res) => {
  let user = req.body || {};
  try {
    if (!normalisedEmail(user.email)) {
      res.status(400).json({ error: 'an email is required' });
      return;
    }
    if (!registrationKey(user)) {
      res.status(400).json({ error: 'a registration must have an id or phoneNumber' });
      return;
    }

    // What is already stored wins over whatever the caller sent about
    // credentials. A caller may supply a NEW plaintext password; it may not
    // dictate the hash.
    //
    // Two things go wrong without this, and neither announces itself:
    //
    //   * a second tab holding the record from before a password change would
    //     send that older hash back with an unrelated edit, silently reverting
    //     the password to the previous one;
    //   * the readable copy would be blanked by any edit that did not include
    //     it — and the browser deliberately does not keep one to send.
    //
    // So the stored hash and the stored readable copy are both carried forward,
    // and only an explicitly typed password displaces them.
    const stored = await findByKey(registrationKey(user));
    if (stored) {
      user = {
        ...user,
        passwordHash: stored.passwordHash,
        password: user.password || stored.password,
        // Carried forward for the same reason as the credential: only the
        // admin endpoint may change it, and a browser holding a record from
        // before it was switched off would otherwise re-enable the account
        // simply by saving an unrelated field.
        signInDisabled: stored.signInDisabled,
      };
    }

    // Refused before anything else about a NEW registration is decided: two
    // rows sharing an email is exactly what findAllByEmail's own comment
    // warns is "a real possibility rather than a theoretical one" -- and it
    // used to be, here, since the only duplicate check was a client-side
    // array that a failed localStorage load (or a second browser) could
    // silently skip. /login already copes with duplicates it finds, but
    // never creating a second one is simpler than every reader having to.
    if (!stored && (await findAllByEmail(user.email)).length) {
      const err = new Error(
        'An account with this email already exists. Sign in instead, or ask an administrator to reset its password.',
      );
      err.status = 409;
      throw err;
    }

    // An administrator adding someone else's account, with no password typed
    // in for them to relay: rather than force one to be invented, the server
    // issues a temporary access key and emails it directly to the new
    // account. `stored` being absent is what tells the two cases apart from
    // an edit -- an administrator correcting their own record already has a
    // password, so this never fires for one.
    let issuedAccessKey = null;
    let issuedAccessKeyExpiresAt = null;
    if (!stored && !user.password && !user.passwordHash && req.account && isPrivilegedRole(req.account.role)) {
      issuedAccessKey = generateAccessKey();
      issuedAccessKeyExpiresAt = accessKeyExpiry();
      user = { ...user, password: issuedAccessKey, accessKeyExpiresAt: issuedAccessKeyExpiresAt };
    }

    if (!user.password && !user.passwordHash) {
      res.status(400).json({ error: 'a password is required' });
      return;
    }

    // The role is decided here rather than taken, because this endpoint is
    // public and the role is the field every authorisation decision in the app
    // reads. Anyone could previously sign themselves up as a Super Admin from
    // the registration form -- not a bypass of the guard on /SuperAdmin, but the
    // front door: the account genuinely held the role. See resolveRole for the
    // four rules, including how the first Super Admin ever gets created.
    user = { ...user, role: await resolveRole({
      requested: user.role,
      stored,
      actor: req.account || null,
    }) };

    const key = await store.upsert(user);
    // Read back rather than echoing the request, so the caller stores what was
    // actually persisted — including the hash the store generated, which is what
    // makes the record re-syncable without the plaintext ever coming back.
    const saved = await findByEmail(user.email);

    if (issuedAccessKey && saved) {
      const { sent, reason } = await sendAccountAccessKey({
        name: `${saved.firstName || ''} ${saved.lastName || ''}`.trim() || saved.email,
        email: saved.email,
        phoneNumber: saved.phoneNumber,
        payment: saved.payment,
        role: saved.role,
        canSignIn: !saved.signInDisabled,
        accessKey: issuedAccessKey,
        accessKeyExpiresAt: issuedAccessKeyExpiresAt,
      });
      if (!sent) console.error('[auth] access key email not sent:', reason);
    }

    res.json({
      key,
      user: publicUser(saved || user),
      // The hash, so the screen can keep the record in localStorage and let
      // dbSync push it without a password field. Safe to hold: it is not a
      // credential this API will accept in place of one — /login only ever
      // compares plaintext against it.
      passwordHash: saved ? saved.passwordHash : undefined,
    });
  } catch (err) {
    // An explicit status wins. resolveRole refuses an escalation with 403, and
    // reporting that as a 500 would read as a server fault rather than as the
    // deliberate answer it is.
    if (err.status) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    const clientError = /required|must have/.test(err.message);
    res.status(clientError ? 400 : 500).json({ error: err.message });
  }
});

// GET /api/auth/google — is Google sign-in available, and under which client id?
//
// Open, and it has to be: the sign-in page asks before anybody is signed in.
// The client id is public by design — it identifies the application to Google
// and is embedded in every button Google renders.
router.get('/google', (req, res) => {
  res.json({ configured: google.isConfigured(), clientId: google.clientId() });
});

// POST /api/auth/google  { credential }
//
// The ID token Google handed the browser, exchanged for a session of ours.
//
// requireConfig is deliberately here as well: an account has to be looked up or
// created, and both need the database. Without it this would verify a token
// perfectly and then fail somewhere less obvious.
router.post('/google', requireConfig, async (req, res) => {
  try {
    const profile = await google.verifyIdToken((req.body || {}).credential);

    // An address can have more than one row (findAllByEmail exists for that
    // reason), so the first is taken rather than assumed unique.
    const existing = (await findAllByEmail(profile.email))[0] || null;

    if (existing && existing.signInDisabled) {
      // Said plainly, as the password path does: someone whose Google account
      // is fine and who is told nothing raises a support ticket instead.
      const cycle = await paidCycle(existing);
      res.status(403).json({ error: cycle && cycle.lapsed ? await refuseLapsed(existing, cycle) : DISABLED_MESSAGE });
      return;
    }

    let user = existing;
    if (!user) {
      // First sign-in: the account is created from the verified profile.
      //
      // No password is set, and that is the point — there is nothing to set one
      // to, and inventing one would be a credential nobody chose. The account
      // signs in through Google until somebody gives it a password, which the
      // Super Admin password control can do.
      //
      // The role and the plan are the floor, not taken from anywhere: this is a
      // public route, and an account that could name its own role or tier on
      // the way in would be the front door standing open.
      const created = {
        id: 'sso-' + profile.sub,
        firstName: profile.givenName || profile.name || '',
        lastName: profile.familyName || '',
        email: profile.email,
        role: 'Tester',
        payment: 'Free',
        // Where this account came from, and what lets the admin table tell an
        // account with no password from one that cannot sign in at all.
        authProvider: 'google',
        profilePicture: profile.picture || '',
      };
      await store.upsert(created);
      user = await findByEmail(profile.email);
      if (!user) throw new Error('The account could not be created');
    }

    const { token, expiresAt } = issue({
      key: registrationKey(user),
      email: normalisedEmail(user.email),
    });
    res.json({ user: publicUser(user), token, expiresAt, created: !existing });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// ---- the signed-in user's own profile ---------------------------------------

/** The fields a person may change about themselves. Everything else is refused. */
const SELF_EDITABLE = ['firstName', 'lastName', 'phoneNumber', 'zipCode', 'profilePicture'];

/** A stored avatar is a downscaled data URL (see src/avatarImage.js); this is generous for one. */
const PICTURE_MAX_CHARS = 400 * 1024;

/**
 * Why a self-service profile change cannot be saved, or null when it can.
 *
 * Validated here rather than trusted from the screen, because this route
 * writes the record every sign-in reads.
 *
 * @param {object} changes the editable fields that were sent.
 * @returns {string|null}
 */
function profileRejection(changes) {
  if ('firstName' in changes && !String(changes.firstName || '').trim()) return 'First name is required.';
  if ('lastName' in changes && !String(changes.lastName || '').trim()) return 'Last name is required.';
  if ('phoneNumber' in changes && !/^[0-9]{10}$/.test(String(changes.phoneNumber || ''))) {
    return 'Phone number must be exactly 10 digits.';
  }
  if ('zipCode' in changes && !String(changes.zipCode || '').trim()) return 'Zip code is required.';
  if ('profilePicture' in changes) {
    const pic = String(changes.profilePicture || '');
    // Empty removes it; a data URL is an upload; an https URL is the photo a
    // Google sign-in supplied, sent back unchanged.
    const ok = !pic || /^data:image\//.test(pic) || /^https:\/\//.test(pic);
    if (!ok) return 'Profile picture must be an image.';
    if (pic.length > PICTURE_MAX_CHARS) return 'That picture is too large. Choose a smaller one.';
  }
  return null;
}

/**
 * GET /api/auth/session: whether this browser's session still stands.
 *
 * The browser asks every so often while someone is signed in. Most screens
 * work from data held in the browser and never call a protected endpoint, so
 * without this a deleted account kept working until its next server call,
 * which might never come. `authenticate` does all the checking; reaching the
 * handler means the session is good.
 */
router.get('/session', requireConfig, authenticate, (req, res) => {
  res.json({ ok: true });
});

/**
 * PATCH /api/auth/me: the signed-in user updates their own profile.
 *
 * Separate from /register, which is public and keyed by whatever the body
 * names: this route can only ever touch the account the session belongs to,
 * and only the SELF_EDITABLE fields. Email (the sign-in identity), role and
 * plan are not editable here; the Super Admin screen and checkout own those.
 *
 * A password change needs the current password, so a browser left signed in
 * cannot be used to take the account over. Refused during "log in as": a Super
 * Admin has their own editor, and must not set someone's password as them.
 */
router.patch('/me', requireConfig, authenticate, refuseWhileImpersonating, async (req, res) => {
  const body = req.body || {};
  const changes = {};
  SELF_EDITABLE.forEach((f) => {
    if (f in body) changes[f] = typeof body[f] === 'string' ? body[f].trim() : body[f];
  });
  try {
    const reason = profileRejection(changes);
    if (reason) {
      res.status(400).json({ error: reason });
      return;
    }

    const stored = req.account;
    const key = registrationKey(stored);

    if (changes.phoneNumber && changes.phoneNumber !== stored.phoneNumber) {
      const others = await store.list({ limit: 5000 });
      if (others.some((u) => u.phoneNumber === changes.phoneNumber && registrationKey(u) !== key)) {
        res.status(409).json({ error: 'That phone number is already registered to another account.' });
        return;
      }
    }

    let password;
    if (body.newPassword) {
      if (String(body.newPassword).length < 6) {
        res.status(400).json({ error: 'The new password must be at least 6 characters.' });
        return;
      }
      // An account with no hash (created through Google) has no current
      // password to prove; the session already says who this is.
      if (stored.passwordHash && !(await verifyPassword(body.currentPassword, stored.passwordHash))) {
        res.status(403).json({ error: 'Your current password is not correct.' });
        return;
      }
      password = String(body.newPassword);
    }

    // The key must not move. An account keyed by its phone number (no id)
    // would otherwise become a second account the moment the number changed,
    // so it is pinned to its current key as its id first.
    const next = {
      ...stored,
      ...changes,
      ...(stored.id ? {} : { id: key }),
      // A typed password wins over the stored hash in the sanitizer (see
      // hashRegistrationPassword), which re-hashes it.
      ...(password ? { password } : {}),
    };
    await store.upsert(next);
    const saved = await findByKey(key);
    res.json({ user: publicUser(saved || next) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
