// Each kind of test runs on a Skills engine: New Test shows which one and its
// version, blocks a kind whose engine is not installed, offers Load (k6)
// beside Web, API and Mobile, and Recent Executions shows the engine each run
// used.
//
// Every API call is answered by a FakeBackend.
//
//   npx playwright test tests/skills --project=chromium
import { test, expect } from './support/fixtures';
import { engineList } from './support/engines';
import { savedRun, seedRuns } from './support/runs';
import { TestRunnerDashboardPage } from './pages/TestRunnerDashboardPage';

test.skip(({ isMobile }) => isMobile, 'New Test and the dashboard table are desktop layouts');

test.describe('New Test shows the engine for each kind @skills', () => {
  test('every kind names the engine and version it runs on', async ({ page, serve }) => {
    await serve('Tester', engineList().build());
    const newTest = await new TestRunnerDashboardPage(page).goto().then((d) => d.newTest());

    await expect(newTest.kind('Web app')).toContainText('Records here, or on Playwright 1.66.0 for a real browser');
    await expect(newTest.kind('API')).toContainText('Runs in this browser, no engine needed');
    await expect(newTest.kind('Mobile app')).toContainText('Runs on Mobilewright 1.1.0');
    await expect(newTest.kind('Load test')).toContainText('Runs on k6 2.4.0');
    for (const kind of ['Web app', 'API', 'Mobile app', 'Load test'] as const) await expect(newTest.kind(kind)).toBeEnabled();
  });

  test('a kind whose engine is not installed is blocked, with the reason', async ({ page, serve }) => {
    await serve('Tester', engineList().installed('k6', null).installed('mobilewright', null).build());
    const newTest = await new TestRunnerDashboardPage(page).goto().then((d) => d.newTest());

    await expect(newTest.kind('Load test')).toBeDisabled();
    await expect(newTest.kind('Load test')).toContainText('k6 is not installed on the server');
    await expect(newTest.kind('Mobile app')).toBeDisabled();
    await expect(newTest.kind('Mobile app')).toContainText('Mobilewright is not installed on the server');
    // A web test can always be recorded in this browser, so it stays open.
    await expect(newTest.kind('Web app')).toBeEnabled();
  });

  test('a web test stays available when Playwright is missing, recording here', async ({ page, serve }) => {
    await serve('Tester', engineList().installed('playwright', null).build());
    const newTest = await new TestRunnerDashboardPage(page).goto().then((d) => d.newTest());

    await expect(newTest.kind('Web app')).toBeEnabled();
    await expect(newTest.kind('Web app')).toContainText('Records here; Playwright is not installed for real browsers');
  });

  test('the plan blocks Load before the engine does', async ({ page, serve }) => {
    await serve('Tester', engineList().build(), 'Free');
    const newTest = await new TestRunnerDashboardPage(page).goto().then((d) => d.newTest());

    await expect(newTest.kind('Load test')).toBeDisabled();
    await expect(newTest.kind('Load test')).toContainText('this is part of Pro');
  });
});

test.describe('Load test from New Test @skills', () => {
  test('choosing Load opens the k6 load test form instead of the recorder', async ({ page, serve }) => {
    await serve('Tester', engineList().build());
    const newTest = await new TestRunnerDashboardPage(page).goto().then((d) => d.newTest());

    await newTest.choose('Load test');
    // Configured, not recorded or written from a story.
    await expect(newTest.how).toHaveCount(0);
    await expect(newTest.start).toHaveText('Set up load test');
    await newTest.start.click();

    await expect(newTest.loadTestForm).toBeVisible();
    await expect(newTest.kinds).toHaveCount(0);
  });
});

test.describe('Runs record their engine @skills', () => {
  test('Recent Executions shows the engine each run used', async ({ page, context, serve }) => {
    await serve('Tester', engineList().build());
    await seedRuns(context, {
      remote: [savedRun('Checkout in Firefox', 1, { browser: 'firefox', engine: { id: 'playwright', version: '1.66.0' } })],
      phone: [savedRun('Login on Android', 2, { browser: '', engine: { id: 'mobilewright', version: '1.1.0' } })],
      local: [savedRun('Search in this browser', 3, { browser: '' })],
      // Saved by a build that did not record engines: the engine is unknown.
      older: [savedRun('Old remote run', 4, { browser: 'chromium' })],
    });
    const dashboard = await new TestRunnerDashboardPage(page).goto();

    expect(await dashboard.executionsColumn('Engine')).toEqual(['Playwright 1.66.0', 'Mobilewright 1.1.0', 'In-page', '—']);
  });
});
