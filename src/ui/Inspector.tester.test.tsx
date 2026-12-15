// Tester (T31 AC2): the no-compass render check must see text node boundaries. The developer's check
// reads container.textContent, which glues neighbouring cells together ("0North wall"), so a compass
// word next to a digit or letter hides from \b. Here every text node is joined with a space.
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { createNullUiPort, installUiPort } from '../core/context';
import * as history from '../core/history';
import { registerAll } from '../core/registerAll';
import { registry } from '../core/registry';
import { createInitialState } from '../core/state';
import { initStore } from '../core/store';
import { createRoom } from '../model/room';
import { Inspector } from './Inspector';

registerAll();
afterEach(cleanup);

const COMPASS = /\b(north|south|east|west)\b/i;
const FT = 0.3048;
const s10 = 10 * FT;
const A = createRoom({
  id: 'a',
  name: 'A',
  x: 0,
  y: 0,
  width: s10,
  depth: s10,
  base: 0,
  height: s10,
});
const B = createRoom({
  id: 'b',
  name: 'B',
  x: s10,
  y: 4 * FT,
  width: s10,
  depth: s10,
  base: 0,
  height: s10,
});
const faces = ['bottom', 'top', 'north', 'south', 'east', 'west'] as const;

function spaced(root: HTMLElement): string {
  const out: string[] = [];
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) out.push(n.textContent ?? '');
  for (const el of root.querySelectorAll('[title],[aria-label]'))
    out.push(el.getAttribute('title') ?? '', el.getAttribute('aria-label') ?? '');
  return out.join(' | ');
}

describe('Inspector shows no compass word (tester, node-separated text)', () => {
  it('room panel and all 12 surface panels', () => {
    const s = createInitialState();
    initStore({
      ...s,
      selection: [{ kind: 'room', roomId: 'a' }],
      project: { settings: s.project.settings, model: { ...s.project.model, rooms: [A, B] } },
    });
    history.clear();
    installUiPort(createNullUiPort());
    const view = render(<Inspector />);
    expect(spaced(view.container)).not.toMatch(COMPASS);
    for (const roomId of ['a', 'b']) {
      for (const face of faces) {
        act(() => {
          registry.run('selection.selectSurface', { roomId, face, toggle: false });
        });
        expect(spaced(view.container), `${roomId}:${face}`).not.toMatch(COMPASS);
      }
    }
  });
});
