// The select tool. Picking, Shift-click and surface drags arrive in T12; until then it only
// exists so the viewport has a tool to route events to.
import { registerTool, type Tool } from './types';

export const selectTool: Tool = { id: 'select' };

registerTool(selectTool);
