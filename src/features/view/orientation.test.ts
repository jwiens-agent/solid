import { Vector3 } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cameraController } from '../../canvas/camera';
import { registry } from '../../core/registry';
import { createInitialState, type AppState } from '../../core/state';
import { getState, initStore } from '../../core/store';
import { canUndo } from '../../core/history';
import { box, modelOf } from '../../model/testFixtures';
import './commands';

const dir = () => cameraController.direction(new Vector3()).toArray();
const origin = { x: 0, y: 0, z: 0 };

function withModel(extra: Partial<AppState> = {}) {
  const s = createInitialState();
  initStore({
    ...s,
    project: {
      ...s.project,
      model: modelOf(box(10, 20, 4, 4, 0, 3, 'a'), box(40, 0, 2, 2, 0, 2, 'b')),
    },
    ...extra,
  });
}

describe('T10 view commands', () => {
  beforeEach(() => {
    // Reduced motion: the views change at once, so the tests need no clock.
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    initStore(createInitialState());
    cameraController.home();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('all view commands run in idle and pastePreview (D23)', () => {
    const ids = [
      'setOrientation',
      'top',
      'bottom',
      'front',
      'back',
      'left',
      'right',
      'home',
      'orbitToSelection',
    ];
    for (const id of ids)
      expect(registry.get(`view.${id}`)?.modes).toEqual(['idle', 'pastePreview']);
  });

  it('has the default keys of §3.4: v t, v u, v f, v k, v l, v r, v h and f', () => {
    const keys = (id: string) => registry.get(id)?.defaultKeys;
    expect(keys('view.top')).toEqual(['v t']);
    expect(keys('view.bottom')).toEqual(['v u']);
    expect(keys('view.front')).toEqual(['v f']);
    expect(keys('view.back')).toEqual(['v k']);
    expect(keys('view.left')).toEqual(['v l']);
    expect(keys('view.right')).toEqual(['v r']);
    expect(keys('view.home')).toEqual(['v h']);
    expect(keys('view.orbitToSelection')).toEqual(['f']);
  });

  it('each named view looks along its direction (Front: from -y toward +y)', () => {
    const want: Record<string, number[]> = {
      top: [0, 0, -1],
      bottom: [0, 0, 1],
      front: [0, 1, 0],
      back: [0, -1, 0],
      left: [1, 0, 0],
      right: [-1, 0, 0],
    };
    for (const [name, d] of Object.entries(want)) {
      expect(registry.run(`view.${name}`)).toEqual({ ran: true });
      const got = dir();
      d.forEach((v, i) => expect(got[i]).toBeCloseTo(v, 12));
    }
  });

  it('top has north (+y) up on the screen', () => {
    registry.run('view.top');
    expect(cameraController.info(origin).up).toEqual({ x: 0, y: 1, z: 0 });
  });

  it('view.setOrientation takes a direction and normalises it', () => {
    expect(registry.run('view.setOrientation', { direction: { x: 0, y: 5, z: 0 } })).toEqual({
      ran: true,
    });
    expect(dir()).toEqual([0, 1, 0]);
    registry.run('view.setOrientation', { direction: { x: -1, y: 1, z: -1 } });
    const k = 1 / Math.sqrt(3);
    expect(dir()[0]).toBeCloseTo(-k, 12);
    expect(dir()[2]).toBeCloseTo(-k, 12);
  });

  it('view.setOrientation refuses bad arguments with bad-args', () => {
    const bad: unknown[] = [
      {},
      { direction: null },
      { direction: [0, 0, 1] },
      { direction: { x: 0, y: 0, z: 0 } },
      { direction: { x: NaN, y: 0, z: 1 } },
      { direction: { x: '1', y: 0, z: 0 } },
      { direction: { x: 1, y: 0 } },
      'top',
    ];
    for (const args of bad) {
      const r = registry.run('view.setOrientation', args);
      expect(r.ran, JSON.stringify(args)).toBe(false);
      expect(r.reason).toBe('bad-args');
      expect(r.message).toBeTruthy();
    }
  });

  it('without arguments view.setOrientation changes nothing', () => {
    const before = cameraController.position.toArray();
    registry.run('view.setOrientation');
    expect(cameraController.position.toArray()).toEqual(before);
  });

  it('turns about the selection centre, else the model centre, else the origin', () => {
    registry.run('view.front');
    expect(cameraController.target.toArray()).toEqual([0, 0, 0]); // empty model

    withModel();
    registry.run('view.front');
    expect(cameraController.target.toArray()).toEqual([26, 12, 1.5]); // whole model

    withModel({ selection: [{ kind: 'room', roomId: 'b' }] });
    registry.run('view.front');
    expect(cameraController.target.toArray()).toEqual([41, 1, 1]); // the selection
  });

  it('is not an undo step and changes no state', () => {
    withModel();
    const before = getState();
    registry.run('view.top');
    registry.run('view.orbitToSelection');
    expect(getState()).toBe(before);
    expect(canUndo()).toBe(false);
  });

  it('works during a paste preview', () => {
    withModel({
      mode: {
        kind: 'pastePreview',
        session: {
          strategy: 'adjacent',
          payload: {
            format: 'solid-clipboard',
            version: 1,
            rooms: [],
            bounds: { min: origin, max: origin },
          },
          state: null,
        },
      },
    });
    expect(registry.run('view.top')).toEqual({ ran: true });
    expect(registry.run('view.orbitToSelection')).toEqual({ ran: true });
    expect(dir()[2]).toBeCloseTo(-1, 9);
  });

  describe('view.orbitToSelection', () => {
    it('frames the origin on an empty model, keeping the direction', () => {
      cameraController.pan(80, 80, 600);
      const d = dir();
      expect(registry.run('view.orbitToSelection')).toEqual({ ran: true });
      expect(cameraController.target.toArray()).toEqual([0, 0, 0]);
      dir().forEach((v, i) => expect(v).toBeCloseTo(d[i] ?? 0, 9));
      expect(Number.isFinite(cameraController.distance())).toBe(true);
    });

    it('frames the selected room, not the whole model', () => {
      withModel({ selection: [{ kind: 'room', roomId: 'b' }] });
      registry.run('view.orbitToSelection');
      const t = cameraController.target.toArray();
      expect(t[0]).toBeCloseTo(41, 9);
      expect(t[1]).toBeCloseTo(1, 9);
      expect(t[2]).toBeCloseTo(1, 9);
    });

    it('frames the whole model when nothing is selected', () => {
      withModel();
      registry.run('view.orbitToSelection');
      expect(cameraController.target.x).toBeGreaterThan(10);
      expect(cameraController.target.x).toBeLessThan(40);
    });
  });
});
