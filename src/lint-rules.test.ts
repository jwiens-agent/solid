import { ESLint } from 'eslint';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// Runs the repo's real ESLint config on in-memory code, as if it lived at the given path.
const root = path.resolve(import.meta.dirname, '..');
const eslint = new ESLint({ cwd: root });

async function messages(code: string, file: string) {
  const [result] = await eslint.lintText(code, { filePath: path.join(root, file) });
  return result?.messages.map((m) => m.ruleId) ?? [];
}

describe('rule C: keymap independence (A11)', () => {
  it('rejects a relative import that leaves the package', async () => {
    const ids = await messages("import '../../../src/App';\n", 'packages/keymap/src/index.ts');
    expect(ids).toContain('local/keymap-boundary');
  });

  it('rejects a bare dependency in src', async () => {
    const ids = await messages("import 'react';\n", 'packages/keymap/src/index.ts');
    expect(ids).toContain('local/keymap-boundary');
  });

  it('allows imports inside the package, node: built-ins, and vitest in tests', async () => {
    expect(
      await messages("import './other.js';\nexport {};\n", 'packages/keymap/src/index.ts'),
    ).toEqual([]);
    expect(
      await messages("import 'node:path';\nexport {};\n", 'packages/keymap/src/index.ts'),
    ).toEqual([]);
    expect(
      await messages(
        "import { it } from 'vitest';\nimport '../src/index.js';\nexport { it };\n",
        'packages/keymap/test/x.test.ts',
      ),
    ).toEqual([]);
  });

  it('rejects a type-only import() type that leaves the package', async () => {
    const ids = await messages(
      "export type App = typeof import('../../../src/App');\n",
      'packages/keymap/src/index.ts',
    );
    expect(ids).toContain('local/keymap-boundary');
  });

  it('allows an import() type that stays inside the package', async () => {
    const ids = await messages(
      "export type Other = typeof import('./other.js');\n",
      'packages/keymap/src/index.ts',
    );
    expect(ids).not.toContain('local/keymap-boundary');
  });

  it('rejects vitest in src', async () => {
    const ids = await messages("import 'vitest';\n", 'packages/keymap/src/index.ts');
    expect(ids).toContain('local/keymap-boundary');
  });
});

describe('rule B: only commands change state', () => {
  it('rejects write imports from the store in ui files', async () => {
    const ids = await messages(
      "import { replaceState } from '../core/store';\nreplaceState;\n",
      'src/ui/X.tsx',
    );
    expect(ids).toContain('no-restricted-imports');
  });

  it('allows the read-only store API in ui files', async () => {
    const ids = await messages(
      "import { useAppState, getState, subscribe } from '../core/store';\nexport { useAppState, getState, subscribe };\n",
      'src/ui/X.tsx',
    );
    expect(ids).not.toContain('no-restricted-imports');
  });

  it('rejects the history module in canvas files', async () => {
    const ids = await messages("import '../core/history';\n", 'src/canvas/X.ts');
    expect(ids).toContain('no-restricted-imports');
  });

  it('allows commands.ts files to import the store', async () => {
    const ids = await messages(
      "import { replaceState } from '../../core/store';\nreplaceState;\n",
      'src/features/edit/commands.ts',
    );
    expect(ids).not.toContain('no-restricted-imports');
  });
});

describe('rule B: the command context is internal to src/core', () => {
  it('rejects createContext and undo imported from core/context in ui files', async () => {
    const ids = await messages(
      "import { createContext, undo } from '../core/context';\ncreateContext;\nundo;\n",
      'src/ui/X.tsx',
    );
    expect(ids).toContain('no-restricted-imports');
  });

  it('allows installUiPort from core/context', async () => {
    const ids = await messages(
      "import { installUiPort } from '../core/context';\ninstallUiPort;\n",
      'src/ui/X.tsx',
    );
    expect(ids).not.toContain('no-restricted-imports');
  });

  it('allows commands.ts files to import createContext and undo', async () => {
    const ids = await messages(
      "import { createContext, undo } from '../../core/context';\ncreateContext;\nundo;\n",
      'src/features/x/commands.ts',
    );
    expect(ids).not.toContain('no-restricted-imports');
  });

  it('rejects a dynamic import() of store, history and context in ui files', async () => {
    for (const mod of ['context', 'store', 'history', 'context.ts']) {
      const ids = await messages(
        `export async function f() {\n  return await import('../core/${mod}');\n}\n`,
        'src/ui/X.tsx',
      );
      expect(ids, mod).toContain('no-restricted-syntax');
    }
  });

  it('allows other dynamic imports, and dynamic imports in commands.ts files', async () => {
    expect(
      await messages("export const f = () => import('../core/registry');\n", 'src/ui/X.tsx'),
    ).not.toContain('no-restricted-syntax');
    expect(
      await messages(
        "export const f = () => import('../../core/context');\n",
        'src/features/x/commands.ts',
      ),
    ).not.toContain('no-restricted-syntax');
  });
});
