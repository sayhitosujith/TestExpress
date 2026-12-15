import type { Locator, Page } from '@playwright/test';

/**
 * The approval popup a Super Admin sees before an engine update is installed:
 * what runs on the backend, what follows from it, and Cancel / Approve.
 */
export class EngineUpdateDialog {
  readonly root: Locator;
  /** What will run on the backend, one line per step. */
  readonly steps: Locator;
  /** The notes under the steps: timing, restart, files changed, deploy. */
  readonly effects: Locator;

  constructor(page: Page) {
    this.root = page.getByRole('dialog', { name: /^Update .+ from .+ to .+\?$/ });
    this.steps = this.root.locator('code');
    this.effects = this.root.getByRole('listitem');
  }

  /** Closes the popup without installing anything. */
  async cancel(): Promise<void> {
    await this.root.getByRole('button', { name: 'Cancel' }).click();
  }

  /** Closes the popup from the keyboard. */
  async dismissWithEscape(): Promise<void> {
    await this.root.page().keyboard.press('Escape');
  }

  /** Approves the update, which starts the install on the backend. */
  async approve(): Promise<void> {
    await this.root.getByRole('button', { name: 'Approve and install' }).click();
  }
}
