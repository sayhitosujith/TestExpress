import { test } from '@playwright/test';
import { HomePage } from '../../pages/HomePage';
import { DashboardPage } from '../../pages/DashboardPage';

// Generated from the in-browser recording "User logs in to Naukri successfully".
// Owner: Demo user — demouser@gmail.com
// Page objects hold every locator; this spec holds none, so a selector that
// rots is fixed in one place.
//   BASE_URL=https://staging.example.com npx playwright test
//   npx playwright test --grep @login
const BASE_URL = process.env.BASE_URL ?? 'http://localhost:3000';

test("User logs in to Naukri successfully @login @smoke", async ({ page }) => {
  const homePage = new HomePage(page);
  const dashboardPage = new DashboardPage(page);

  await homePage.goto(BASE_URL);
  await homePage.fillUserName2("sayhitosujith@gmail.com");
  await homePage.fillPassword2("Qw@12345678");
  await homePage.clickLogin2();
  await dashboardPage.expectUserNavigationVisible();
});
