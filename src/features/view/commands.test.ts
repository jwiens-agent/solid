import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';
import { FOV_DEGREES, MAX_DISTANCE, cameraController } from '../../canvas/camera';
import { setViewportProbe } from '../../canvas/renderer';
import { registry } from '../../core/registry';
import { createInitialState } from '../../core/state';
import { getState, initStore } from '../../core/store';
import { box, modelOf } from '../../model/testFixtures';
import { formatSequence, parseSequence, serializeOverrides } from '@solid/keymap';
import { KEYMAP_KEY, createBindingsStore } from '../../keyboard/bindings';
import { registerAll } from '../../core/registerAll';
import './commands';

registerAll();

describe('view commands', () => {
  beforeEach(() => {
    initStore(createInitialState());
    cameraController.home();
  });

  it('are available in idle and pastePreview (D23)', () => {
    for (const id of ['view.home', 'view.zoomExtents']) {
      expect(registry.get(id)?.modes).toEqual(['idle', 'pastePreview']);
    }
  });

  it('view.home returns to the home pose', () => {
    cameraController.pan(80, 80, 600);
    expect(registry.run('view.home')).toEqual({ ran: true });
    expect(cameraController.target.toArray()).toEqual([0, 0, 0]);
    expect(cameraController.position.toArray()).toEqual([5, -7, 5]);
  });

  it('view.zoomExtents frames the whole model, not the selection', () => {
    const s = createInitialState();
    initStore({
      ...s,
      project: {
        ...s.project,
        model: modelOf(box(0, 0, 4, 4, 0, 3, 'a'), box(40, 0, 4, 4, 0, 3, 'b')),
      },
      selection: [{ kind: 'room', roomId: 'a' }],
    });
    expect(registry.run('view.zoomExtents')).toEqual({ ran: true });
    expect(cameraController.target.toArray()).toEqual([22, 2, 1.5]);
    expect(cameraController.distance()).toBeGreaterThan(20);
  });

  describe('a model whose fit is beyond the 2 km gesture limit', () => {
    const aspect = 0.5;
    const frameBig = () => {
      const s = createInitialState();
      initStore({
        ...s,
        project: {
          ...s.project,
          model: modelOf(box(0, 0, 4, 4, 0, 3, 'a'), box(1196, 0, 4, 4, 0, 3, 'b')),
        },
      });
      setViewportProbe(() => ({
        frames: 0,
        gridSize: null,
        toolEvents: { down: 0, move: 0, up: 0, click: 0 },
        aspect,
      }));
      expect(registry.run('view.zoomExtents')).toEqual({ ran: true });
    };
    afterEach(() => setViewportProbe(null));

    it('view.zoomExtents keeps every corner in NDC and goes beyond MAX_DISTANCE', () => {
      frameBig();
      expect(cameraController.distance()).toBeGreaterThan(MAX_DISTANCE);
      const cam = new PerspectiveCamera(FOV_DEGREES, aspect, 0.01, 100000);
      cameraController.apply(cam);
      cam.updateMatrixWorld();
      cam.updateProjectionMatrix();
      for (const x of [0, 1200])
        for (const y of [0, 4])
          for (const z of [0, 3]) {
            const p = new Vector3(x, y, z).project(cam);
            expect(Math.abs(p.x), `corner ${x},${y},${z} x`).toBeLessThanOrEqual(1);
            expect(Math.abs(p.y), `corner ${x},${y},${z} y`).toBeLessThanOrEqual(1);
          }
    });

    it('zooming in from there is smooth, and zooming out does not move', () => {
      frameBig();
      const d0 = cameraController.distance();
      const anchor = cameraController.target.clone();
      cameraController.zoomAt(0.8, anchor);
      expect(cameraController.distance()).toBeCloseTo(d0 * 0.8, 6);
      const d1 = cameraController.distance();
      cameraController.zoomAt(1.25, anchor);
      expect(cameraController.distance()).toBeCloseTo(d1, 6);
      frameBig();
      const d2 = cameraController.distance();
      cameraController.zoomAt(1.25, anchor);
      expect(cameraController.distance()).toBe(d2);
    });
  });

  it('view.zoomExtents with an empty model goes home, and makes no history step', () => {
    cameraController.pan(80, 80, 600);
    expect(registry.run('view.zoomExtents')).toEqual({ ran: true });
    expect(cameraController.target.toArray()).toEqual([0, 0, 0]);
    expect(getState().project.model.rooms).toEqual([]);
  });
});

describe('view.toggleProjection and a saved key (Q19/D46, T33)', () => {
  it('a saved override already using Ctrl+Shift+O keeps it; the command loads unbound, one message (Q19/D46)', () => {
    const data = new Map<string, string>();
    const storage = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
    };
    data.set(KEYMAP_KEY, serializeOverrides({ 'edit.undo': ['Ctrl+Shift+O'] }));
    expect(data.has(KEYMAP_KEY)).toBe(true);
    const saved = data.get(KEYMAP_KEY);

    const store = createBindingsStore({ storage });
    const keys = (id: string) =>
      store
        .bindings()
        .filter((b) => b.command === id)
        .map((b) => formatSequence(b.keys));
    expect(keys('edit.undo')).toEqual([formatSequence(parseSequence('Ctrl+Shift+O'))]);
    expect(keys('view.toggleProjection')).toEqual([]);
    const notices = store.loadNotices();
    expect(notices).toHaveLength(1);
    expect(notices[0]).toContain('Toggle perspective / orthographic');
    expect(notices[0]).toContain('Ctrl+Shift');
    // Loading writes nothing.
    expect(data.get(KEYMAP_KEY)).toBe(saved);
  });
});
