// Test data for GET /api/testrunner/engines, shaped like the real response
// (src/Backend/testrunner/engineVersions.js).
//
// A Builder, because every spec wants "the usual three engines, except this
// one has an update": the builder starts from what the server reports and each
// spec states only the difference.

export type UpdateKind = 'major' | 'minor' | 'patch';

export interface EngineUpdate {
  latest: string;
  kind: UpdateKind;
  advice?: string;
  steps?: string[];
  effects?: string[];
  deploy?: string;
  notes?: string;
}

export interface Engine {
  id: string;
  name: string;
  purpose: string;
  version: string | null;
  server?: { name: string; version: string | null };
  update?: EngineUpdate;
}

const ADVICE: Record<UpdateKind, string> = {
  patch: 'Bug fixes only. Safe to apply.',
  minor: 'New features, backwards compatible. Re-run a smoke test after updating.',
  major: 'May break existing tests. Read the release notes and update on a branch first.',
};

/** What a Super Admin is shown for each engine's update: how it installs and what follows. */
const INSTALL: Record<string, (v: string) => Pick<EngineUpdate, 'steps' | 'effects' | 'deploy' | 'notes'>> = {
  playwright: (v) => ({
    steps: [`cd src/Backend && npm install playwright@${v}`, 'npx playwright install'],
    effects: [
      'Takes a few minutes, because Playwright also downloads new Chromium, Firefox and WebKit builds.',
      `Tests already running keep the current version. Restart the backend afterwards to start using ${v}.`,
    ],
    deploy: `Deployed backend: set the base image in src/Backend/Dockerfile to mcr.microsoft.com/playwright:v${v}-jammy and playwright to ${v} in src/Backend/package.json, then push.`,
    notes: 'https://github.com/microsoft/playwright/releases',
  }),
  mobilewright: (v) => ({
    steps: [`cd src/Backend && npm install mobilewright@${v}`],
    effects: [`Restart the backend afterwards to start using ${v}.`],
    deploy: `Deployed backend: set mobilewright to ${v} in src/Backend/package.json, then push.`,
    notes: 'https://www.npmjs.com/package/mobilewright?activeTab=versions',
  }),
  k6: (v) => ({
    steps: [`download k6-v${v}-windows-amd64.zip from github.com/grafana/k6`, `check its SHA-256 against k6-v${v}-checksums.txt`],
    effects: ['Used from the next load test, with no restart.'],
    deploy: `Deployed backend: set K6_VERSION to ${v} in src/Backend/Dockerfile, then push.`,
    notes: 'https://github.com/grafana/k6/releases',
  }),
};

/** Builds the engine list a spec serves; starts with every engine current. */
export class EngineListBuilder {
  private readonly engines: Engine[] = [
    { id: 'playwright', name: 'Playwright', purpose: 'Records and plays back web tests in Chromium, Firefox and WebKit.', version: '1.66.0' },
    {
      id: 'mobilewright',
      name: 'Mobilewright',
      purpose: 'Records and plays back mobile tests on Android and iOS devices.',
      version: '1.1.0',
      server: { name: 'mobilecli', version: '1.0.27' },
    },
    { id: 'k6', name: 'k6', purpose: 'Runs load and performance tests: virtual users, ramp-up and response times per URL.', version: '2.4.0' },
  ];

  /** Sets the installed version of engine `id`. */
  installed(id: string, version: string | null): this {
    this.find(id).version = version;
    return this;
  }

  /**
   * Gives engine `id` a newer release. `audience` is who is asking: the
   * server sends a Super Admin how to apply it, everyone else only the version
   * and kind.
   */
  withUpdate(id: string, latest: string, kind: UpdateKind, audience: 'superAdmin' | 'user' = 'superAdmin'): this {
    const base = { latest, kind };
    this.find(id).update = audience === 'user' ? base : { ...base, advice: ADVICE[kind], ...INSTALL[id](latest) };
    return this;
  }

  /** The response body for GET /api/testrunner/engines. */
  build(): { engines: Engine[] } {
    return { engines: structuredClone(this.engines) };
  }

  private find(id: string): Engine {
    const engine = this.engines.find((e) => e.id === id);
    if (!engine) throw new Error(`no engine "${id}" in the test data`);
    return engine;
  }
}

/** Shorthand for `new EngineListBuilder()`. */
export const engineList = () => new EngineListBuilder();
