import { expect, type Locator, type Page } from '@playwright/test';

/**
 * Page object for /dashboard.
 *
 * Generated from the recorded suite. Every locator this page
 * needs lives here, so a selector that rots is one edit rather than one
 * per spec that touched the element.
 */
export class DashboardPage {
  readonly page: Page;
  readonly path = "/dashboard";
  readonly logoutText: Locator;
  readonly userNavigationText: Locator;

  constructor(page: Page) {
    this.page = page;
    this.logoutText = page.locator("[aria-label=\"Logout\"]");
    this.userNavigationText = page.locator("nav[aria-label='User navigation']");
  }

  /** Assert Logout is visible (recorded as `[aria-label="Logout"]`). */
  async expectLogoutVisible(): Promise<void> {
    await expect(this.logoutText).toBeVisible();
  }

  /** Assert UserNavigation is visible (recorded as `nav[aria-label='User navigation']`). */
  async expectUserNavigationVisible(): Promise<void> {
    await expect(this.userNavigationText).toBeVisible();
  }
}
