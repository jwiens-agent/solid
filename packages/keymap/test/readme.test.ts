// @vitest-environment jsdom
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { stripTypeScriptTypes } from 'node:module';
import { describe, expect, it } from 'vitest';
import * as keymap from '../src/index.js';

const read = (rel: string): string =>
  readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');
const readme = read('../README.md');

/** Fenced code blocks: [language, code]. */
function blocks(md: string): [string, string][] {
  return [...md.matchAll(/^```(\w*)\n([\s\S]*?)^```$/gm)].map((m) => [m[1]!, m[2]!]);
}

/** The text under a `### \`name\`` heading, up to the next heading. */
function section(name: string): string | null {
  const m = new RegExp(`^#{1,6} \`${name}\`\\s*$`, 'm').exec(readme);
  if (!m) return null;
  const rest = readme.slice(m.index + m[0].length);
  const next = /^#{1,6} /m.exec(rest);
  return next ? rest.slice(0, next.index) : rest;
}

describe('README API reference', () => {
  const names = Object.keys(keymap).sort();

  it('knows the runtime exports (guards the test itself)', () => {
    expect(names).toEqual(
      expect.arrayContaining([
        'BindingTable',
        'GestureTable',
        'attachKeymap',
        'createRecorder',
        'createLocalStorageStore',
      ]),
    );
    expect(names.length).toBeGreaterThan(20);
  });

  it.each(names)('has a heading for the export %s', (name) => {
    const body = section(name);
    expect(body, `README.md has no heading "### \`${name}\`"`).not.toBeNull();
    expect(body!.trim().length).toBeGreaterThan(10);
  });

  it('documents opts.contexts in the BindingTable entry (D34)', () => {
    const body = section('BindingTable')!;
    expect(body).toContain('opts.contexts');
    expect(body).toMatch(/no default shortcut/);
    expect(body).toMatch(/throws/);
  });

  it('documents the rule on shared shortcuts and conflicts', () => {
    expect(readme).toMatch(/same keys twice in ONE context is a conflict/);
    expect(readme).toMatch(/One shortcut in several contexts is allowed/);
  });
});

describe('README examples run', () => {
  it('documents only the tarball install (npm cannot install from a repo subfolder)', () => {
    const shell = blocks(readme).filter(([lang]) =>
      ['sh', 'bash', 'shell', 'console'].includes(lang),
    );
    expect(shell.length).toBeGreaterThan(0);
    for (const [, code] of shell) {
      expect(code).not.toMatch(/npm install github:/);
      expect(code).not.toMatch(/git\+/);
    }
    expect(readme).toMatch(/npm pack -w @solid\/keymap/);
    expect(readme).toMatch(/subfolder/);
  });

  const ts_ = blocks(readme).filter(([lang]) => lang === 'ts');

  it('has the examples the docs promise', () => {
    expect(ts_.length).toBeGreaterThanOrEqual(6);
  });

  it.each(ts_.map((b, i) => [i + 1, b[1]] as const))('ts example %i', async (_i, code) => {
    const js = stripTypeScriptTypes(
      code.replace(/^import\s+\{([^}]*)\}\s+from\s+'@solid\/keymap';?/gm, 'const {$1} = __keymap;'),
    );
    expect(js).not.toMatch(/\bimport\b/);
    const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor as new (
      ...a: string[]
    ) => (...args: unknown[]) => Promise<void>;
    localStorage.clear();
    const run = new AsyncFunction('__keymap', 'assert', js);
    await run(keymap, assert);
  });

  it('every JSON example in the README is a valid keymap file', () => {
    const json = blocks(readme).filter(([lang]) => lang === 'json');
    expect(json.length).toBeGreaterThan(0);
    for (const [, code] of json) {
      expect(() => keymap.parseOverrides(code)).not.toThrow();
      expect(keymap.parseOverrides(code)['view.front']).toEqual([]);
    }
  });
});

describe('examples/vanilla.html', () => {
  const html = read('../examples/vanilla.html');

  it('imports the built package and only names that exist', () => {
    const m = /import\s*\{([^}]*)\}\s*from\s*'([^']+)'/.exec(html);
    expect(m).not.toBeNull();
    expect(m![2]).toBe('../dist/index.js');
    const imported = m![1]!
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    expect(imported.length).toBeGreaterThan(0);
    for (const name of imported) expect(Object.keys(keymap), name).toContain(name);
  });

  it('its script runs against the package and reacts to keys', async () => {
    document.body.innerHTML = html.slice(html.indexOf('<body>'), html.indexOf('<script'));
    const script = /<script type="module">([\s\S]*?)<\/script>/.exec(html)![1]!;
    const body = script.replace(
      /import\s*\{([^}]*)\}\s*from\s*'[^']+';?/,
      'const {$1} = __keymap;',
    );
    const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor as new (
      ...a: string[]
    ) => (...args: unknown[]) => Promise<void>;
    localStorage.clear();
    await new AsyncFunction('__keymap', body)(keymap);
    const key = (init: KeyboardEventInit, el: Element | Document = document.body) =>
      el.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }));
    const status = () => document.getElementById('status')!.textContent;
    key({ code: 'KeyZ', key: 'z', ctrlKey: true });
    expect(status()).toBe('run edit.undo (Ctrl+z)');
    key({ code: 'KeyS', key: 's' });
    expect(status()).toBe('pending: s ...');
    key({ code: 'KeyR', key: 'r' });
    expect(status()).toBe('run view.front (s r)');
    key({ code: 'Delete', key: 'Delete' }, document.getElementById('field')!);
    expect(status()).toBe('run view.front (s r)'); // typing in the field runs nothing
  });
});
