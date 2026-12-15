// Who is calling, and may they.
//
// Two middlewares rather than one, because they answer two questions that fail
// differently: `authenticate` answers "is there a caller at all" with 401, and
// `requireRole` answers "is it the right caller" with 403. A client can act on
// that difference -- 401 means sign in again, 403 means signing in again will
// not help -- and collapsing them into one status forces the browser to guess.
//
// The role is read from the DATABASE here, not from the token. See the note at
// the top of sessions.js: a role carried in the token would keep working until
// the token expired, so demoting a Super Admin would not actually demote them
// until tomorrow.
const { verify, tokenFrom } = require('./sessions');
const { findByKey, findByEmail, roleMatches, isPrivilegedRole } = require('./accounts');

/**
 * The codes on a refused session that the browser explains, rather than
 * matching on the sentence, which is the part most likely to be reworded.
 * `account_disabled` stays a 403 (signing in again will not help), but unlike
 * an ordinary 403 it does end the session -- see src/api/authToken.js.
 */
const ACCOUNT_DELETED = 'account_deleted';
const ACCOUNT_DISABLED = 'account_disabled';

/**
 * The account a verified session token speaks for, and the Super Admin behind
 * it when it is an impersonation.
 *
 * The actor is re-read and re-checked on every request for the same reason the
 * account is: an impersonation must stop the moment the admin who opened it is
 * deleted, disabled or demoted, not an hour later when the token expires.
 *
 * @param {{k: string, act?: {k: string}}} payload from sessions.verify.
 * @returns {Promise<{account: object, actor: object|null}|{status: number, error: string}>}
 */
async function resolveSession(payload) {
  const account = await findByKey(payload.k);
  if (!account) {
    return {
      status: 401,
      code: ACCOUNT_DELETED,
      error: 'Your account has been deleted by an administrator. Contact them if you think this is a mistake.',
    };
  }
  if (account.signInDisabled) {
    return {
      status: 403,
      code: ACCOUNT_DISABLED,
      error: 'Your access has been switched off by an administrator. Contact them to have it switched back on.',
    };
  }
  if (!payload.act) return { account, actor: null };

  const actor = await findByKey(payload.act.k);
  // 401 rather than 403: the session itself is over, and the browser's answer
  // to 401 -- drop the token, go back to the admin's own session -- is the
  // right one.
  if (!actor || actor.signInDisabled || !isPrivilegedRole(actor.role)) {
    return { status: 401, error: 'This "log in as" session has ended.' };
  }
  return { account, actor };
}
// API tokens, the other way an account can identify itself — see apiTokensDb.
// Required lazily inside authenticate rather than here: this module is loaded by
// almost every route, and an API token store that needs a database should not be
// a condition of the app booting without one.

/**
 * Establishes `req.account` from the bearer token, or answers 401.
 *
 * Re-reads the account every request. That is a database read per call, which
 * this API already does for everything else it serves, and it buys three things
 * a token claim cannot: a deleted account stops working immediately, a disabled
 * one does too, and a role change takes effect on the next request.
 */
async function authenticate(req, res, next) {
  const token = tokenFrom(req);
  if (!token) {
    res.status(401).json({ error: 'Sign in to do that.' });
    return;
  }

  // An API token identifies an account without a session, which is the point of
  // it: a CI job has no browser to sign in with. Tried before the session
  // token, and only for values carrying the prefix, so an ordinary session is
  // never sent to the token store.
  if (String(token).startsWith(require('./apiTokensDb').PREFIX)) {
    try {
      const held = await require('./apiTokensDb').resolve(token);
      if (!held) {
        res.status(401).json({ error: 'That API token is not valid, or has been revoked.' });
        return;
      }
      const account = await findByEmail(held.ownerEmail);
      if (!account || account.signInDisabled) {
        // The token outlived the account, or the account was disabled. Either
        // way the token stops working immediately rather than at expiry — the
        // same rule the session path follows, and the reason both re-read.
        res.status(403).json({ error: 'The account this token belongs to cannot be used.' });
        return;
      }
      req.account = account;
      // Marked, so a route can tell a machine from a person. Nothing refuses a
      // token yet; the distinction exists for the ones that eventually should.
      req.viaApiToken = held.id;
      next();
      return;
    } catch (err) {
      next(err);
      return;
    }
  }

  const payload = verify(token);
  if (!payload) {
    // Expired and forged are the same answer on purpose -- see verify().
    res.status(401).json({ error: 'Your session has expired. Sign in again.' });
    return;
  }
  try {
    const session = await resolveSession(payload);
    if (session.error) {
      res.status(session.status).json({ error: session.error, ...(session.code ? { code: session.code } : {}) });
      return;
    }
    req.account = session.account;
    // Set only for an impersonation, so `if (req.impersonatedBy)` is the whole
    // test a route needs.
    if (session.actor) req.impersonatedBy = session.actor;
    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Refuses a request made while a Super Admin is logged in as someone else.
 *
 * For the few actions that would outlive the visit or speak for the user in a
 * way they never chose -- minting an API token is the case that matters: it
 * would keep working long after the one-hour impersonation ended. Mount after
 * `authenticate` (directly or via requirePlan).
 */
function refuseWhileImpersonating(req, res, next) {
  if (req.impersonatedBy) {
    res.status(403).json({ error: 'Not available while logged in as another user.' });
    return;
  }
  next();
}

/**
 * Refuses anyone whose established role is not in `roles`.
 *
 * Must be mounted after `authenticate`; without `req.account` it refuses
 * everyone rather than letting the request through, so a route that forgets the
 * first middleware fails closed and is noticed.
 *
 * @param {...string} roles the roles admitted.
 */
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.account) {
      res.status(401).json({ error: 'Sign in to do that.' });
      return;
    }
    if (!roleMatches(roles, req.account.role)) {
      res.status(403).json({
        error: `This needs the ${roles.join(' or ')} role.`,
      });
      return;
    }
    next();
  };
}

/**
 * Establishes `req.account` if a usable token is present, and carries on either
 * way.
 *
 * For a route that is open to everyone but behaves differently for a privileged
 * caller -- /api/auth/register, which anyone may use to sign up and only a Super
 * Admin may use to hand out the Super Admin role.
 */
async function identify(req, res, next) {
  const payload = verify(tokenFrom(req) || '');
  if (!payload) return next();
  try {
    const session = await resolveSession(payload);
    if (!session.error) {
      req.account = session.account;
      if (session.actor) req.impersonatedBy = session.actor;
    }
  } catch (err) {
    // An unreadable database is the next handler's problem to report; this one
    // is only decorating the request.
  }
  next();
}

module.exports = { authenticate, requireRole, identify, refuseWhileImpersonating };
