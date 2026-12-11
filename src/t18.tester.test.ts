import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('T18 fixture (tester)', () => {
  it('generator --check says the committed fixture matches', () => {
    expect(() =>
      execFileSync('node', ['scripts/make-fixture-50.mjs', '--check'], { stdio: 'pipe' }),
    ).not.toThrow();
  });

  it('has 50 rooms with unique ids on 2 storeys', () => {
    const d = JSON.parse(readFileSync('e2e/fixtures/rooms-50.solid.json', 'utf8')) as {
      rooms: { id: string; base: number }[];
    };
    expect(d.rooms).toHaveLength(50);
    expect(new Set(d.rooms.map((r) => r.id)).size).toBe(50);
    expect(new Set(d.rooms.map((r) => r.base)).size).toBe(2);
  });
});
