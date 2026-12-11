import { expect, type Locator, type Page } from '@playwright/test';

/**
 * Page object for /payments.
 *
 * Generated from the recorded suite. Every locator this page
 * needs lives here, so a selector that rots is one edit rather than one
 * per spec that touched the element.
 */
export class PaymentsPage {
  readonly page: Page;
  readonly path = "/payments";
  readonly noPaymentsFoundText: Locator;

  constructor(page: Page) {
    this.page = page;
    this.noPaymentsFoundText = page.locator("div[data-testid='no-payments']");
  }

  /** Assert No payments found contains the expected text (recorded as `div[data-testid='no-payments']`). */
  async expectNoPaymentsFoundText(expectedText: string): Promise<void> {
    await expect(this.noPaymentsFoundText).toContainText(expectedText);
  }
}
