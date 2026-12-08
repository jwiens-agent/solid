import path from 'node:path';
import { builtinModules } from 'node:module';
import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const keymapRoot = path.resolve(import.meta.dirname, 'packages/keymap');

/**
 * Rule C (A11): nothing under packages/keymap imports from outside the package.
 * Relative imports must resolve inside packages/keymap. Bare imports are not allowed except
 * Node built-ins (the package has no dependencies). Tests may also import vitest.
 */
const keymapBoundary = {
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      outside: 'packages/keymap must not import from outside the package (A11): "{{source}}".',
      bare: 'packages/keymap has no dependencies (A11): "{{source}}" is not allowed here.',
    },
  },
  create(context) {
    const file = context.filename;
    const isConfig = file === path.join(keymapRoot, 'vitest.config.ts');
    const isTest = file.startsWith(path.join(keymapRoot, 'test') + path.sep);
    const check = (node, source) => {
      if (typeof source !== 'string') return;
      if (source.startsWith('.')) {
        const target = path.resolve(path.dirname(file), source);
        if (target !== keymapRoot && !target.startsWith(keymapRoot + path.sep)) {
          context.report({ node, messageId: 'outside', data: { source } });
        }
        return;
      }
      const builtin = source.startsWith('node:') || builtinModules.includes(source);
      const testTool = (isTest && source === 'vitest') || (isConfig && source === 'vitest/config');
      if (!builtin && !testTool) {
        context.report({ node, messageId: 'bare', data: { source } });
      }
    };
    const fromSource = (node) => {
      if (node.source) check(node, node.source.value);
    };
    return {
      ImportDeclaration: fromSource,
      ExportAllDeclaration: fromSource,
      ExportNamedDeclaration: fromSource,
      ImportExpression: (node) => check(node, node.source.value),
      // `typeof import('../../../src/App')` in a type position.
      TSImportType: (node) => check(node, node.argument?.literal?.value),
    };
  },
};

/**
 * Rule B (D3, A12): UI, canvas, keyboard, prefs, clipboard and feature files other than
 * commands.ts may read state and call the registry, but not write state.
 */
const readOnlyStore = [
  {
    group: ['**/core/store', '**/core/store.*'],
    allowImportNames: ['useAppState', 'getState', 'subscribe'],
    message: 'Only commands change state (rule B): import only useAppState, getState or subscribe.',
  },
  {
    group: ['**/core/context', '**/core/context.*'],
    allowImportNames: ['installUiPort'],
    message:
      'Only commands change state (rule B): the command context and undo/redo are internal to src/core (only installUiPort may be imported).',
  },
  {
    group: ['**/core/history', '**/core/history.*'],
    message: 'Only commands change state (rule B): history is internal to src/core.',
  },
];

export default tseslint.config(
  {
    ignores: ['node_modules', '**/dist', 'playwright-report', 'test-results', '**/*.tsbuildinfo'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: { globals: { ...globals.browser } },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: reactHooks.configs.recommended.rules,
  },
  {
    files: ['*.{js,ts}', 'scripts/**', 'e2e/**'],
    languageOptions: { globals: { ...globals.node } },
  },
  {
    files: [
      'src/ui/**/*.{ts,tsx}',
      'src/canvas/**/*.{ts,tsx}',
      'src/keyboard/**/*.{ts,tsx}',
      'src/prefs/**/*.{ts,tsx}',
      'src/clipboard/**/*.{ts,tsx}',
      'src/features/**/*.{ts,tsx}',
    ],
    ignores: ['src/features/**/commands.ts', '**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', { patterns: readOnlyStore }],
      // no-restricted-imports does not see import(): close the lazy-loading gap (rule B).
      'no-restricted-syntax': [
        'error',
        {
          selector: 'ImportExpression[source.value=/core.(store|history|context)(\\.[a-z]+)?$/]',
          message:
            'Only commands change state (rule B): core/store, core/history and core/context cannot be loaded with import().',
        },
      ],
    },
  },
  {
    files: ['packages/keymap/**/*.ts'],
    plugins: { local: { rules: { 'keymap-boundary': keymapBoundary } } },
    rules: { 'local/keymap-boundary': 'error' },
  },
);
