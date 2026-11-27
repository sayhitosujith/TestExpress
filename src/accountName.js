/**
 * An account's display name: first and last name, whichever are present.
 *
 * Its own module because the Super Admin page and its dashboard both name
 * accounts, and two copies of "how a name is put together" drift -- one starts
 * trimming, the other does not, and the same person reads differently on two
 * screens. Empty when the account has neither; callers fall back to the email.
 *
 * @param {{firstName?: string, lastName?: string}} a an account record.
 * @returns {string}
 */
export const fullName = (a) => [a.firstName, a.lastName].filter(Boolean).join(" ").trim();
