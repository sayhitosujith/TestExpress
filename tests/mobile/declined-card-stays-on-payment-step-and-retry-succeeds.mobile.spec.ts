import { expect, test } from '@mobilewright/test';
import type { Locator, Screen } from 'mobilewright';

// Generated from the in-browser recording "Declined card stays on payment step and retry succeeds".
// Owner: sujith reddy — sayhitosujith@gmail.com
// Screen objects hold every locator; this spec holds none.
// Needs: npm i -D mobilewright @mobilewright/test   (Node 22.12 or later)
// and the mobilewright.config.ts TestExpress exports beside it in tests/mobile.
// Point it at another build or device without editing this file:
//   APP_ID=com.example.staging DEVICE_ID=emulator-5556 npx mobilewright test declined-card-stays-on-payment-step-and-retry-succeeds.mobile.spec.ts
//   npx mobilewright test declined-card-stays-on-payment-step-and-retry-succeeds.mobile.spec.ts --grep @payment
const APP = process.env.APP_ID ?? "com.careadhd.patient_app.dev";

test.use({
  platform: "android",
  bundleId: APP,
  ...(process.env.DEVICE_ID ? { deviceId: process.env.DEVICE_ID } : {}),
});

/**
 * Screen object for /login.
 *
 * Generated from the recording "Declined card stays on payment step and retry succeeds". Every locator this screen
 * needs lives here, so a native id that changes is one edit.
 */
export class LoginScreen {
  readonly screen: Screen;
  readonly logInButton: Locator;
  readonly emailInput: Locator;
  readonly passwordInput: Locator;
  readonly signInButton: Locator;

  constructor(screen: Screen) {
    this.screen = screen;
    // fallbacks: text=Log in  |  type=android.widget.Button && text=Log in  |  type=android.widget.Button >> nth=1
    this.logInButton = screen.getByLabel("Log in", { exact: true });
    this.emailInput = screen.getByLabel("Email", { exact: true }).and(screen.getByType("TextField"));
    this.passwordInput = screen.getByLabel("Password", { exact: true }).and(screen.getByType("SecureTextField"));
    this.signInButton = screen.getByText("Sign In", { exact: true }).and(screen.getByType("Button"));
  }

  /** Click Log in (recorded as `label=Log in`). */
  async clickLogIn(): Promise<void> {
    await this.logInButton.tap();
  }

  /** Fill Email (recorded as `label=Email && type=TextField`). */
  async fillEmail(value: string): Promise<void> {
    await this.emailInput.fill(value);
  }

  /** Fill Password (recorded as `label=Password && type=SecureTextField`). */
  async fillPassword(value: string): Promise<void> {
    await this.passwordInput.fill(value);
  }

  /** Click Sign In (recorded as `text=Sign In && type=Button`). */
  async clickSignIn(): Promise<void> {
    await this.signInButton.tap();
  }
}

/**
 * Screen object for /home.
 *
 * Generated from the recording "Declined card stays on payment step and retry succeeds". Every locator this screen
 * needs lives here, so a native id that changes is one edit.
 */
export class HomeScreen {
  readonly screen: Screen;
  readonly checkoutButton: Locator;

  constructor(screen: Screen) {
    this.screen = screen;
    this.checkoutButton = screen.getByText("Checkout", { exact: true }).and(screen.getByType("Button"));
  }

  /** Click Checkout (recorded as `text=Checkout && type=Button`). */
  async clickCheckout(): Promise<void> {
    await this.checkoutButton.tap();
  }
}

/**
 * Screen object for /payment.
 *
 * Generated from the recording "Declined card stays on payment step and retry succeeds". Every locator this screen
 * needs lives here, so a native id that changes is one edit.
 */
export class PaymentScreen {
  readonly screen: Screen;
  readonly cardNumberInput: Locator;
  readonly expiryInput: Locator;
  readonly cvvInput: Locator;
  readonly payButton: Locator;
  readonly didNotGoThroughText: Locator;
  readonly retryText: Locator;
  readonly successMessageText: Locator;

  constructor(screen: Screen) {
    this.screen = screen;
    this.cardNumberInput = screen.getByLabel("Card Number", { exact: true }).and(screen.getByType("TextField"));
    this.expiryInput = screen.getByLabel("Expiry", { exact: true }).and(screen.getByType("TextField"));
    this.cvvInput = screen.getByLabel("CVV", { exact: true }).and(screen.getByType("TextField"));
    this.payButton = screen.getByText("Pay", { exact: true }).and(screen.getByType("Button"));
    this.didNotGoThroughText = screen.getByText("did not go through", { exact: true }).and(screen.getByType("StaticText"));
    this.retryText = screen.getByText("Retry", { exact: true }).and(screen.getByType("Button"));
    this.successMessageText = screen.getByText("Payment successful", { exact: true }).and(screen.getByType("StaticText"));
  }

  /** Fill Card Number (recorded as `label=Card Number && type=TextField`). */
  async fillCardNumber(value: string): Promise<void> {
    await this.cardNumberInput.fill(value);
  }

  /** Fill Expiry (recorded as `label=Expiry && type=TextField`). */
  async fillExpiry(value: string): Promise<void> {
    await this.expiryInput.fill(value);
  }

  /** Fill CVV (recorded as `label=CVV && type=TextField`). */
  async fillCvv(value: string): Promise<void> {
    await this.cvvInput.fill(value);
  }

  /** Click Pay (recorded as `text=Pay && type=Button`). */
  async clickPay(): Promise<void> {
    await this.payButton.tap();
  }

  /** Assert did not go through contains the expected text (recorded as `text=did not go through && type=StaticText`). */
  async expectDidNotGoThroughText(expectedText: string): Promise<void> {
    await expect(this.didNotGoThroughText).toContainText(expectedText);
  }

  /** Assert Pay is visible (recorded as `text=Pay && type=Button`). */
  async expectPayButtonVisible(): Promise<void> {
    await expect(this.payButton).toBeVisible();
  }

  /** Assert Retry is visible (recorded as `text=Retry && type=Button`). */
  async expectRetryVisible(): Promise<void> {
    await expect(this.retryText).toBeVisible();
  }

  /** Assert Success Message is visible (recorded as `text=Payment successful && type=StaticText`). */
  async expectSuccessMessageVisible(): Promise<void> {
    await expect(this.successMessageText).toBeVisible();
  }
}

test("Declined card stays on payment step and retry succeeds @payment @decline @retry @smoke", async ({ screen }) => {
  const loginScreen = new LoginScreen(screen);
  const homeScreen = new HomeScreen(screen);
  const paymentScreen = new PaymentScreen(screen);

  await loginScreen.clickLogIn();
  await loginScreen.fillEmail("testuser@example.com");
  await loginScreen.fillPassword("Password123");
  await loginScreen.clickSignIn();
  await homeScreen.clickCheckout();
  await paymentScreen.fillCardNumber("4000000000000002");
  await paymentScreen.fillExpiry("12/30");
  await paymentScreen.fillCvv("123");
  await paymentScreen.clickPay();
  await paymentScreen.expectDidNotGoThroughText("did not go through");
  await paymentScreen.expectPayButtonVisible();
  await paymentScreen.expectRetryVisible();
  await paymentScreen.fillCardNumber("4242424242424242");
  await paymentScreen.fillExpiry("12/30");
  await paymentScreen.fillCvv("123");
  await paymentScreen.clickPay();
  await paymentScreen.expectSuccessMessageVisible();
});
