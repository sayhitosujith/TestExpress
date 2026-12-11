import { type Locator, type Page } from '@playwright/test';

/**
 * Page object for /colleague/payments.
 *
 * Generated from the recorded suite. Every locator this page
 * needs lives here, so a selector that rots is one edit rather than one
 * per spec that touched the element.
 */
export class ColleaguePaymentsPage {
  readonly page: Page;
  readonly path = "/colleague/payments";

  constructor(page: Page) {
    this.page = page;
  }

  /** Open this page directly, without walking there from another. */
  async goto(baseUrl: string): Promise<void> {
    await this.page.goto(baseUrl + this.path);
  }

}
