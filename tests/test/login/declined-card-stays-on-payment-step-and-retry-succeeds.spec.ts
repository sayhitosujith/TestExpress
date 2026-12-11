import { test } from '@playwright/test';
import { CheckoutPage } from '../../pages/CheckoutPage';
import { ColleaguePaymentsPage } from '../../pages/ColleaguePaymentsPage';
import { PaymentsPage } from '../../pages/PaymentsPage';

// Generated from the in-browser recording "Declined card stays on payment step and retry succeeds".
// Owner: sujith reddy — sayhitosujith@gmail.com
// Page objects hold every locator; this spec holds none, so a selector that
// rots is fixed in one place.
//   BASE_URL=https://staging.example.com npx playwright test
//   npx playwright test --grep @payment
const BASE_URL = process.env.BASE_URL ?? 'http://localhost:3000';

test("Declined card stays on payment step and retry succeeds @payment @decline @retry @smoke", async ({ page }) => {
  const checkoutPage = new CheckoutPage(page);
  const colleaguePaymentsPage = new ColleaguePaymentsPage(page);
  const paymentsPage = new PaymentsPage(page);

  await checkoutPage.fillCardNumber("4000000000000002");
  await checkoutPage.fillExpiryDate("12/30");
  await checkoutPage.fillCvv("123");
  await checkoutPage.clickPay();
  await page.waitForTimeout(2000);
  await checkoutPage.expectPaymentDidNotGoThroughText("Payment did not go through");
  await checkoutPage.expectPayButtonVisible();
  await checkoutPage.fillCardNumber("4242424242424242");
  await checkoutPage.fillExpiryDate("12/30");
  await checkoutPage.fillCvv("123");
  await checkoutPage.clickPay();
  await page.waitForTimeout(2000);
  await checkoutPage.expectPaymentSuccessfulText("Payment successful");
  await colleaguePaymentsPage.goto(BASE_URL);
  await page.waitForTimeout(1000);
  await paymentsPage.expectNoPaymentsFoundText("No payments found");
});
