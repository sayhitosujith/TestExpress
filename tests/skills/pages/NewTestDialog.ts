import type { Locator, Page } from '@playwright/test';

/** The kinds of test New Test offers, by the name on each card. */
export type TestKind = 'Web app' | 'API' | 'Mobile app' | 'Load test';

/**
 * Test Runner → AI Recorder → New test: choosing what to test, which shows the
 * engine and version each kind runs on, and starting it.
 */
export class NewTestDialog {
  readonly kinds: Locator;
  readonly start: Locator;
  /** The form a Load test opens instead of the recorder. */
  readonly loadTestForm: Locator;

  constructor(private readonly page: Page) {
    this.kinds = page.getByRole('radiogroup', { name: 'What are you testing?' });
    this.start = page.getByRole('button', { name: /^(Set up load test|Start recording)$/ });
    this.loadTestForm = page.getByRole('dialog', { name: 'Performance testing' });
  }

  /** The card for one kind of test; its text includes the engine line. */
  kind(name: TestKind): Locator {
    return this.kinds.getByRole('radio', { name: new RegExp(name) });
  }

  async choose(name: TestKind): Promise<void> {
    await this.kind(name).click();
  }

  /** The "How" choice (record, or write from a user story), absent for a Load test. */
  get how(): Locator {
    return this.page.getByRole('radiogroup', { name: 'How to create the test' });
  }
}
