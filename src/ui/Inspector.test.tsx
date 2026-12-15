// The Inspector component (PLAN T14 AC 3, 4, 9, 10, plus fields, units and the surface panel).
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createNullUiPort, installUiPort } from '../core/context';
import * as history from '../core/history';
import { registerAll } from '../core/registerAll';
import { registry } from '../core/registry';
import { createInitialState } from '../core/state';
import type { SelectionItem } from '../core/state';
import { getState, initStore } from '../core/store';
import { createRoom } from '../model/room';
import { Inspector } from './Inspector';

registerAll();

const FT = 0.3048;
const size = 10 * FT;
const A = createRoom({
  id: 'a',
  name: 'A',
  x: 0,
  y: 0,
  width: size,
  depth: size,
  base: 0,
  height: size,
});
const B = createRoom({
  id: 'b',
  name: 'B',
  x: size,
  y: 4 * FT,
  width: size,
  depth: size,
  base: 0,
  height: size,
});

function start(selection: SelectionItem[], units: 'IP' | 'SI' = 'IP') {
  const s = createInitialState();
  initStore({
    ...s,
    selection,
    project: {
      settings: { ...s.project.settings, units },
      model: { ...s.project.model, rooms: [A, B] },
    },
  });
  history.clear();
  installUiPort(createNullUiPort());
  return render(<Inspector />);
}

const field = (name: string) => screen.getByTestId(`field-${name}`) as HTMLInputElement;
const type = (el: HTMLInputElement, text: string) => {
  fireEvent.change(el, { target: { value: text } });
  fireEvent.keyDown(el, { key: 'Enter' });
};
const a = () => getState().project.model.rooms[0]!;

beforeEach(() => history.clear());
afterEach(cleanup);

describe('Inspector selection counts (AC 10, D38)', () => {
  it('shows nothing selected', () => {
    start([]);
    expect(screen.getByTestId('inspector-count').textContent).toBe('Nothing selected');
  });

  it('one room and one surface: counts by kind and no fields', () => {
    start([
      { kind: 'room', roomId: 'a' },
      { kind: 'surface', roomId: 'a', face: 'east' },
    ]);
    expect(screen.getByTestId('inspector-count').textContent).toBe('1 room, 1 surface selected');
    expect(screen.queryByTestId('field-room.height')).toBeNull();
    expect(screen.queryByTestId('inspector-surface')).toBeNull();
  });

  it('two surfaces, and two rooms', () => {
    start([
      { kind: 'surface', roomId: 'a', face: 'east' },
      { kind: 'surface', roomId: 'b', face: 'west' },
    ]);
    expect(screen.getByTestId('inspector-count').textContent).toBe('2 surfaces selected');
    cleanup();
    start([
      { kind: 'room', roomId: 'a' },
      { kind: 'room', roomId: 'b' },
    ]);
    expect(screen.getByTestId('inspector-count').textContent).toBe('2 rooms selected');
  });
});

describe('Inspector room fields', () => {
  it('shows the room in the current units and keeps the keyboard test input', () => {
    start([{ kind: 'room', roomId: 'a' }]);
    expect(field('room.name').value).toBe('A');
    expect(field('room.height').value).toBe("10'");
    expect(field('room.base').value).toBe('0"');
    expect(screen.getByTestId('inspector-input')).toBeTruthy();
    cleanup();
    start([{ kind: 'room', roomId: 'a' }], 'SI');
    expect(field('room.height').value).toBe('3.048 m');
  });

  it('commits on Enter in the typed units, as one undo step each', () => {
    start([{ kind: 'room', roomId: 'a' }]);
    type(field('room.height'), `9' 6"`);
    expect(a().height).toBeCloseTo(2.8956, 6);
    expect(history.undoDepth()).toBe(1);
    type(field('room.width'), '12');
    type(field('room.depth'), '8');
    type(field('room.base'), '1');
    type(field('room.name'), ' Kitchen ');
    expect(a()).toMatchObject({ name: 'Kitchen', base: FT });
    expect(a().width).toBeCloseTo(12 * FT, 6);
    expect(a().depth).toBeCloseTo(8 * FT, 6);
    expect(history.undoDepth()).toBe(5);
  });

  it('commits on blur, and Escape drops the draft', () => {
    start([{ kind: 'room', roomId: 'a' }]);
    fireEvent.change(field('room.height'), { target: { value: '3 m' } });
    fireEvent.blur(field('room.height'));
    expect(a().height).toBe(3);
    fireEvent.change(field('room.height'), { target: { value: '5 m' } });
    fireEvent.keyDown(field('room.height'), { key: 'Escape' });
    fireEvent.blur(field('room.height'));
    expect(a().height).toBe(3);
    expect(field('room.height').value).toBe('9\' 10 1/8"');
  });

  it('a press outside the focused field commits the draft once, as one step (M1)', () => {
    start([{ kind: 'room', roomId: 'a' }]);
    const input = field('room.height');
    input.focus();
    fireEvent.change(input, { target: { value: '3 m' } });
    // The canvas stops the blur, so only the press and then the blur reach the field.
    fireEvent.pointerDown(document.body);
    fireEvent.blur(input);
    expect(a().height).toBe(3);
    expect(history.undoDepth()).toBe(1);
    expect(document.activeElement).not.toBe(input);
  });

  it('a press inside the field does not commit', () => {
    start([{ kind: 'room', roomId: 'a' }]);
    const input = field('room.height');
    input.focus();
    fireEvent.change(input, { target: { value: '3 m' } });
    fireEvent.pointerDown(input);
    expect(history.undoDepth()).toBe(0);
  });

  it('an invalid draft is dropped on an outside press', () => {
    start([{ kind: 'room', roomId: 'a' }]);
    const input = field('room.height');
    input.focus();
    fireEvent.change(input, { target: { value: 'tall' } });
    fireEvent.pointerDown(document.body);
    expect(history.undoDepth()).toBe(0);
    expect(input.value).toBe("10'");
  });

  it('commits a pending draft when the field unmounts, for the room it showed (M1)', () => {
    const view = start([{ kind: 'room', roomId: 'a' }]);
    fireEvent.change(field('room.height'), { target: { value: '3 m' } });
    // Selecting the other room replaces the panel before any blur.
    act(() => {
      initStore({ ...getState(), selection: [] });
    });
    view.unmount();
    expect(a().height).toBe(3);
    expect(getState().project.model.rooms[1]!.height).toBe(size);
    expect(history.undoDepth()).toBe(1);
  });

  it('an invalid entry shows a message and adds no step (AC 3)', () => {
    start([{ kind: 'room', roomId: 'a' }]);
    for (const bad of ['abc', '0', '-2']) {
      type(field('room.height'), bad);
      expect(screen.getByTestId('error-room.height').textContent).not.toBe('');
    }
    type(field('room.name'), '   ');
    expect(screen.getByTestId('error-room.name').textContent).toBe('Enter a name.');
    expect(history.undoDepth()).toBe(0);
    expect(a().height).toBe(size);
    type(field('room.height'), '12');
    expect(screen.queryByTestId('error-room.height')).toBeNull();
  });

  it('follows the model right away (AC 4)', () => {
    start([{ kind: 'room', roomId: 'a' }]);
    act(() => {
      registry.run('room.setHeight', { roomId: 'a', height: 4 });
    });
    expect(field('room.height').value).toBe('13\' 1 1/2"');
    act(() => {
      registry.run('nudge.up');
    });
    expect(getState().project.model.rooms[0]!.y).toBeCloseTo(FT, 6);
  });
});

describe('Inspector surfaces', () => {
  it('lists six rows in order bottom, top, north, south, east, west (AC 9)', () => {
    start([{ kind: 'room', roomId: 'a' }]);
    const rows = within(screen.getByTestId('inspector-surfaces')).getAllByTestId(
      /^surface-row-[a-z]+$/,
    );
    expect(rows.map((r) => r.getAttribute('data-testid'))).toEqual(
      ['bottom', 'top', 'north', 'south', 'east', 'west'].map((f) => `surface-row-${f}`),
    );
    const cells = rows.map((r) => [...r.querySelectorAll('td')].map((td) => td.textContent));
    expect(cells).toEqual([
      ['Floor 1', 'Floor', 'Ground', '0'],
      ['Roof 1', 'Roof', 'Outdoors', '0'],
      ['Wall 3', 'External wall', 'Outdoors', '0'],
      ['Wall 1', 'External wall', 'Outdoors', '0'],
      ['Wall 2', 'Internal wall', 'Surface', '1'],
      ['Wall 4', 'External wall', 'Outdoors', '0'],
    ]);
  });

  it('a row selects its surface, shown with boundary, partner and geometry', () => {
    start([{ kind: 'room', roomId: 'a' }]);
    fireEvent.click(within(screen.getByTestId('surface-row-east')).getByRole('button'));
    expect(getState().selection).toEqual([{ kind: 'surface', roomId: 'a', face: 'east' }]);
    expect(screen.getByTestId('boundary-value').textContent).toBe('Surface (faces another room)');
    expect(screen.getByTestId('partner-name').textContent).toBe('B · Wall 4');
    expect(screen.getByTestId('partner-overlap').textContent).toBe("6' × 10' · 60.00 ft²");
    expect(screen.getByTestId('partner-tag').textContent).toBe('partial');
    expect(screen.getByTestId('geometry-normal').textContent).toContain('+x');
    expect((screen.getByTestId('geometry') as HTMLDetailsElement).open).toBe(false);
    expect(screen.getByTestId('geometry-vertices').children).toHaveLength(4);
    fireEvent.click(screen.getByTestId('partner-row'));
    expect(getState().selection).toEqual([{ kind: 'surface', roomId: 'b', face: 'west' }]);
  });

  it('overrides, notes the geometry boundary, and resets', () => {
    start([{ kind: 'surface', roomId: 'a', face: 'east' }]);
    const select = screen.getByTestId('surface-type') as HTMLSelectElement;
    expect(select.selectedOptions[0]!.textContent).toBe('Automatic (Internal wall)');
    expect(screen.queryByTestId('type-note')).toBeNull();
    fireEvent.change(select, { target: { value: 'externalWall' } });
    expect(a().typeOverrides).toEqual({ east: 'externalWall' });
    expect(screen.getByTestId('boundary-value').textContent).toBe('Surface (faces another room)');
    expect(screen.getByTestId('type-note').textContent).toBe(
      'The boundary condition comes from the geometry, not from the type.',
    );
    fireEvent.click(screen.getByTestId('surface-reset'));
    expect(a().typeOverrides).toEqual({});
    expect(screen.queryByTestId('type-note')).toBeNull();
    expect(history.undoDepth()).toBe(2);
    fireEvent.change(select, { target: { value: 'externalWall' } });
    fireEvent.change(select, { target: { value: '' } });
    expect(a().typeOverrides).toEqual({});
  });

  it('shows Ground and Outdoors for surfaces without partners', () => {
    start([{ kind: 'surface', roomId: 'a', face: 'bottom' }]);
    expect(screen.getByTestId('boundary-value').textContent).toBe('Ground');
    expect(screen.queryByTestId('partners')).toBeNull();
    cleanup();
    start([{ kind: 'surface', roomId: 'a', face: 'top' }]);
    expect(screen.getByTestId('boundary-value').textContent).toBe('Outdoors');
  });
});

describe('Inspector has no compass names (D55, AC 2)', () => {
  const COMPASS = /\b(north|south|east|west)\b/i;
  const faces = ['bottom', 'top', 'north', 'south', 'east', 'west'] as const;

  it('room panel, every surface panel, partner row and overlap read without a compass word', () => {
    const view = start([{ kind: 'room', roomId: 'a' }]);
    expect(view.container.textContent).not.toMatch(COMPASS);
    for (const roomId of ['a', 'b']) {
      for (const face of faces) {
        act(() => {
          registry.run('selection.selectSurface', { roomId, face, toggle: false });
        });
        expect(view.container.textContent, `${roomId}:${face}`).not.toMatch(COMPASS);
      }
    }
  });

  it('a partner top reads Ceiling 1', () => {
    const s = createInitialState();
    const lower = createRoom({
      id: 'l',
      name: 'L',
      x: 0,
      y: 0,
      width: 3,
      depth: 3,
      base: 0,
      height: 3,
    });
    const upper = createRoom({
      id: 'u',
      name: 'U',
      x: 0,
      y: 0,
      width: 3,
      depth: 3,
      base: 3,
      height: 3,
    });
    initStore({
      ...s,
      selection: [{ kind: 'surface', roomId: 'u', face: 'bottom' }],
      project: {
        settings: s.project.settings,
        model: { ...s.project.model, rooms: [lower, upper] },
      },
    });
    history.clear();
    installUiPort(createNullUiPort());
    render(<Inspector />);
    expect(screen.getByTestId('partner-name').textContent).toBe('L · Ceiling 1');
  });
});
