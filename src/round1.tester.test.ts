// @vitest-environment node
// Tester-written checks for T1 round 1 (architect CHANGES 1-6).
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const json = (p: string) => JSON.parse(read(p));
const ENGINES = '^22.22.2 || ^24.15.0 || >=26.0.0';

describe('round 1 change 1: browser version printed', () => {
  it('smoke spec prints browser.version() beside the WebGL renderer', () => {
    expect(read('e2e/smoke.spec.ts')).toMatch(/browser \$\{browser\.version\(\)\}, WebGL renderer/);
  });
});

describe('round 1 change 2: keymap is self-contained', () => {
  const pkg = json('packages/keymap/package.json');
  const cfg = read('packages/keymap/vitest.config.ts').replace(/\/\/.*/g, '');
  it('has its own node-environment vitest config without React or alias', () => {
    expect(cfg).toContain("environment: 'node'");
    expect(cfg).toContain("'test/**/*.test.ts'");
    expect(cfg).not.toMatch(/react|alias/i);
  });
  it('test script is plain vitest run; vitest and typescript are devDependencies; no dependencies', () => {
    expect(pkg.scripts.test).toBe('vitest run');
    expect(Object.keys(pkg.devDependencies).sort()).toEqual([
      'jsdom', // T5: the DOM adapter and storage tests run in jsdom
      'typescript',
      'vitest',
    ]);
    expect(Object.keys(pkg.dependencies ?? {})).toEqual([]);
  });
  it('root vitest config reuses packages/keymap as a project', () => {
    expect(read('vitest.config.ts')).toContain("'packages/keymap'");
  });
});

describe('round 1 change 3: per-browser output and failure-only upload', () => {
  const scripts = json('package.json').scripts as Record<string, string>;
  const pw = read('playwright.config.ts');
  for (const p of ['firefox', 'chromium', 'chrome']) {
    it(`${p}: report dir and outputDir are per project`, () => {
      expect(scripts[`e2e:${p}`]).toContain(`PLAYWRIGHT_HTML_OUTPUT_DIR=playwright-report/${p}`);
      expect(pw).toContain(`outputDir: 'test-results/${p}'`);
    });
  }
  it('ci uploads both folders on failure only, retention 7 days', () => {
    const ci = read('.github/workflows/ci.yml');
    const step = ci.split('Upload Playwright')[1] ?? '';
    expect(step).toContain('if: failure()');
    expect(step).toContain('playwright-report/');
    expect(step).toContain('test-results/');
    expect(step).toContain('retention-days: 7');
  });
});

describe('round 1 change 4: node engines', () => {
  it('engines.node and README agree; CI is Node 24 only, no matrix', () => {
    expect(json('package.json').engines.node).toBe(ENGINES);
    expect(read('README.md')).toContain(ENGINES);
    const ci = read('.github/workflows/ci.yml');
    expect(ci).not.toContain('matrix');
    expect(ci).toMatch(/node-version(-file)?:/);
  });
});

describe('round 1 change 5: TSImportType in the keymap boundary', () => {
  const lint = (code: string) => {
    try {
      execFileSync(
        'npx',
        ['eslint', '--stdin', '--stdin-filename', 'packages/keymap/src/index.ts'],
        {
          input: code,
          cwd: new URL('..', import.meta.url),
          encoding: 'utf8',
          stdio: 'pipe',
        },
      );
      return { status: 0, out: '' };
    } catch (e) {
      const err = e as { status: number; stdout: string };
      return { status: err.status, out: err.stdout };
    }
  };
  it('rejects typeof import() of a path outside the package', () => {
    const r = lint("export type A = typeof import('../../../src/App');\n");
    expect(r.status).toBe(1);
    expect(r.out).toContain('A11');
  });
  it('rejects a bare package in an import() type', () => {
    expect(lint("export type R = typeof import('react');\n").status).toBe(1);
  });
  it('accepts a local import() type (control)', () => {
    expect(lint("export type L = typeof import('./other.js');\n").status).toBe(0);
  });
});

describe('round 1 change 6: owner guide', () => {
  const guide = read('docs/tasks/t_6c78d758/OWNER_GUIDE.md');
  it('states 28 tests, PR-to-main trigger, docs-only skip, and where CI times are', () => {
    expect(guide).toContain('28 tests');
    expect(guide).toMatch(/pull requests to `main`/);
    expect(guide).toMatch(/skips changes that touch only/);
    expect(guide).toMatch(/Checks tab/);
  });
});
