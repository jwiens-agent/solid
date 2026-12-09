// A11 standalone check: pack @solid/keymap, install it in a fresh project outside the repo,
// import it in Node, and assert it has no runtime dependencies.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const run = (args, cwd) => execFileSync(npm, args, { cwd, encoding: 'utf8' });

const work = mkdtempSync(path.join(tmpdir(), 'keymap-standalone-'));
try {
  run(['run', 'build', '-w', '@solid/keymap'], repo);
  const packed = run(['pack', '-w', '@solid/keymap', '--pack-destination', work, '--json'], repo);
  const tarball = path.join(work, JSON.parse(packed)[0].filename);

  const consumer = path.join(work, 'consumer');
  mkdirSync(consumer);
  writeFileSync(
    path.join(consumer, 'package.json'),
    JSON.stringify({ name: 'consumer', private: true, type: 'module' }),
  );
  run(['install', '--no-audit', '--no-fund', tarball], consumer);

  // parseSequence (T3) is checked when present; parseGestureChord (T20) is required.
  const probe = `
    import * as keymap from '@solid/keymap';
    if (typeof keymap.VERSION !== 'string') throw new Error('VERSION missing');
    if (typeof keymap.parseSequence === 'function') {
      const seq = keymap.parseSequence('Ctrl+Z');
      if (!Array.isArray(seq) || seq.length !== 1) throw new Error('parseSequence("Ctrl+Z") failed');
    }
    const g = keymap.parseGestureChord('Shift+Middle');
    if (g.button !== 'middle' || !g.shift || g.ctrl) throw new Error('parseGestureChord failed');
    if (keymap.formatGestureChord(g) !== 'Shift+Middle') throw new Error('formatGestureChord failed');
    console.log('imported @solid/keymap ' + keymap.VERSION);
  `;
  const out = execFileSync(process.execPath, ['--input-type=module', '-e', probe], {
    cwd: consumer,
    encoding: 'utf8',
  });
  process.stdout.write(out);

  const pkg = JSON.parse(
    readFileSync(path.join(consumer, 'node_modules/@solid/keymap/package.json'), 'utf8'),
  );
  const deps = Object.keys(pkg.dependencies ?? {});
  if (deps.length > 0) throw new Error(`@solid/keymap must have no dependencies, found: ${deps}`);
  console.log('check:keymap OK (no dependencies)');
} catch (error) {
  console.error('check:keymap FAILED:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  rmSync(work, { recursive: true, force: true });
}
