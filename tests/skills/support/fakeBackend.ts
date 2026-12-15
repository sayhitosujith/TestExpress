// A stand-in for the backend, served through Playwright's request routing, so
// the Skills specs can show every state of an engine update without
// installing anything or depending on what npm and GitHub have released today.
//
// It also keeps the page away from production: the app's dbSync pushes the
// browser's data to /api/online/* with no sign-in, and the local backend's
// database is the production one. Those calls are answered here and counted,
// so a spec can prove none got through.
import fs from 'fs';
import path from 'path';
import type { BrowserContext, Route } from '@playwright/test';

// The plan catalogue the real backend serves from this file; the app re-reads
// it on load and decides what each plan may use from it.
const PLANS = JSON.parse(fs.readFileSync(path.join(__dirname, '../../../src/paymentOptions.json'), 'utf8'));
import type { Engine } from './engines';

export interface UpdateJob {
  state: 'idle' | 'running' | 'done' | 'failed';
  id?: string;
  name?: string;
  version?: string;
  restartRequired?: boolean;
  finishedAt?: number;
  error?: string;
  log: string[];
}

/** One update request the page sent: which engine, and the version it approved. */
export interface UpdateRequest {
  id: string;
  version: string;
}

/** Answers the app's API calls for one browser context. */
export class FakeBackend {
  /** Update requests the page has sent, in order. */
  readonly updateRequests: UpdateRequest[] = [];
  /** /api/online calls that would have written to the database. */
  onlineWrites = 0;

  private engines: { engines: Engine[] };
  private job: UpdateJob = { state: 'idle', log: [] };
  private pollsUntilDone = 0;
  private afterInstall: { engines: Engine[] } | null = null;
  private restartRequired = true;

  /**
   * @param engines the engine list to serve.
   * @param fallback the body for any other API call. Pages differ in what an
   *   empty answer must look like: the Super Admin pages expect objects, the
   *   Test Runner expects lists.
   */
  constructor(engines: { engines: Engine[] }, private readonly fallback: '{}' | '[]' = '{}') {
    this.engines = engines;
  }

  /**
   * Makes an approved update finish after `polls` status checks.
   * `restartRequired` says whether it is an npm engine (true) or k6 (false);
   * `then` is the engine list the server reports once it is in use.
   */
  completesAfter(polls: number, opts: { restartRequired: boolean; then?: { engines: Engine[] } }): this {
    this.pollsUntilDone = polls;
    this.restartRequired = opts.restartRequired;
    this.afterInstall = opts.then ?? null;
    return this;
  }

  /** Starts answering requests from `context`. Call before the first navigation. */
  async attach(context: BrowserContext): Promise<this> {
    await context.route('**/api/**', (route) => this.handle(route));
    return this;
  }

  private handle(route: Route) {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path.startsWith('/api/online')) {
      if (request.method() !== 'GET') this.onlineWrites += 1;
      return route.fulfill({ json: [] });
    }
    if (path === '/api/testrunner/engines') {
      const done = this.job.state === 'done' && !this.job.restartRequired && this.afterInstall;
      return route.fulfill({ json: done ? this.afterInstall : this.engines });
    }
    if (path === '/api/testrunner/engines/update') return route.fulfill({ json: this.pollStatus() });
    const update = /^\/api\/testrunner\/engines\/([a-z0-9]+)\/update$/.exec(path);
    if (update && request.method() === 'POST') return this.startUpdate(route, update[1], request.postDataJSON());
    const shaped: Record<string, unknown> = {
      '/api/admin/accounts': { accounts: [] },
      '/api/admin/impersonations': { impersonations: [] },
      '/api/contact': { messages: [] },
    };
    if (path in shaped) return route.fulfill({ json: shaped[path] });
    if (path === '/api/plans') return route.fulfill({ json: { plans: PLANS, source: 'file' } });
    if (path.endsWith('/tokens')) return route.fulfill({ json: { tokens: [] } });
    return route.fulfill({ status: 200, contentType: 'application/json', body: this.fallback });
  }

  private startUpdate(route: Route, id: string, body: { version: string }) {
    this.updateRequests.push({ id, version: body.version });
    const engine = this.engines.engines.find((e) => e.id === id);
    this.job = { state: 'running', id, name: engine?.name, version: body.version, log: [`installing ${id} ${body.version}…`] };
    return route.fulfill({ status: 202, json: this.job });
  }

  private pollStatus(): UpdateJob {
    if (this.job.state === 'running' && --this.pollsUntilDone <= 0) {
      this.job = { ...this.job, state: 'done', restartRequired: this.restartRequired, finishedAt: Date.now() };
    }
    return this.job;
  }
}
