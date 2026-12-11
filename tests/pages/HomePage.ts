import { type Locator, type Page } from '@playwright/test';

/**
 * Page object for /Customer_home.
 *
 * Generated from the recorded suite. Every locator this page
 * needs lives here, so a selector that rots is one edit rather than one
 * per spec that touched the element.
 */
export class HomePage {
  readonly page: Page;
  readonly path = "/Customer_home";
  readonly userNameInput: Locator;
  readonly passwordInput: Locator;
  readonly loginButton: Locator;
  readonly userNameInput2: Locator;
  readonly passwordInput2: Locator;
  readonly loginButton2: Locator;

  constructor(page: Page) {
    this.page = page;
    this.userNameInput = page.locator("input[name=\"username\"]");
    this.passwordInput = page.locator("input[name=\"password\"]");
    this.loginButton = page.locator("button[data-testid=\"loginButton\"]");
    this.userNameInput2 = page.locator("input[name='email']");
    this.passwordInput2 = page.locator("input[name='password']");
    this.loginButton2 = page.locator("button[aria-label='Login']");
  }

  /** Open this page directly, without walking there from another. */
  async goto(baseUrl: string): Promise<void> {
    await this.page.goto(baseUrl + this.path);
  }

  /** Fill User Name (recorded as `input[name="username"]`). */
  async fillUserName(value: string): Promise<void> {
    await this.userNameInput.fill(value);
  }

  /** Fill Password (recorded as `input[name="password"]`). */
  async fillPassword(value: string): Promise<void> {
    await this.passwordInput.fill(value);
  }

  /** Click Login (recorded as `button[data-testid="loginButton"]`). */
  async clickLogin(): Promise<void> {
    await this.loginButton.click();
  }

  /** Fill UserName (recorded as `input[name='email']`). */
  async fillUserName2(value: string): Promise<void> {
    await this.userNameInput2.fill(value);
  }

  /** Fill Password (recorded as `input[name='password']`). */
  async fillPassword2(value: string): Promise<void> {
    await this.passwordInput2.fill(value);
  }

  /** Click Login (recorded as `button[aria-label='Login']`). */
  async clickLogin2(): Promise<void> {
    await this.loginButton2.click();
  }
}
