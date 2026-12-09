// The tool interface (PLAN §3.6). The viewport gives pointer events that are not camera
// gestures to the active tool. Tools run commands through the registry; they never write state.
import type { GroundPoint } from '../../core/command';
import type { ToolId } from '../../core/state';

export interface ToolPointerEvent {
  /** CSS pixels, relative to the viewport's top-left corner. */
  x: number;
  y: number;
  /** The cursor on the ground plane (z = 0), snapped as the project settings say. Null if the ray misses. */
  ground: GroundPoint | null;
  /** 0 left, 1 middle, 2 right. */
  button: number;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  metaKey: boolean;
}

export interface Tool {
  readonly id: ToolId;
  pointerDown?(e: ToolPointerEvent): void;
  /** A move while no button is down, or while a tool-owned press is held. */
  pointerMove?(e: ToolPointerEvent): void;
  pointerUp?(e: ToolPointerEvent): void;
  /** A press and release that moved no more than 4 px. */
  click?(e: ToolPointerEvent): void;
  /** Esc or a lost pointer: abandon any gesture in progress. */
  cancel?(): void;
}

const tools = new Map<ToolId, Tool>();

export function registerTool(tool: Tool): void {
  tools.set(tool.id, tool);
}

export function getTool(id: ToolId): Tool | undefined {
  return tools.get(id);
}
