// @vitest-environment node
// Tester-written checks for T1 (criteria 1, 3, 6): ci.yml against PLAN 3.7 and scaffold files.
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const json = (p: string) => JSON.parse(read(p));

describe('ci.yml matches PLAN 3.7 (criterion 1)', () => {
  const ci = read('.github/workflows/ci.yml');
  const on = ci.split(/^permissions:/m)[0];

  it('triggers on pull_request to main only', () => {
    expect(on).toMatch(/^on:\n {2}pull_request:\n {4}branches: \[main\]/m);
    for (const t of ['push', 'schedule', 'workflow_dispatch'])
      expect(on).not.toMatch(new RegExp(`^ {2}${t}:`, 'm'));
  });
  it('has paths-ignore, concurrency and read-only permissions', () => {
    expect(on).toContain("- '**/*.md'");
    expect(on).toContain("- 'docs/**'");
    expect(ci).toContain('group: ci-${{ github.event.pull_request.number || github.ref }}');
    expect(ci).toContain('cancel-in-progress: true');
    expect(ci).toMatch(/permissions:\n {2}contents: read/);
  });
  it('has exactly one job `ci` on ubuntu-latest with a 10 minute timeout, no matrix', () => {
    const jobs = ci.split(/^jobs:\n/m)[1] ?? '';
    expect(jobs.match(/^ {2}[\w-]+:/gm)).toEqual(['  ci:']);
    expect(jobs).toContain('runs-on: ubuntu-latest');
    expect(jobs).toContain('timeout-minutes: 10');
    expect(ci).not.toMatch(/matrix:|macos|windows/i);
  });
  it('runs the steps in order', () => {
    const order = [
      'actions/checkout',
      'node-version: 24',
      'cache: npm',
      'run: npm ci',
      'run: npm run typecheck',
      'run: npm run lint',
      'run: npm test',
      'run: npm run build',
      'run: npm run check:keymap',
      'path: ~/.cache/ms-playwright',
      'npx playwright install --with-deps firefox',
      'npx playwright install-deps firefox',
      'xvfb-run',
      'run: npm run e2e:firefox',
      'run: npm run e2e:chrome',
      'actions/upload-artifact',
    ];
    let at = -1;
    for (const s of order) {
      const i = ci.indexOf(s, at + 1);
      expect(i, `step "${s}" after previous`).toBeGreaterThan(at);
      at = i;
    }
  });
  it('keys the Playwright cache on OS and version, and picks install by cache hit', () => {
    expect(ci).toMatch(
      /key: playwright-\$\{\{ runner\.os \}\}-\$\{\{ steps\.pw\.outputs\.version \}\}/,
    );
    expect(ci).toMatch(/cache-hit != 'true'[\s\S]*install --with-deps firefox/);
    expect(ci).toMatch(/cache-hit == 'true'[\s\S]*install-deps firefox/);
    expect(ci).toContain('sudo apt-get install -y xvfb');
  });
  it('runs Chrome e2e even after Firefox fails, uploads report on failure for 7 days', () => {
    expect(ci).toMatch(/e2e \(Chrome\)\n {8}if: \$\{\{ !cancelled\(\) \}\}/);
    expect(ci).toMatch(
      /if: failure\(\)[\s\S]*path: \|[\s\S]*playwright-report\/[\s\S]*test-results\/[\s\S]*retention-days: 7/,
    );
  });
});

describe('scaffold files (PLAN T1 Build)', () => {
  it('root package.json: workspaces, engines, scripts', () => {
    const p = json('package.json');
    expect(p.workspaces).toEqual(['packages/*']);
    expect(p.engines.node).toBe('^22.22.2 || ^24.15.0 || >=26.0.0');
    for (const s of [
      'dev',
      'build',
      'preview',
      'typecheck',
      'lint',
      'test',
      'test:keymap',
      'check:keymap',
      'e2e:firefox',
      'e2e:chromium',
      'e2e:chrome',
    ])
      expect(p.scripts, s).toHaveProperty(s);
    expect(p.scripts.typecheck).toBe('tsc -b');
    expect(p.scripts.lint).toContain('prettier --check');
    expect(p.scripts.preview).toContain('--port 4173 --strictPort');
  });
  it('.nvmrc is 24 and .gitignore lists build output', () => {
    expect(read('.nvmrc').trim()).toBe('24');
    const g = read('.gitignore').split('\n');
    for (const e of ['node_modules', 'dist', 'playwright-report', 'test-results', '*.tsbuildinfo'])
      expect(g).toContain(e);
  });
  it('all listed files exist', () => {
    for (const f of [
      'tsconfig.json',
      'tsconfig.app.json',
      'tsconfig.node.json',
      'vite.config.ts',
      'vitest.config.ts',
      'eslint.config.js',
      '.prettierrc',
      'playwright.config.ts',
      'scripts/check-keymap-standalone.mjs',
      'scripts/e2e-firefox.mjs',
      'index.html',
      'src/main.tsx',
      'src/App.tsx',
      'src/ui/Toolbar.tsx',
      'src/canvas/Viewport.tsx',
      'src/ui/Inspector.tsx',
      'src/ui/StatusBar.tsx',
      'src/ui/ComboPanel.tsx',
      'src/ui/DialogHost.tsx',
      'e2e/smoke.spec.ts',
      'packages/keymap/package.json',
      'packages/keymap/tsconfig.json',
      'packages/keymap/src/index.ts',
      'packages/keymap/test/index.test.ts',
      'packages/keymap/README.md',
      'README.md',
    ])
      expect(existsSync(new URL(`../${f}`, import.meta.url)), f).toBe(true);
  });
  it('@solid/keymap has no dependencies and an exports map to dist', () => {
    const k = json('packages/keymap/package.json');
    expect(k.name).toBe('@solid/keymap');
    expect(k.type).toBe('module');
    expect(k.dependencies ?? {}).toEqual({});
    expect(JSON.stringify(k.exports)).toContain('dist/index.js');
    expect(JSON.stringify(k.exports)).toContain('.d.ts');
    expect(k.scripts).toHaveProperty('build');
    expect(k.scripts).toHaveProperty('test');
  });
  it('playwright config follows 3.7', () => {
    const c = read('playwright.config.ts');
    expect(c).toContain('workers: 2');
    expect(c).toContain('retries: 0');
    expect(c).toContain('forbidOnly');
    expect(c).toContain("channel: 'chrome'");
    expect(c).toContain('--strictPort');
  });
});

describe('A11 lint boundary (criterion 3)', () => {
  const lint = (code: string, file: string) => {
    try {
      execFileSync('npx', ['eslint', '--stdin', '--stdin-filename', file], {
        input: code,
        cwd: new URL('..', import.meta.url),
        encoding: 'utf8',
        stdio: 'pipe',
      });
      return { status: 0, out: '' };
    } catch (e) {
      const err = e as { status: number; stdout: string };
      return { status: err.status, out: err.stdout };
    }
  };
  it('rejects a relative import leaving packages/keymap', () => {
    const r = lint(
      "import '../../../src/App';\nexport const VERSION = '0.0.0';\n",
      'packages/keymap/src/index.ts',
    );
    expect(r.status).toBe(1);
    expect(r.out).toContain('A11');
  });
  it('rejects a package dependency in packages/keymap', () => {
    const r = lint(
      "import 'react';\nexport const VERSION = '0.0.0';\n",
      'packages/keymap/src/index.ts',
    );
    expect(r.status).toBe(1);
    expect(r.out).toContain('has no dependencies');
  });
  it('accepts the clean file (control)', () => {
    expect(lint("export const VERSION = '0.0.0';\n", 'packages/keymap/src/index.ts').status).toBe(
      0,
    );
  });
  it('rule B rejects importing a mutator from the store', () => {
    const r = lint(
      "import { replaceState } from '../core/store';\nexport { replaceState };\n",
      'src/ui/Tmp.tsx',
    );
    expect(r.status).toBe(1);
    expect(r.out).toContain('no-restricted-imports');
  });
});
