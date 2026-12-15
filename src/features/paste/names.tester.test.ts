// Tester (T31 Q23): the registered paste side commands carry axis words, no compass words.
import { describe, expect, it } from 'vitest';
import { registerAll } from '../../core/registerAll';
import { registry } from '../../core/registry';

registerAll();

describe('paste side commands (Q23)', () => {
  it('names and descriptions use left/right/back/front with axis signs, no compass word', () => {
    const side = (s: string) => registry.list().find((c) => c.id === `paste.side.${s}`)!;
    expect(side('left').name).toBe('Paste side left (−x)');
    expect(side('right').name).toBe('Paste side right (+x)');
    expect(side('back').name).toBe('Paste side back (+y)');
    expect(side('front').name).toBe('Paste side front (−y)');
    for (const c of registry.list().filter((c) => c.id.startsWith('paste.'))) {
      expect(`${c.name} ${c.description}`, c.id).not.toMatch(/\b(north|south|east|west)\b/i);
    }
  });
});
