// Settings → Skills: the automation engines, their versions, and installing
// an update after a Super Admin approves it; plus the update alerts on the
// Super Admin Overview and the Test Runner dashboard.
//
// Every API call is answered by a FakeBackend, so nothing is installed and
// the specs do not depend on what has been released today.
//
//   npx playwright test tests/skills --project=chromium
import { test, expect } from './support/fixtures';
import { engineList } from './support/engines';
import { SuperAdminOverviewPage } from './pages/SuperAdminOverviewPage';
import { TestRunnerDashboardPage } from './pages/TestRunnerDashboardPage';

// The Settings dialogs and the account menu are desktop layouts; on a phone
// viewport they collapse into different controls these page objects do not model.
test.skip(({ isMobile }) => isMobile, 'Settings → Skills is a desktop layout');

test.describe('Skills tab @skills', () => {
  test('lists every engine with its logo and installed version', async ({ page, serve }) => {
    await serve('Super Admin', engineList().build());
    const skills = await new SuperAdminOverviewPage(page).goto().then((o) => o.openSkills());

    await expect(skills.currentSection).toHaveText('Skills');
    for (const [name, version] of [['Playwright', 'v1.66.0'], ['Mobilewright', 'v1.1.0'], ['k6', 'v2.4.0']]) {
      await expect(skills.version(name)).toHaveText(version);
      await expect(skills.logo(name)).toBeVisible();
    }
    await expect(skills.engine('Mobilewright')).toContainText('Device server: mobilecli v1.0.27.');
    await expect(skills.anyUpdateButton).toHaveCount(0);
  });

  test('shows an engine that is not installed as such', async ({ page, serve }) => {
    await serve('Super Admin', engineList().installed('k6', null).build());
    const skills = await new SuperAdminOverviewPage(page).goto().then((o) => o.openSkills());

    await expect(skills.engine('k6')).toContainText('Not installed');
    await expect(skills.version('k6')).toHaveCount(0);
  });

  test('offers an update with its size, advice and deploy note', async ({ page, serve }) => {
    await serve('Super Admin', engineList().installed('playwright', '1.65.2').withUpdate('playwright', '1.66.0', 'minor').build());
    const skills = await new SuperAdminOverviewPage(page).goto().then((o) => o.openSkills());

    await expect(skills.updateKind('Playwright')).toBeVisible();
    await expect(skills.engine('Playwright')).toContainText('Re-run a smoke test after updating.');
    await expect(skills.engine('Playwright')).toContainText('mcr.microsoft.com/playwright:v1.66.0-jammy');
    await expect(skills.updateButton('Playwright')).toHaveText('Update to 1.66.0');
    await expect(skills.updateButton('Mobilewright')).toHaveCount(0);
  });
});

test.describe('Approving an engine update @skills', () => {
  test('Cancel and Escape close the popup without installing anything', async ({ page, serve }) => {
    const backend = await serve('Super Admin', engineList().installed('playwright', '1.65.2').withUpdate('playwright', '1.66.0', 'minor').build());
    const skills = await new SuperAdminOverviewPage(page).goto().then((o) => o.openSkills());

    const dialog = await skills.requestUpdate('Playwright');
    await expect(dialog.root).toHaveAccessibleName('Update Playwright from 1.65.2 to 1.66.0?');
    await expect(dialog.steps).toHaveText(['cd src/Backend && npm install playwright@1.66.0', 'npx playwright install']);
    await dialog.cancel();
    await expect(dialog.root).toBeHidden();

    await skills.requestUpdate('Playwright');
    await dialog.dismissWithEscape();
    await expect(dialog.root).toBeHidden();

    expect(backend.updateRequests).toEqual([]);
  });

  test('an npm engine installs the approved version, then asks for a restart', async ({ page, serve }) => {
    const backend = await serve(
      'Super Admin',
      engineList()
        .installed('playwright', '1.65.2')
        .withUpdate('playwright', '1.66.0', 'minor')
        .installed('mobilewright', '1.0.1')
        .withUpdate('mobilewright', '1.1.0', 'minor')
        .build(),
    );
    backend.completesAfter(2, { restartRequired: true });
    const skills = await new SuperAdminOverviewPage(page).goto().then((o) => o.openSkills());

    const dialog = await skills.requestUpdate('Playwright');
    await expect(dialog.effects.filter({ hasText: 'Restart the backend afterwards' })).toHaveCount(1);
    await dialog.approve();

    await expect(skills.progress('Playwright')).toContainText('Installing 1.66.0');
    // One update at a time: two npm installs in one folder corrupt each other.
    await expect(skills.updateButton('Mobilewright')).toBeDisabled();
    await expect(skills.progress('Playwright')).toContainText('Restart the backend to start using it.');
    expect(backend.updateRequests).toEqual([{ id: 'playwright', version: '1.66.0' }]);
  });

  test('k6 installs without a restart and the row moves to the new version', async ({ page, serve }) => {
    const backend = await serve('Super Admin', engineList().installed('k6', '2.0.0').withUpdate('k6', '2.4.0', 'minor').build());
    backend.completesAfter(1, { restartRequired: false, then: engineList().build() });
    const skills = await new SuperAdminOverviewPage(page).goto().then((o) => o.openSkills());

    const dialog = await skills.requestUpdate('k6');
    await expect(dialog.steps.first()).toContainText('github.com/grafana/k6');
    await expect(dialog.effects.filter({ hasText: 'with no restart' })).toHaveCount(1);
    await dialog.approve();

    await expect(skills.version('k6')).toHaveText('v2.4.0');
    await expect(skills.anyUpdateButton).toHaveCount(0);
    expect(backend.updateRequests).toEqual([{ id: 'k6', version: '2.4.0' }]);
  });
});

test.describe('Engine update alerts @skills', () => {
  test('the Super Admin Overview shows no alert when every engine is current', async ({ page, serve }) => {
    await serve('Super Admin', engineList().build());
    const overview = await new SuperAdminOverviewPage(page).goto();

    await expect(overview.heading).toBeVisible();
    await expect(overview.engineAlert).toHaveCount(0);
  });

  test('the Super Admin Overview names each update and opens Skills from it', async ({ page, serve }) => {
    await serve(
      'Super Admin',
      engineList()
        .installed('playwright', '1.65.2')
        .withUpdate('playwright', '1.66.0', 'minor')
        .installed('k6', '2.0.0')
        .withUpdate('k6', '2.4.0', 'minor')
        .build(),
    );
    const overview = await new SuperAdminOverviewPage(page).goto();

    await expect(overview.engineAlert).toContainText('Engine updates available: Playwright 1.65.2 → 1.66.0 (minor), k6 2.0.0 → 2.4.0 (minor)');
    const skills = await overview.reviewEngineUpdates();
    await expect(skills.currentSection).toHaveText('Skills');
    await expect(skills.updateButton('k6')).toHaveText('Update to 2.4.0');
  });

  test('a Tester sees a read-only notice on the dashboard only', async ({ page, serve }) => {
    await serve('Tester', engineList().installed('k6', '2.0.0').withUpdate('k6', '2.4.0', 'minor', 'user').build());
    const dashboard = await new TestRunnerDashboardPage(page).goto();

    await expect(dashboard.engineNotice).toContainText('Engine update available: k6 2.0.0 → 2.4.0 (minor).');
    await expect(dashboard.engineNotice).toContainText('A Super Admin installs updates from Super Admin → Settings → Skills.');
    await expect(dashboard.engineNotice.getByRole('button')).toHaveCount(0);

    await dashboard.openTestCases();
    await expect(dashboard.engineNotice).toHaveCount(0);
  });

  test('a Tester sees no notice when every engine is current', async ({ page, serve }) => {
    await serve('Tester', engineList().build());
    const dashboard = await new TestRunnerDashboardPage(page).goto();

    await expect(dashboard.aiRecorder).toBeVisible();
    await expect(dashboard.engineNotice).toHaveCount(0);
  });
});
