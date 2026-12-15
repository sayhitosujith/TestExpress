import type { Locator, Page } from '@playwright/test';
import { NewTestDialog } from './NewTestDialog';

/** The Test Runner's Automation Dashboard, as any signed-in user sees it. */
export class TestRunnerDashboardPage {
  readonly heading: Locator;
  /** The read-only notice beside AI Recorder that an engine update is available. */
  readonly engineNotice: Locator;
  readonly aiRecorder: Locator;
  readonly recentExecutions: Locator;

  constructor(private readonly page: Page) {
    this.heading = page.getByText('Automation Dashboard', { exact: true });
    this.engineNotice = page.getByRole('status').filter({ hasText: /Engine updates? available/ });
    this.aiRecorder = page.getByRole('button', { name: 'AI Recorder' });
    this.recentExecutions = page.locator('section').filter({ has: page.getByText('Recent Executions', { exact: true }) }).getByRole('table');
  }

  /**
   * Opens the page and waits for its requests to settle, so a spec asserting
   * that the update alert is absent is not just asserting it has not loaded yet.
   */
  async goto(): Promise<this> {
    await this.page.goto('/TestRunner', { waitUntil: 'networkidle' });
    await this.heading.waitFor();
    return this;
  }

  /** Opens New test from the AI Recorder button. */
  async newTest(): Promise<NewTestDialog> {
    await this.aiRecorder.click();
    const dialog = new NewTestDialog(this.page);
    await dialog.kinds.waitFor();
    return dialog;
  }

  /** One column of Recent Executions, top to bottom, found by its header. */
  async executionsColumn(header: string): Promise<string[]> {
    const headers = await this.recentExecutions.getByRole('columnheader').allInnerTexts();
    const at = headers.findIndex((h) => h.trim().toLowerCase() === header.toLowerCase());
    if (at < 0) throw new Error(`Recent Executions has no "${header}" column; it has ${headers.join(', ')}`);
    const rows = this.recentExecutions.locator('tbody tr');
    const values: string[] = [];
    for (let i = 0; i < (await rows.count()); i++) values.push((await rows.nth(i).getByRole('cell').nth(at).innerText()).trim());
    return values;
  }

  /** Switches to the Test Cases view from the side navigation. */
  async openTestCases(): Promise<void> {
    await this.page.getByText('Test Cases', { exact: true }).first().click();
  }
}
