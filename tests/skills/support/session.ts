import type { BrowserContext } from '@playwright/test';

export type Role = 'Super Admin' | 'Tester';
export type Plan = 'Free' | 'Pro' | 'Enterprise';

/**
 * Signs the context in as `role` the way the app remembers a sign-in, in
 * localStorage, so a spec starts on the page it is about rather than on the
 * login form. The token is never checked: every API call goes to the
 * FakeBackend.
 *
 * @param plan the Tester's plan, which decides the kinds of test they may
 *   create (a Super Admin may use everything). Enterprise allows them all.
 */
export async function signInAs(context: BrowserContext, role: Role, plan: Plan = 'Enterprise'): Promise<void> {
  const user = role === 'Super Admin'
    ? { name: 'super admin', email: 'superadmin@example.com', role }
    : { name: 'tester', email: 'tester@example.com', role, payment: plan };
  await context.addInitScript((u) => {
    localStorage.setItem('user', JSON.stringify(u));
    localStorage.setItem('authToken', 'test-token');
    localStorage.setItem('isLoggedIn', 'true');
  }, user);
}
