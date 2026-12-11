import { test } from '@playwright/test';
import { HomePage } from '../../pages/HomePage';
import { DashboardPage } from '../../pages/DashboardPage';

// Generated from the in-browser recording "User logs in to Naukri".
// Owner: Demo user — demouser@gmail.com
// Page objects hold every locator; this spec holds none, so a selector that
// rots is fixed in one place.
//   BASE_URL=https://staging.example.com npx playwright test
//   npx playwright test --grep @smoke
const BASE_URL = process.env.BASE_URL ?? 'http://localhost:3000';

// Test data "Naukri", as recorded. Override any value from the environment:
//   TD_EMAIL=… npx playwright test
const DATA = {
  email: process.env.TD_EMAIL ?? "sayhitosujith@gmail.com",
  password: process.env.TD_PASSWORD ?? "Qw@12345678",
};

test("User logs in to Naukri @smoke @login", async ({ page }) => {
  const homePage = new HomePage(page);
  const dashboardPage = new DashboardPage(page);

  await homePage.goto(BASE_URL);
  await homePage.fillUserName(DATA.email);
  await homePage.fillPassword(DATA.password);
  await homePage.clickLogin();
  await dashboardPage.expectLogoutVisible();
});
