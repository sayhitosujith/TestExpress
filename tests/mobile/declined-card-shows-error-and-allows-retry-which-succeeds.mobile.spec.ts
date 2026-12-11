import { expect, test } from '@mobilewright/test';
import type { Locator, Screen } from 'mobilewright';

// Generated from the in-browser recording "Declined card shows error and allows retry which succeeds".
// Owner: sujith reddy — sayhitosujith@gmail.com
// Screen objects hold every locator; this spec holds none.
// Needs: npm i -D mobilewright @mobilewright/test   (Node 22.12 or later)
// and the mobilewright.config.ts TestExpress exports beside it in tests/mobile.
// Point it at another build or device without editing this file:
//   APP_ID=com.example.staging DEVICE_ID=emulator-5556 npx mobilewright test declined-card-shows-error-and-allows-retry-which-succeeds.mobile.spec.ts
//   npx mobilewright test declined-card-shows-error-and-allows-retry-which-succeeds.mobile.spec.ts --grep @payment
const APP = process.env.APP_ID ?? "com.careadhd.patient_app.dev";

test.use({
  platform: "android",
  bundleId: APP,
  ...(process.env.DEVICE_ID ? { deviceId: process.env.DEVICE_ID } : {}),
});

/**
 * Screen object for /launch.
 *
 * Generated from the recording "Declined card shows error and allows retry which succeeds". Every locator this screen
 * needs lives here, so a native id that changes is one edit.
 */
export class LaunchScreen {
  readonly screen: Screen;
  readonly startNowButton: Locator;

  constructor(screen: Screen) {
    this.screen = screen;
    // fallbacks: text=Start Now  |  type=android.widget.Button && text=Start Now  |  type=android.widget.Button >> nth=0
    this.startNowButton = screen.getByLabel("Start Now", { exact: true });
  }

  /** Click Start Now (recorded as `label=Start Now`). */
  async clickStartNow(): Promise<void> {
    await this.startNowButton.tap();
  }
}

/**
 * Screen object for /checkout.
 *
 * Generated from the recording "Declined card shows error and allows retry which succeeds". Every locator this screen
 * needs lives here, so a native id that changes is one edit.
 */
export class CheckoutScreen {
  readonly screen: Screen;
  readonly cardNumberInput: Locator;
  readonly expiryInput: Locator;
  readonly cvvInput: Locator;
  readonly payButton: Locator;
  readonly paymentDeclinedText: Locator;

  constructor(screen: Screen) {
    this.screen = screen;
    this.cardNumberInput = screen.getByLabel("Card Number", { exact: true });
    this.expiryInput = screen.getByLabel("Expiry", { exact: true });
    this.cvvInput = screen.getByLabel("CVV", { exact: true });
    this.payButton = screen.getByLabel("Pay", { exact: true }).and(screen.getByType("Button"));
    this.paymentDeclinedText = screen.getByText("Payment declined", { exact: true });
  }

  /** Fill Card Number (recorded as `label=Card Number`). */
  async fillCardNumber(value: string): Promise<void> {
    await this.cardNumberInput.fill(value);
  }

  /** Fill Expiry (recorded as `label=Expiry`). */
  async fillExpiry(value: string): Promise<void> {
    await this.expiryInput.fill(value);
  }

  /** Fill CVV (recorded as `label=CVV`). */
  async fillCvv(value: string): Promise<void> {
    await this.cvvInput.fill(value);
  }

  /** Click Pay (recorded as `label=Pay && type=Button`). */
  async clickPay(): Promise<void> {
    await this.payButton.tap();
  }

  /** Assert Payment declined contains the expected text (recorded as `text=Payment declined`). */
  async expectPaymentDeclinedText(expectedText: string): Promise<void> {
    await expect(this.paymentDeclinedText).toContainText(expectedText);
  }

  /** Assert Pay is visible (recorded as `label=Pay && type=Button`). */
  async expectPayButtonVisible(): Promise<void> {
    await expect(this.payButton).toBeVisible();
  }
}

/**
 * Screen object for /confirmation.
 *
 * Generated from the recording "Declined card shows error and allows retry which succeeds". Every locator this screen
 * needs lives here, so a native id that changes is one edit.
 */
export class ConfirmationScreen {
  readonly screen: Screen;
  readonly paymentSuccessfulText: Locator;

  constructor(screen: Screen) {
    this.screen = screen;
    this.paymentSuccessfulText = screen.getByText("Payment successful", { exact: true });
  }

  /** Assert Payment successful contains the expected text (recorded as `text=Payment successful`). */
  async expectPaymentSuccessfulText(expectedText: string): Promise<void> {
    await expect(this.paymentSuccessfulText).toContainText(expectedText);
  }
}

test("Declined card shows error and allows retry which succeeds @payment @checkout @smoke", async ({ screen }) => {
  const launchScreen = new LaunchScreen(screen);
  const checkoutScreen = new CheckoutScreen(screen);
  const confirmationScreen = new ConfirmationScreen(screen);

  await launchScreen.clickStartNow();
  await checkoutScreen.fillCardNumber("4000000000000002");
  await checkoutScreen.fillExpiry("12/30");
  await checkoutScreen.fillCvv("123");
  await checkoutScreen.clickPay();
  await new Promise((resolve) => setTimeout(resolve, 2000));
  await checkoutScreen.expectPaymentDeclinedText("Payment declined");
  await checkoutScreen.expectPayButtonVisible();
  await checkoutScreen.fillCardNumber("4111111111111111");
  await checkoutScreen.fillExpiry("12/30");
  await checkoutScreen.fillCvv("123");
  await checkoutScreen.clickPay();
  await new Promise((resolve) => setTimeout(resolve, 2000));
  await confirmationScreen.expectPaymentSuccessfulText("Payment successful");
});
