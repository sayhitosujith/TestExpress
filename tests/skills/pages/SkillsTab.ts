import type { Locator, Page } from '@playwright/test';
import { EngineUpdateDialog } from './EngineUpdateDialog';

/**
 * Super Admin → Settings → Skills: the automation engines, their versions,
 * and the update panel under any engine with a newer release.
 *
 * Every per-engine locator is scoped to that engine's row (a group named after
 * it), so "the Update button" always means one engine's button.
 */
export class SkillsTab {
  readonly settings: Locator;
  readonly currentSection: Locator;

  constructor(private readonly page: Page) {
    this.settings = page.getByRole('dialog', { name: 'User settings' });
    this.currentSection = this.settings.getByRole('navigation', { name: 'Settings sections' }).locator('[aria-current="page"]');
  }

  /** The row for engine `name`, e.g. "Playwright" or "k6". */
  engine(name: string): Locator {
    return this.settings.getByRole('group', { name, exact: true });
  }

  /** The installed version shown at the end of the row, e.g. "v1.66.0". */
  version(name: string): Locator {
    return this.engine(name).getByText(/^v\d+\.\d+\.\d+$/);
  }

  /** The engine's logo, an <img> or the k6 <svg>. */
  logo(name: string): Locator {
    return this.engine(name).locator('img, svg').first();
  }

  /** The update size chip, e.g. "minor update". */
  updateKind(name: string): Locator {
    return this.engine(name).getByText(/^(major|minor|patch) update$/i);
  }

  updateButton(name: string): Locator {
    return this.engine(name).getByRole('button', { name: /^(Update to|Try again)/ });
  }

  /** Any Update button on the tab, for asserting there is none. */
  get anyUpdateButton(): Locator {
    return this.settings.getByRole('button', { name: /^Update to/ });
  }

  /** Where an update has got to: "Installing…", "Restart required…" or "Installed…". */
  progress(name: string): Locator {
    return this.engine(name).getByRole('status');
  }

  /** Opens the approval popup for engine `name`'s update. */
  async requestUpdate(name: string): Promise<EngineUpdateDialog> {
    await this.updateButton(name).click();
    const dialog = new EngineUpdateDialog(this.page);
    await dialog.root.waitFor();
    return dialog;
  }
}
