import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { checkSurfaceInvariants } from '../model/invariants';
import { deriveSurfaces } from '../model/surfaces';
import { fromProjectJson } from '../model/project';
import { installTestHook } from './hook';

// T18: __solid.perf() and the generated 50-room fixture.

describe('__solid.perf()', () => {
  beforeEach(() => {
    window.requestAnimationFrame = () => 0;
  });

  it('records the time of each pointer and key event, and resets', () => {
    const hook = installTestHook(window);
    hook.perf({ reset: true });
    window.dispatchEvent(new Event('pointermove'));
    window.dispatchEvent(new Event('keydown'));
    const p = hook.perf();
    expect(p.events.map((e) => e.kind)).toEqual(['pointermove', 'keydown']);
    for (const e of p.events) expect(e.ms).toBeGreaterThanOrEqual(0);
    expect(p.frames).toEqual([]);
    expect(hook.perf({ reset: true }).events).toEqual([]);
    expect(hook.perf().events).toEqual([]);
  });

  // A window of its own, so hooks that earlier tests put on `window` add no measures here.
  function freshWindow(): Window {
    const frame = document.createElement('iframe');
    document.body.append(frame);
    const w = frame.contentWindow!;
    w.requestAnimationFrame = () => 0;
    return w;
  }

  it('records nothing, and makes no measures, before the first perf() call', () => {
    performance.clearMeasures();
    const w = freshWindow();
    const hook = installTestHook(w);
    w.dispatchEvent(new Event('pointermove'));
    w.dispatchEvent(new Event('keydown'));
    expect(
      performance.getEntriesByType('measure').filter((m) => m.name.startsWith('solid:')),
    ).toEqual([]);
    expect(hook.perf().events).toEqual([]);
  });

  it('perf({reset:true}) clears the solid: measures as well as the events', () => {
    performance.clearMeasures();
    const w = freshWindow();
    const hook = installTestHook(w);
    hook.perf();
    w.dispatchEvent(new Event('pointerdown'));
    const solid = () =>
      performance.getEntriesByType('measure').filter((m) => m.name.startsWith('solid:'));
    expect(solid()).toHaveLength(1);
    expect(hook.perf().events).toHaveLength(1);
    hook.perf({ reset: true });
    expect(solid()).toEqual([]);
    expect(hook.perf().events).toEqual([]);
  });

  it('hands out copies, so a caller cannot change what is recorded', () => {
    const hook = installTestHook(window);
    hook.perf({ reset: true });
    window.dispatchEvent(new Event('pointerdown'));
    hook.perf().events.length = 0;
    expect(hook.perf().events).toHaveLength(1);
  });
});

describe('e2e/fixtures/rooms-50.solid.json', () => {
  const text = readFileSync(resolve('e2e/fixtures/rooms-50.solid.json'), 'utf8');

  it('is what scripts/make-fixture-50.mjs generates', () => {
    expect(() =>
      execFileSync('node', ['scripts/make-fixture-50.mjs', '--check'], { stdio: 'pipe' }),
    ).not.toThrow();
  });

  it('has 50 rooms, no invariant violations and the generated partner count', () => {
    const parsed = fromProjectJson(text);
    expect('error' in parsed).toBe(false);
    if ('error' in parsed) return;
    const model = parsed.model;
    expect(model.rooms).toHaveLength(50);
    expect(checkSurfaceInvariants(model)).toEqual([]);
    const partnered = deriveSurfaces(model).all.filter((s) => s.partners.length > 0);
    // 5x5 grid, 2 storeys: 40 shared walls per storey and 25 floor/ceiling pairs, two faces each.
    expect(partnered).toHaveLength(2 * (2 * 40 + 25));
  });
});
