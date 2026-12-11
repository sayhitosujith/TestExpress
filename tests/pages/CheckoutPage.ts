import { expect, type Locator, type Page } from '@playwright/test';

/**
 * Page object for /checkout.
 *
 * Generated from the recorded suite. Every locator this page
 * needs lives here, so a selector that rots is one edit rather than one
 * per spec that touched the element.
 */
export class CheckoutPage {
  readonly page: Page;
  readonly path = "/checkout";
  readonly cardNumberInput: Locator;
  readonly expiryDateInput: Locator;
  readonly cvvInput: Locator;
  readonly payButton: Locator;
  readonly paymentDidNotGoThroughText: Locator;
  readonly paymentSuccessfulText: Locator;

  constructor(page: Page) {
    this.page = page;
    this.cardNumberInput = page.locator("input[name='cardNumber']");
    this.expiryDateInput = page.locator("input[name='expiryDate']");
    this.cvvInput = page.locator("input[name='cvv']");
    this.payButton = page.locator("button[data-testid='pay-button']");
    this.paymentDidNotGoThroughText = page.locator("div[data-testid='payment-error']");
    this.paymentSuccessfulText = page.locator("div[data-testid='payment-success']");
  }

  /** Fill Card Number (recorded as `input[name='cardNumber']`). */
  async fillCardNumber(value: string): Promise<void> {
    await this.cardNumberInput.fill(value);
  }

  /** Fill Expiry Date (recorded as `input[name='expiryDate']`). */
  async fillExpiryDate(value: string): Promise<void> {
    await this.expiryDateInput.fill(value);
  }

  /** Fill CVV (recorded as `input[name='cvv']`). */
  async fillCvv(value: string): Promise<void> {
    await this.cvvInput.fill(value);
  }

  /** Click Pay (recorded as `button[data-testid='pay-button']`). */
  async clickPay(): Promise<void> {
    await this.payButton.click();
  }

  /** Assert Payment did not go through contains the expected text (recorded as `div[data-testid='payment-error']`). */
  async expectPaymentDidNotGoThroughText(expectedText: string): Promise<void> {
    await expect(this.paymentDidNotGoThroughText).toContainText(expectedText);
  }

  /** Assert Pay is visible (recorded as `button[data-testid='pay-button']`). */
  async expectPayButtonVisible(): Promise<void> {
    await expect(this.payButton).toBeVisible();
  }

  /** Assert Payment successful contains the expected text (recorded as `div[data-testid='payment-success']`). */
  async expectPaymentSuccessfulText(expectedText: string): Promise<void> {
    await expect(this.paymentSuccessfulText).toContainText(expectedText);
  }
}
