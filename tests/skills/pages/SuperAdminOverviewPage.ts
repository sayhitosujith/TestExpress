import type { Locator, Page } from '@playwright/test';
import { SkillsTab } from './SkillsTab';

/** The Super Admin's landing page, and the way into Settings from it. */
export class SuperAdminOverviewPage {
  readonly heading: Locator;
  /** The banner that appears only while an engine update is available or awaiting a restart. */
  readonly engineAlert: Locator;

  constructor(private readonly page: Page) {
    this.heading = page.getByRole('heading', { name: 'Overview' });
    this.engineAlert = page.getByRole('status').filter({ hasText: /Engine update|Restart the backend to finish updating/ });
  }

  /**
   * Opens the page and waits for its requests to settle, so a spec asserting
   * that the update alert is absent is not just asserting it has not loaded yet.
   */
  async goto(): Promise<this> {
    await this.page.goto('/SuperAdmin', { waitUntil: 'networkidle' });
    await this.heading.waitFor();
    return this;
  }

  /** Follows the alert's button, which opens Settings straight on Skills. */
  async reviewEngineUpdates(): Promise<SkillsTab> {
    await this.engineAlert.getByRole('button', { name: 'Review in Settings' }).click();
    return new SkillsTab(this.page);
  }

  /** Opens Settings from the account menu, then the Skills section. */
  async openSkills(): Promise<SkillsTab> {
    await this.page.getByRole('button', { name: /^Account: / }).click();
    await this.page.getByRole('menuitem', { name: /Settings/ }).first().click();
    const skills = new SkillsTab(this.page);
    await skills.settings.getByRole('navigation', { name: 'Settings sections' }).getByRole('button', { name: 'Skills' }).click();
    return skills;
  }
}
