// @vitest-environment node
// T5 repository-document checks. They read files outside packages/keymap/, so they live in the root
// project: the package's own tests must pass on a copy of packages/keymap/ alone (SPEC A11).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

describe('T5 task documents', () => {
  it('OWNER_GUIDE says caller clears its own indicator and tester does not run AC6', () => {
    const guide = read('docs/tasks/t_af0452c7/OWNER_GUIDE.md');
    expect(guide).toMatch(/onEnd/);
    expect(guide).toMatch(/matcher\.cancel\(\)/);
    expect(guide).not.toMatch(/tester (runs|will run) AC6/i);
  });
  it('TEST_HANDOFF asks for a Chromium re-run', () => {
    expect(read('docs/tasks/t_af0452c7/TEST_HANDOFF.md')).toMatch(/Chromium/);
  });
});
