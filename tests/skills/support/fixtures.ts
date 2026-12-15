import { test as base, expect } from '@playwright/test';
import type { Engine } from './engines';
import { FakeBackend } from './fakeBackend';
import { signInAs, type Plan, type Role } from './session';

interface SkillsFixtures {
  /**
   * Signs in as `role` and serves `engines` from a FakeBackend, which it
   * returns so the spec can script the update and read what was sent.
   */
  serve: (role: Role, engines: { engines: Engine[] }, plan?: Plan) => Promise<FakeBackend>;
}

/**
 * The Skills specs' `test`: adds `serve`, and after each test checks that the
 * page sent nothing to /api/online, because the local backend's database is
 * the production one.
 */
export const test = base.extend<SkillsFixtures>({
  serve: async ({ context }, use) => {
    let backend: FakeBackend | undefined;
    await use(async (role, engines, plan) => {
      backend = await new FakeBackend(engines, role === 'Super Admin' ? '{}' : '[]').attach(context);
      await signInAs(context, role, plan);
      return backend;
    });
    if (backend) expect(backend.onlineWrites, 'writes that would have reached the production database').toBe(0);
  },
});

export { expect };
