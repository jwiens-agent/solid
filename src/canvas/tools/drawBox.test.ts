import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import * as history from '../../core/history';
import { registerAll } from '../../core/registerAll';
import { registry } from '../../core/registry';
import { createInitialState } from '../../core/state';
import { getState, initStore } from '../../core/store';
import { createRoom } from '../../model/room';
import {
  attachDrawBoxKeys,
  cancelDraw,
  confirmHeight,
  defaultHeightText,
  drawBoxTool,
  footprint,
  getDrawState,
  parseHeight,
  pickTopElevation,
  previewBox,
  resetDraw,
  setHeightText,
} from './drawBox';
import { bindPickHost, type PickHost } from '../picking';
import { getTool, type ToolPointerEvent } from './types';

registerAll();

const ev = (x: number, y: number, ground: { x: number; y: number } | null): ToolPointerEvent => ({
  x,
  y,
  ground,
  button: 0,
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  metaKey: false,
});

/** Screen pixels map to metres 1:0.1, so (100, 50) is the ground point (10, 5). */
const at = (x: number, y: number) => ev(x, y, { x: x / 10, y: y / 10 });

beforeEach(() => {
  initStore(createInitialState());
  history.clear();
  resetDraw();
  bindPickHost(null);
});
afterEach(() => {
  resetDraw();
  bindPickHost(null);
});

function activate() {
  registry.run('room.drawBox', undefined, 'test');
}

describe('registration', () => {
  it('registers the tool, and room.drawBox without arguments activates it', () => {
    expect(getTool('drawBox')).toBe(drawBoxTool);
    expect(registry.get('room.drawBox')?.defaultKeys).toEqual(['b']);
    expect(registry.get('room.drawBox')?.toolbar).toBeDefined();
    activate();
    expect(getState().tool).toBe('drawBox');
  });
});

describe('two clicks then a height (AC1)', () => {
  it('walks idle, down, second, height and adds one room', () => {
    activate();
    drawBoxTool.pointerDown?.(at(100, 100));
    expect(getDrawState().phase).toBe('down');
    drawBoxTool.pointerUp?.(at(100, 100));
    expect(getDrawState().phase).toBe('second');
    drawBoxTool.pointerMove?.(at(150, 130));
    expect(getDrawState().b).toEqual({ x: 15, y: 13 });
    drawBoxTool.pointerDown?.(at(200, 160));
    expect(getDrawState().phase).toBe('height');
    expect(getDrawState().heightText).toBe(defaultHeightText());
    setHeightText("12'");
    expect(confirmHeight()).toBe(true);

    const rooms = getState().project.model.rooms;
    expect(rooms).toHaveLength(1);
    expect(rooms[0]).toMatchObject({ x: 10, y: 10, width: 10, depth: 6, base: 0, height: 3.6576 });
    expect(getState().tool).toBe('select');
    expect(getDrawState().phase).toBe('idle');
    expect(history.undoDepth()).toBe(1);
  });

  it('a press and drag makes the footprint without a second click', () => {
    activate();
    drawBoxTool.pointerDown?.(at(200, 160));
    drawBoxTool.pointerMove?.(at(150, 100));
    drawBoxTool.pointerUp?.(at(100, 100));
    expect(getDrawState().phase).toBe('height');
    expect(footprint(getDrawState().a!, getDrawState().b!)).toEqual({
      x: 10,
      y: 10,
      width: 10,
      depth: 6,
    });
  });

  it('ignores a second corner with no width or depth, and a drag to nothing resets', () => {
    activate();
    drawBoxTool.pointerDown?.(at(100, 100));
    drawBoxTool.pointerUp?.(at(100, 100));
    drawBoxTool.pointerDown?.(at(100, 200)); // same x: no width
    expect(getDrawState().phase).toBe('second');
    drawBoxTool.pointerDown?.(at(110, 110));
    expect(getDrawState().phase).toBe('height');
    resetDraw();
    drawBoxTool.pointerDown?.(at(100, 100));
    drawBoxTool.pointerUp?.(at(100, 130)); // dragged straight down: no width
    expect(getDrawState().phase).toBe('idle');
  });

  it('only the left button draws', () => {
    activate();
    drawBoxTool.pointerDown?.({ ...at(100, 100), button: 2 });
    expect(getDrawState().phase).toBe('idle');
  });

  it('a click in the height phase confirms with the typed height', () => {
    activate();
    drawBoxTool.pointerDown?.(at(0, 0));
    drawBoxTool.pointerUp?.(at(0, 0));
    drawBoxTool.pointerDown?.(at(50, 50));
    setHeightText('2.5');
    drawBoxTool.pointerDown?.(at(60, 60));
    expect(getState().project.model.rooms[0]?.height).toBeCloseTo(2.5 * 0.3048, 6);
  });
});

describe('height validation', () => {
  it('parses in the project units, refuses zero, negatives and nonsense', () => {
    expect(parseHeight("12'")).toEqual({ ok: true, metres: 3.6576 });
    expect(parseHeight('0').ok).toBe(false);
    expect(parseHeight('-3').ok).toBe(false);
    expect(parseHeight('tall').ok).toBe(false);
  });

  it('a refused height stays in the prompt and adds nothing', () => {
    activate();
    drawBoxTool.pointerDown?.(at(0, 0));
    drawBoxTool.pointerUp?.(at(0, 0));
    drawBoxTool.pointerDown?.(at(50, 50));
    setHeightText('abc');
    expect(confirmHeight()).toBe(false);
    expect(getDrawState().phase).toBe('height');
    expect(getDrawState().error).toMatch(/Cannot read/);
    expect(getState().project.model.rooms).toHaveLength(0);
    setHeightText('10');
    expect(getDrawState().error).toBeNull();
  });

  it('SI projects use metres and a 3.05 m default (R5.1)', () => {
    const s = createInitialState();
    initStore({
      ...s,
      project: { ...s.project, settings: { ...s.project.settings, units: 'SI' } },
    });
    expect(defaultHeightText()).toBe('3.05 m');
    expect(parseHeight('2.4')).toEqual({ ok: true, metres: 2.4 });
  });
});

describe('Esc (AC4)', () => {
  it('leaving the tool by any route drops a half-made gesture (M1)', () => {
    activate();
    drawBoxTool.pointerDown?.(at(20, 10));
    expect(getDrawState().phase).toBe('down');
    registry.run('tool.select', undefined, 'test');
    expect(getDrawState().phase).toBe('idle');
    activate();
    drawBoxTool.pointerDown?.(at(20, 10));
    drawBoxTool.pointerUp?.(at(20, 10));
    drawBoxTool.pointerDown?.(at(60, 40));
    expect(getDrawState().phase).toBe('height');
    registry.run('tool.select', undefined, 'test');
    expect(getDrawState().phase).toBe('idle');
    expect(getState().project.model.rooms).toHaveLength(0);
  });

  it('cancels the drawing in every phase, leaves the tool and adds no undo step', () => {
    for (const steps of [0, 1, 2, 3]) {
      initStore(createInitialState());
      history.clear();
      resetDraw();
      activate();
      if (steps >= 1) drawBoxTool.pointerDown?.(at(0, 0));
      if (steps >= 2) drawBoxTool.pointerUp?.(at(0, 0));
      if (steps >= 3) drawBoxTool.pointerDown?.(at(50, 50));
      const stop = attachDrawBoxKeys(window);
      const e = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true, bubbles: true });
      document.body.dispatchEvent(e);
      stop();
      expect(e.defaultPrevented, `steps ${steps}`).toBe(true);
      expect(getDrawState().phase).toBe('idle');
      expect(getState().tool).toBe('select');
      expect(history.undoDepth()).toBe(0);
      expect(getState().project.model.rooms).toHaveLength(0);
    }
  });

  it('is left alone when another tool is active or a dialog is open', () => {
    const stop = attachDrawBoxKeys(window);
    const e = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
    window.dispatchEvent(e);
    expect(e.defaultPrevented).toBe(false);
    activate();
    initStore({ ...getState(), dialog: 'prefs' });
    const e2 = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
    window.dispatchEvent(e2);
    stop();
    expect(e2.defaultPrevented).toBe(false);
  });

  it('leaves Esc alone during a paste preview (the preview owns it)', () => {
    activate();
    drawBoxTool.pointerDown?.(at(0, 0));
    drawBoxTool.pointerUp?.(at(0, 0));
    const before = getDrawState().phase;
    expect(before).not.toBe('idle');
    // Only the mode matters to the handler, so a stub session is enough.
    initStore({
      ...getState(),
      mode: { kind: 'pastePreview', session: {} as never },
    });
    const stop = attachDrawBoxKeys(window);
    const e = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true, bubbles: true });
    document.body.dispatchEvent(e);
    stop();
    expect(e.defaultPrevented).toBe(false);
    expect(getDrawState().phase).toBe(before);
    expect(getState().tool).toBe('drawBox');
  });

  it('cancelDraw and the tool cancel (lost pointer) both reset', () => {
    activate();
    drawBoxTool.pointerDown?.(at(0, 0));
    drawBoxTool.cancel?.();
    expect(getDrawState().phase).toBe('idle');
    expect(getState().tool).toBe('drawBox');
    cancelDraw();
    expect(getState().tool).toBe('select');
  });
});

describe('work plane (A2)', () => {
  const lower = createRoom({
    id: 'A',
    name: 'A',
    x: 0,
    y: 0,
    width: 4,
    depth: 3,
    base: 0,
    height: 3,
  });
  const ray = (x: number, y: number) => ({
    origin: { x, y, z: 20 },
    dir: { x: 0, y: 0, z: -1 },
  });

  it('pickTopElevation finds the nearest top under a ray, or null', () => {
    const upper = createRoom({
      id: 'B',
      name: 'B',
      x: 0,
      y: 0,
      width: 4,
      depth: 3,
      base: 3,
      height: 2,
    });
    expect(pickTopElevation([lower], ray(2, 1))).toBe(3);
    expect(pickTopElevation([lower, upper], ray(2, 1))).toBe(5);
    expect(pickTopElevation([lower], ray(9, 9))).toBeNull();
    expect(
      pickTopElevation([lower], { origin: { x: 2, y: 1, z: 20 }, dir: { x: 1, y: 0, z: 0 } }),
    ).toBeNull();
    // A ray pointing up never hits a top below it.
    expect(
      pickTopElevation([lower], { origin: { x: 2, y: 1, z: 20 }, dir: { x: 0, y: 0, z: 1 } }),
    ).toBeNull();
  });

  it('a wall that hides a lower roof gives the ground; an unhidden roof still stacks (D1)', () => {
    const tall = createRoom({
      id: 'T',
      name: 'T',
      x: 5,
      y: 0,
      width: 2,
      depth: 3,
      base: 0,
      height: 10,
    });
    // A ray from the east lands on lower's roof edge (x=4, z=3) when nothing is in the way.
    const onRoof = { origin: { x: 8, y: 1, z: 7 }, dir: { x: -1, y: 0, z: -1 } };
    expect(pickTopElevation([lower], onRoof)).toBe(3);
    // The taller room's east wall (x=7) is hit first, so it hides the roof: the ground.
    expect(pickTopElevation([lower, tall], onRoof)).toBeNull();
    // Straight down onto the roof, nothing hiding it: still stacks, edges included.
    expect(pickTopElevation([lower, tall], ray(2, 1))).toBe(3);
    expect(pickTopElevation([lower, tall], ray(4, 3))).toBe(3);
  });

  it('a first press on a roof sets the work plane to that top', () => {
    initStore({
      ...getState(),
      project: { ...getState().project, model: { ...getState().project.model, rooms: [lower] } },
    });
    const host: PickHost = {
      rayAt: (x, y) => ray(x / 10, y / 10),
      groundAt: (x, y, z) => (z === 3 ? { x: Math.round(x / 10), y: Math.round(y / 10) } : null),
    };
    bindPickHost(host);
    activate();
    drawBoxTool.pointerDown?.(at(20, 10));
    expect(getDrawState().base).toBe(3);
    drawBoxTool.pointerUp?.(at(20, 10));
    drawBoxTool.pointerDown?.(at(30, 20));
    setHeightText('3');
    confirmHeight();
    const rooms = getState().project.model.rooms;
    expect(rooms).toHaveLength(2);
    expect(rooms[1]).toMatchObject({ base: 3, x: 2, y: 1, width: 1, depth: 1 });
  });

  it('a press off every roof draws on the ground', () => {
    bindPickHost({ rayAt: () => ray(50, 50), groundAt: (x, y) => ({ x: x / 10, y: y / 10 }) });
    activate();
    drawBoxTool.pointerDown?.(at(20, 10));
    expect(getDrawState().base).toBe(0);
  });
});

describe('preview', () => {
  it('is a footprint until the height phase, then a box with the typed or default height', () => {
    expect(previewBox(getDrawState())).toBeNull();
    activate();
    drawBoxTool.pointerDown?.(at(0, 0));
    drawBoxTool.pointerMove?.(at(50, 30));
    expect(previewBox(getDrawState())).toEqual({
      x: 0,
      y: 0,
      width: 5,
      depth: 3,
      base: 0,
      height: null,
    });
    drawBoxTool.pointerUp?.(at(50, 30));
    expect(previewBox(getDrawState())?.height).toBe(3.048);
    setHeightText('4');
    expect(previewBox(getDrawState())?.height).toBeCloseTo(1.2192, 6);
    setHeightText('x');
    expect(previewBox(getDrawState())?.height).toBe(3.048);
  });
});

describe('the ground modifier (D39, T24 AC2)', () => {
  const lower = createRoom({
    id: 'A',
    name: 'A',
    x: 0,
    y: 0,
    width: 4,
    depth: 3,
    base: 0,
    height: 3,
  });
  const tall = createRoom({
    id: 'T',
    name: 'T',
    x: 5,
    y: 0,
    width: 2,
    depth: 3,
    base: 0,
    height: 10,
  });
  const down = { origin: { x: 2, y: 1, z: 20 }, dir: { x: 0, y: 0, z: -1 } };
  const edge = { origin: { x: 4, y: 3, z: 20 }, dir: { x: 0, y: 0, z: -1 } };
  const behindWall = { origin: { x: 8, y: 1, z: 7 }, dir: { x: -1, y: 0, z: -1 } };

  it('without the modifier: roof, roof edge, and a wall in front give 3, 3 and the ground', () => {
    expect(pickTopElevation([lower], down)).toBe(3);
    expect(pickTopElevation([lower], edge)).toBe(3);
    expect(pickTopElevation([lower, tall], behindWall)).toBeNull();
  });

  it('with the modifier all three give the ground', () => {
    expect(pickTopElevation([lower], down, true)).toBeNull();
    expect(pickTopElevation([lower], edge, true)).toBeNull();
    expect(pickTopElevation([lower, tall], behindWall, true)).toBeNull();
  });

  function setup(gestures: Record<string, string[]> = {}) {
    const s = getState();
    initStore({
      ...s,
      prefs: { ...s.prefs, gestures },
      project: { ...s.project, model: { ...s.project.model, rooms: [lower] } },
    });
    bindPickHost({
      rayAt: (x, y) => ({ origin: { x: x / 10, y: y / 10, z: 20 }, dir: { x: 0, y: 0, z: -1 } }),
      groundAt: (x, y) => ({ x: Math.round(x / 10), y: Math.round(y / 10) }),
    });
    activate();
  }
  const withKeys = (e: ToolPointerEvent, keys: Partial<ToolPointerEvent>) => ({ ...e, ...keys });

  it('Alt on the first press starts on the ground even over a roof', () => {
    setup();
    drawBoxTool.pointerDown?.(withKeys(at(20, 10), { altKey: true }));
    expect(getDrawState().base).toBe(0);
    expect(getDrawState().a).toEqual({ x: 2, y: 1 });
  });

  it('a plain first press over the roof still stacks', () => {
    setup();
    drawBoxTool.pointerDown?.(at(20, 10));
    expect(getDrawState().base).toBe(3);
  });

  it('a modifier that is not bound does nothing; Shift stacks', () => {
    setup();
    drawBoxTool.pointerDown?.(withKeys(at(20, 10), { shiftKey: true }));
    expect(getDrawState().base).toBe(3);
  });

  it('follows the rebinding: Ctrl+Shift grounds, Alt stacks', () => {
    setup({ drawOnGround: ['Ctrl+Shift+Left'] });
    drawBoxTool.pointerDown?.(withKeys(at(20, 10), { altKey: true }));
    expect(getDrawState().base).toBe(3);
    resetDraw();
    drawBoxTool.pointerDown?.(withKeys(at(20, 10), { ctrlKey: true, shiftKey: true }));
    expect(getDrawState().base).toBe(0);
  });

  it('with no chord bound, every press follows the roof rule', () => {
    setup({ drawOnGround: [] });
    drawBoxTool.pointerDown?.(withKeys(at(20, 10), { altKey: true }));
    expect(getDrawState().base).toBe(3);
  });

  it('changing the modifier after the first press changes nothing', () => {
    setup();
    drawBoxTool.pointerDown?.(withKeys(at(20, 10), { altKey: true }));
    drawBoxTool.pointerUp?.(withKeys(at(20, 10), { altKey: true }));
    drawBoxTool.pointerMove?.(at(60, 40));
    drawBoxTool.pointerDown?.(at(60, 40));
    expect(getDrawState().phase).toBe('height');
    expect(getDrawState().base).toBe(0);
    setHeightText('3');
    expect(confirmHeight()).toBe(true);
    expect(getState().project.model.rooms[1]).toMatchObject({ base: 0, x: 2, y: 1 });
  });
});
