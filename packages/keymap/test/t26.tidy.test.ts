import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const read = (rel: string): string =>
  readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');

describe('T26 keymap tidy-ups (tester)', () => {
  it('AC1: round-5 test asserts no onEnd and still pending between the two focus moves', () => {
    const src = read('./t5.round5.test.ts');
    const between = src.slice(src.indexOf('ib.focus();'), src.indexOf('ii.focus();'));
    expect(between).toContain('expect(h.onEnd).not.toHaveBeenCalled()');
    expect(between).toContain('expect(m.pending()).not.toBeNull()');
  });

  it('AC2: README documents moved hosts and iframes in the DOM adapter section', () => {
    const readme = read('../README.md');
    expect(readme).toMatch(/does not follow a host that is moved between nested shadow roots/);
    expect(readme).toMatch(/detach function and attach again/);
    expect(readme).toMatch(/Iframes are not observed/);
    expect(readme).toMatch(/Attach inside the iframe's own window/);
  });

  it('AC3: T5 owner guide runs from the checkout root, not a worktree', () => {
    const guide = read('../../../docs/tasks/t_af0452c7/OWNER_GUIDE.md');
    expect(guide).not.toContain('.worktrees/t_af0452c7');
    expect(guide).toMatch(/^cd \/Users\/jwiens\/hermes-workspace\/repos\/solid\s+#/m);
  });

  it('AC3: T5 test report numbering and CI run link are fixed', () => {
    const rep = read('../../../docs/tasks/t_af0452c7/TEST_REPORT.md');
    expect(rep).toMatch(/3 Chromium replay, 4 exact-head CI/);
    expect(rep).toMatch(/detach test is covered on its own/);
    expect(rep).toContain('/actions/runs/48402210216');
  });
});
