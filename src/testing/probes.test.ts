import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createInitialState } from '../core/state';
import { initStore } from '../core/store';
import { addRoom } from '../model/ops';
import type { Vec3 } from '../model/types';
import { setScreenPointProbe } from '../canvas/sceneSync';
import { installTestHook, screenOf } from './hook';
import { probeNames, registerProbe } from './probes';

// T29: __solid.probe(), registerProbe() and __solid.screenOf().

describe('probes', () => {
  beforeEach(() => {
    window.requestAnimationFrame = () => 0;
  });

  it("returns a registered probe's value and passes the arguments through", () => {
    const hook = installTestHook(window);
    const off = registerProbe('t29.add', (a: number, b: number) => a + b);
    try {
      expect(hook.probe('t29.add', 2, 3)).toBe(5);
      expect(probeNames()).toContain('t29.add');
    } finally {
      off();
    }
  });

  it('throws a clear error for an unknown name, and after the probe is removed', () => {
    const hook = installTestHook(window);
    expect(() => hook.probe('t29.nope')).toThrow(/unknown probe "t29\.nope"/);
    const off = registerProbe('t29.gone', () => 1);
    off();
    expect(() => hook.probe('t29.gone')).toThrow(/unknown probe "t29\.gone"/);
  });

  it('a later registration replaces the earlier one; a stale remover leaves it alone', () => {
    const hook = installTestHook(window);
    const offOld = registerProbe('t29.swap', () => 'old');
    const offNew = registerProbe('t29.swap', () => 'new');
    offOld();
    try {
      expect(hook.probe('t29.swap')).toBe('new');
    } finally {
      offNew();
    }
  });
});

describe('screenOf and screenPoint go through the registered projector', () => {
  beforeEach(() => {
    window.requestAnimationFrame = () => 0;
    setScreenPointProbe(null);
  });
  afterEach(() => setScreenPointProbe(null));

  it('return exactly what the registered projector returns', () => {
    const hook = installTestHook(window);
    const seen: unknown[] = [];
    setScreenPointProbe((p) => {
      seen.push(p);
      return { x: p.x * 10 + 1, y: p.z * 10 + 2 };
    });
    expect(hook.screenOf({ x: 1, y: 2, z: 3 })).toEqual({ x: 11, y: 32 });
    expect(screenOf({ x: 4, y: 0, z: 5 })).toEqual({ x: 41, y: 52 });
    expect(seen).toEqual([
      { x: 1, y: 2, z: 3 },
      { x: 4, y: 0, z: 5 },
    ]);
  });

  it('screenPoint projects the face centre through the same projector', () => {
    const hook = installTestHook(window);
    initStore({
      ...createInitialState(),
      project: {
        ...createInitialState().project,
        model: addRoom(createInitialState().project.model, {
          id: 'A',
          name: 'A',
          x: 0,
          y: 0,
          width: 4,
          depth: 2,
          base: 0,
          height: 3,
        }),
      },
    });
    const seen: Vec3[] = [];
    setScreenPointProbe((p) => {
      seen.push(p);
      return { x: 7, y: 9 };
    });
    expect(hook.screenPoint('A', 'top')).toEqual({ x: 7, y: 9 });
    expect(seen).toHaveLength(1);
    expect(seen[0]!.z).toBeCloseTo(3, 6);
    // A face that does not exist never reaches the projector.
    expect(hook.screenPoint('nope', 'top')).toBeNull();
    expect(seen).toHaveLength(1);
  });

  it('both return null with no projector registered, and after it is cleared', () => {
    const hook = installTestHook(window);
    expect(hook.screenOf({ x: 0, y: 0, z: 0 })).toBeNull();
    expect(hook.screenPoint('A', 'top')).toBeNull();
    setScreenPointProbe(() => ({ x: 1, y: 1 }));
    expect(hook.screenOf({ x: 0, y: 0, z: 0 })).not.toBeNull();
    setScreenPointProbe(null);
    expect(hook.screenOf({ x: 0, y: 0, z: 0 })).toBeNull();
  });
});
