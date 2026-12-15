import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { PerspectiveCamera, Scene, Vector3 } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as history from '../core/history';
import { createContext } from '../core/context';
import { registerAll } from '../core/registerAll';
import { registry } from '../core/registry';
import { createInitialState } from '../core/state';
import { getState, initStore } from '../core/store';
import { addRoom, setTypeOverride } from '../model/ops';
import { deriveSurfaces } from '../model/surfaces';
import type { SurfaceType } from '../model/types';
import { installTestHook } from '../testing/hook';
import { HeightPrompt } from '../ui/HeightPrompt';
import { Legend } from './Legend';
import {
  SURFACE_COLORS,
  SceneSync,
  projectToRect,
  projectWorld,
  setScreenPointProbe,
} from './sceneSync';
import { drawBoxTool, resetDraw, getDrawState } from './tools/drawBox';
import { bindPickHost } from './picking';
import { getDragPreview, selectTool } from './tools/select';

registerAll();

const box = (id: string, x: number, base = 0) => ({
  id,
  name: id,
  x,
  y: 0,
  width: 4,
  depth: 3,
  base,
  height: 3,
});

function setModel(
  fn: (
    m: ReturnType<typeof getState>['project']['model'],
  ) => ReturnType<typeof getState>['project']['model'],
) {
  act(() => {
    createContext().transact('test', fn);
  });
}

let scene: Scene;
let sync: SceneSync;
const invalidate = vi.fn();

beforeEach(() => {
  initStore(createInitialState());
  history.clear();
  resetDraw();
  scene = new Scene();
  invalidate.mockClear();
  sync = new SceneSync(scene, invalidate);
});
afterEach(() => {
  sync.dispose();
  cleanup();
  resetDraw();
});

const colorOf = (id: string) => sync.faces().find((f) => f.surfaceId === id)?.color;

describe('SceneSync (AC1, AC3 colours)', () => {
  it('draws six faces per room, coloured by effective type', () => {
    expect(sync.faces()).toHaveLength(0);
    setModel((m) => addRoom(m, box('A', 0)));
    expect(sync.faces()).toHaveLength(6);
    expect(colorOf('A:bottom')).toBe(SURFACE_COLORS.floor);
    expect(colorOf('A:top')).toBe(SURFACE_COLORS.roof);
    for (const f of ['north', 'south', 'east', 'west']) {
      expect(colorOf(`A:${f}`)).toBe(SURFACE_COLORS.externalWall);
    }
    expect(invalidate).toHaveBeenCalled();
  });

  it('takes colours from deriveSurfaces: shared walls internal, a stacked top a ceiling', () => {
    setModel((m) => addRoom(addRoom(addRoom(m, box('A', 0)), box('B', 4)), box('U', 0, 3)));
    const set = deriveSurfaces(getState().project.model);
    for (const s of set.all) expect(colorOf(s.id), s.id).toBe(SURFACE_COLORS[s.type.effective]);
    expect(colorOf('A:east')).toBe(SURFACE_COLORS.internalWall);
    expect(colorOf('B:west')).toBe(SURFACE_COLORS.internalWall);
    expect(colorOf('A:top')).toBe(SURFACE_COLORS.ceiling);
  });

  it('highlights selected surfaces and whole selected rooms, and follows the selection', () => {
    setModel((m) => addRoom(addRoom(m, box('A', 0)), box('B', 4)));
    expect(sync.highlighted()).toEqual([]);
    act(() => createContext().setSelection([{ kind: 'surface', roomId: 'A', face: 'north' }]));
    expect(sync.highlighted()).toEqual(['A:north']);
    act(() => createContext().setSelection([{ kind: 'room', roomId: 'B' }]));
    expect(sync.highlighted().sort()).toEqual(
      ['bottom', 'top', 'north', 'south', 'east', 'west'].map((f) => `B:${f}`).sort(),
    );
    // Highlights do not count as face meshes, and survive a rebuild of the rooms.
    expect(sync.faces()).toHaveLength(12);
    setModel((m) => addRoom(m, box('C', 9)));
    expect(sync.highlighted()).toHaveLength(6);
    act(() => createContext().setSelection([]));
    expect(sync.highlighted()).toEqual([]);
  });

  it('has five distinct colours, one per type', () => {
    expect(new Set(Object.values(SURFACE_COLORS)).size).toBe(5);
  });

  it('marks overridden faces only, and the colour follows the override', () => {
    setModel((m) => addRoom(m, box('A', 0)));
    expect(sync.markerCount()).toBe(0);
    setModel((m) => setTypeOverride(m, 'A', 'north', 'roof'));
    expect(sync.markerCount()).toBe(1);
    expect(colorOf('A:north')).toBe(SURFACE_COLORS.roof);
  });

  it('follows undo and redo, and rebuilds only when the rooms change', () => {
    setModel((m) => addRoom(m, box('A', 0)));
    act(() => {
      createContext().setTool('drawBox');
    });
    expect(sync.faces()).toHaveLength(6);
    act(() => {
      registry.run('edit.undo');
    });
    expect(sync.faces()).toHaveLength(0);
    act(() => {
      registry.run('edit.redo');
    });
    expect(sync.faces()).toHaveLength(6);
  });

  it('draws a preview while drawing and removes it on cancel, and dispose empties the scene', () => {
    expect(scene.children).toHaveLength(2);
    registry.run('room.drawBox');
    const e = (x: number, y: number) => ({
      x,
      y,
      ground: { x: x / 10, y: y / 10 },
      button: 0,
      ctrlKey: false,
      altKey: false,
      shiftKey: false,
      metaKey: false,
    });
    act(() => {
      drawBoxTool.pointerDown?.(e(0, 0));
      drawBoxTool.pointerMove?.(e(40, 30));
    });
    // Footprint: edges only.
    expect(scene.children[1]?.children).toHaveLength(1);
    act(() => {
      drawBoxTool.pointerUp?.(e(40, 30));
    });
    expect(getDrawState().phase).toBe('height');
    expect(scene.children[1]?.children).toHaveLength(2);
    act(() => resetDraw());
    expect(scene.children[1]?.children).toHaveLength(0);
    sync.dispose();
    expect(scene.children).toHaveLength(0);
  });
});

describe('projectToRect and the registered projector', () => {
  const rect = { left: 10, top: 20, width: 640, height: 360 };
  // Non-default aspect, near, far and zoom, so the check is not an accident of the defaults.
  function camera(): PerspectiveCamera {
    const c = new PerspectiveCamera(37, rect.width / rect.height, 0.3, 60);
    c.zoom = 1.6;
    c.position.set(9, 7, 6);
    c.up.set(0, 0, 1);
    c.lookAt(2, 1.5, 1.2);
    c.updateMatrixWorld();
    c.updateProjectionMatrix();
    return c;
  }

  it('matches Vector3.project within 0.5 px for a room corner', () => {
    setModel((m) => addRoom(m, box('A', 0)));
    const c = camera();
    const top = deriveSurfaces(getState().project.model).get('A:top')!;
    let checked = 0;
    for (const corner of top.vertices) {
      const ndc = new Vector3(corner.x, corner.y, corner.z).project(c);
      expect(Math.abs(ndc.z)).toBeLessThanOrEqual(1);
      const got = projectToRect(corner, c, rect);
      expect(got).not.toBeNull();
      expect(Math.abs(got!.x - (rect.left + ((ndc.x + 1) / 2) * rect.width))).toBeLessThan(0.5);
      expect(Math.abs(got!.y - (rect.top + ((1 - ndc.y) / 2) * rect.height))).toBeLessThan(0.5);
      checked++;
    }
    expect(checked).toBe(4);
  });

  it('puts the aim point at the canvas centre whatever the zoom', () => {
    const c = camera();
    const p = projectToRect({ x: 2, y: 1.5, z: 1.2 }, c, rect)!;
    expect(p.x).toBeCloseTo(rect.left + rect.width / 2, 3);
    expect(p.y).toBeCloseTo(rect.top + rect.height / 2, 3);
  });

  it('is null beyond far, in front of near, and behind the camera', () => {
    const c = camera();
    const dir = new Vector3(2 - 9, 1.5 - 7, 1.2 - 6).normalize();
    const at = (d: number) => ({ x: 9 + dir.x * d, y: 7 + dir.y * d, z: 6 + dir.z * d });
    expect(projectToRect(at(10), c, rect)).not.toBeNull();
    expect(projectToRect(at(61), c, rect)).toBeNull();
    expect(projectToRect(at(0.1), c, rect)).toBeNull();
    expect(projectToRect(at(-5), c, rect)).toBeNull();
    expect(projectToRect({ x: NaN, y: 0, z: 0 }, c, rect)).toBeNull();
  });

  it('a point in front of the camera but off the canvas gives out-of-canvas coordinates', () => {
    const c = camera();
    const dir = new Vector3(2 - 9, 1.5 - 7, 1.2 - 6).normalize();
    const side = new Vector3().crossVectors(dir, new Vector3(0, 0, 1)).normalize();
    const p = projectToRect(
      { x: 9 + dir.x * 10 + side.x * 8, y: 7 + dir.y * 10 + side.y * 8, z: 6 + dir.z * 10 },
      c,
      rect,
    );
    expect(p).not.toBeNull();
    expect(p!.x < rect.left || p!.x > rect.left + rect.width).toBe(true);
  });

  it('projectWorld is null without a viewport and goes through the projector when one is set', () => {
    const origin = { x: 0, y: 0, z: 0 };
    expect(projectWorld(origin)).toBeNull();
    setScreenPointProbe((p) => ({ x: p.x + 1, y: p.y + 2 }));
    expect(projectWorld(origin)).toEqual({ x: 1, y: 2 });
    setScreenPointProbe(null);
    expect(projectWorld(origin)).toBeNull();
  });
});

describe('surface drag preview hides the stored room (m1)', () => {
  // Same oblique view as select.test: (40, 100) is the middle of A's east wall.
  const DIR = { x: -0.2, y: 1, z: -0.5 };
  const rayAt = (px: number, py: number) => {
    const h = { x: px / 10, y: 1.5, z: 1.5 + (100 - py) / 10 };
    return { origin: { x: h.x - 30 * DIR.x, y: h.y - 30 * DIR.y, z: h.z - 30 * DIR.z }, dir: DIR };
  };
  const ev = (x: number, y: number) => ({
    x,
    y,
    ground: null,
    button: 0,
    ctrlKey: false,
    altKey: false,
    shiftKey: false,
    metaKey: false,
  });

  afterEach(() => {
    selectTool.cancel?.();
    bindPickHost(null);
  });

  it('hides the changed room while dragging, and shows it after release or Esc', () => {
    setModel((m) => addRoom(addRoom(m, box('A', 0)), box('B', 10)));
    bindPickHost({ rayAt, groundAt: () => null });
    expect(sync.hiddenRooms()).toEqual([]);
    for (const end of ['esc', 'up'] as const) {
      act(() => createContext().setSelection([{ kind: 'surface', roomId: 'A', face: 'east' }]));
      act(() => {
        selectTool.pointerDown?.(ev(40, 100));
        selectTool.pointerMove?.(ev(41, 100));
        selectTool.pointerMove?.(ev(64, 100));
      });
      expect(getDragPreview()).not.toBeNull();
      expect(sync.hiddenRooms()).toEqual(['A']); // B is unchanged and stays visible
      act(() => {
        if (end === 'up') selectTool.pointerUp?.(ev(64, 100));
        else
          window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
      });
      expect(getDragPreview()).toBeNull();
      expect(sync.hiddenRooms()).toEqual([]);
    }
  });
});

describe('test hook surfaces()', () => {
  it('returns plain JSON surfaces and no violations', () => {
    const hook = installTestHook(window);
    setModel((m) => addRoom(addRoom(m, box('A', 0)), box('B', 4)));
    const r = hook.surfaces();
    expect(r.violations).toEqual([]);
    expect(r.surfaces).toHaveLength(12);
    const east = r.surfaces.find((s) => s.id === 'A:east')!;
    expect(east.boundary).toBe('surface');
    expect(east.type.effective).toBe('internalWall');
    expect(east.partners[0]?.surfaceId).toBe('B:west');
    expect(JSON.parse(JSON.stringify(r))).toEqual(r);
    expect(hook.surfaces().surfaces.find((s) => s.id === 'A:bottom')?.boundary).toBe('ground');
    expect(typeof hook.screenPoint).toBe('function');
  });
});

describe('Legend', () => {
  it('lists every type with its colour', () => {
    render(<Legend />);
    const items = screen.getByTestId('legend').querySelectorAll('li');
    expect([...items].map((li) => li.dataset.type)).toEqual([
      'floor',
      'externalWall',
      'internalWall',
      'ceiling',
      'roof',
    ]);
    for (const li of items) {
      const type = li.dataset.type as SurfaceType;
      expect(li.querySelector('span')?.dataset.swatch).toBe(
        `#${SURFACE_COLORS[type].toString(16).padStart(6, '0')}`,
      );
    }
  });
});

describe('HeightPrompt (AC1, AC4)', () => {
  function toHeightPhase() {
    registry.run('room.drawBox');
    const e = (x: number) => ({
      x,
      y: x,
      ground: { x: x / 10, y: x / 10 },
      button: 0,
      ctrlKey: false,
      altKey: false,
      shiftKey: false,
      metaKey: false,
    });
    act(() => {
      drawBoxTool.pointerDown?.(e(0));
      drawBoxTool.pointerUp?.(e(0));
      drawBoxTool.pointerDown?.(e(50));
    });
  }

  it('shows only in the height phase, focused, with the default height', () => {
    render(<HeightPrompt />);
    expect(screen.queryByTestId('height-prompt')).toBeNull();
    toHeightPhase();
    const input = screen.getByTestId('height-input') as HTMLInputElement;
    expect(input.value).toBe("10'");
    expect(document.activeElement).toBe(input);
  });

  it('Enter confirms the typed height and the room is added', () => {
    render(<HeightPrompt />);
    toHeightPhase();
    const input = screen.getByTestId('height-input');
    fireEvent.change(input, { target: { value: "12'" } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(getState().project.model.rooms[0]?.height).toBe(3.6576);
    expect(screen.queryByTestId('height-prompt')).toBeNull();
  });

  it('a bad height shows an alert and keeps the prompt; Esc cancels with no room', () => {
    render(<HeightPrompt />);
    toHeightPhase();
    const input = screen.getByTestId('height-input');
    fireEvent.change(input, { target: { value: 'zzz' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(screen.getByRole('alert').textContent).toMatch(/Cannot read/);
    expect(getState().project.model.rooms).toHaveLength(0);
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.queryByTestId('height-prompt')).toBeNull();
    expect(getState().tool).toBe('select');
    expect(history.undoDepth()).toBe(0);
  });
});
