import { beforeEach, describe, expect, it } from 'vitest';
import { registerAll } from '../../core/registerAll';
import { registry } from '../../core/registry';
import { createInitialState } from '../../core/state';
import { getState, initStore } from '../../core/store';
import * as history from '../../core/history';
import { parseHeight } from './drawBox';

registerAll();
beforeEach(() => {
  initStore(createInitialState());
  history.clear();
});

describe('tester: draw box height and command', () => {
  it('parses feet and rejects zero, negative and garbage heights (AC1 edge)', () => {
    const ok = parseHeight("12'");
    expect(ok.ok && ok.metres).toBeCloseTo(3.6576, 6);
    for (const bad of ['0', '-3', 'abc', '']) expect(parseHeight(bad).ok).toBe(false);
  });

  it('room.drawBox with bad args leaves the model and history untouched', () => {
    registry.run('room.drawBox', { x: 0, y: 0, width: 0, depth: 3, base: 0, height: 3 });
    registry.run('room.drawBox', { x: 0, y: 0, width: 1, depth: 3, base: 0, height: Number.NaN });
    expect(getState().project.model.rooms).toHaveLength(0);
    expect(history.undoDepth()).toBe(0);
  });

  it('room.drawBox is registered with key b and a toolbar entry (AC5)', () => {
    const c = registry.get('room.drawBox');
    expect(c?.defaultKeys).toContain('b');
    expect(c?.toolbar).toBeDefined();
  });
});
