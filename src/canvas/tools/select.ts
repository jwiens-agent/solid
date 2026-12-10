// The select tool (PLAN §3.6, R5.5). A click selects the surface under it, Shift-click toggles
// it, and a click on empty space clears. It only runs commands; the PointerRouter hands it the
// whole press, so a tool change mid-press cannot split it (T11 D2). Dragging a selected
// surface arrives in T13.
import { registry } from '../../core/registry';
import { pickAt } from '../picking';
import { registerTool, type Tool, type ToolPointerEvent } from './types';

export const selectTool: Tool = {
  id: 'select',
  click(e: ToolPointerEvent) {
    if (e.button !== 0) return;
    const hit = pickAt(e.x, e.y);
    if (hit) {
      registry.run(
        'selection.selectSurface',
        { roomId: hit.roomId, face: hit.face, toggle: e.shiftKey },
        'mouse',
      );
    } else if (!e.shiftKey) {
      registry.run('selection.clear', undefined, 'mouse');
    }
  },
};

registerTool(selectTool);
