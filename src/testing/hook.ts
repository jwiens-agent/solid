// window.__solid: the test hook for unit and e2e tests (PLAN T2).
import { cameraController, orbitPivot, type CameraInfo } from '../canvas/camera';
import { screenPoint, type ScreenPoint } from '../canvas/sceneSync';
import { ghostInfo, type GhostInfo } from '../canvas/ghost';
import { viewportInfo, type ViewportInfo } from '../canvas/renderer';
import { getDrawState, previewBox } from '../canvas/tools/drawBox';
import { getDragPreview } from '../canvas/tools/select';
import type { CommandSource, RunEvent, RunResult } from '../core/command';
import { registry } from '../core/registry';
import type { AppState } from '../core/state';
import { getState } from '../core/store';
import { formatSequence } from '@solid/keymap';
import { bindings } from '../keyboard/bindings';
import { checkSurfaceInvariants } from '../model/invariants';
import { deriveSurfaces, type Surface } from '../model/surfaces';
import type { FaceKey } from '../model/types';

export interface CommandInfo {
  id: string;
  name: string;
  description: string;
  category: string;
  keyContext: string;
  modes: string[];
  defaultKeys: string[];
}

export interface BindingInfo {
  command: string;
  keys: string;
  context: string;
}

/** The binding store, for tests (T8). `apply` replaces all overrides and saves them. */
export interface BindingsHook {
  apply(overrides: Record<string, string[]>): { ok: boolean };
  resetAll(): { ok: boolean };
  export(): string;
  import(json: string): { ok: boolean };
  /** Every current binding: command, formatted keys, context. */
  all(): BindingInfo[];
}

export interface SolidHook {
  run(id: string, args?: unknown, source?: CommandSource): RunResult;
  state(): AppState;
  commands(): CommandInfo[];
  log(): RunEvent[];
  /** Camera pose, the orbit pivot it would use now, and whether a view animation runs (T9). */
  camera(): CameraInfo;
  /** Frames drawn, the drawn grid's size and tool event counts; null before the canvas mounts (T9). */
  viewport(): ViewportInfo | null;
  /** The keyboard binding store (T8). */
  bindings: BindingsHook;
  /** Plain-JSON surfaces of the current model and every surface invariant violation (T11, §3.13). */
  surfaces(): { surfaces: Surface[]; violations: string[] };
  /** Where a face's centre shows on the page, for real mouse clicks and pixel reads (T11). */
  screenPoint(roomId: string, face: FaceKey): ScreenPoint | null;
  /** The draw box gesture phase and whether the scene draws a preview now (T11, M1). */
  drawPreview(): { phase: string; preview: boolean };
  /** The surface drag in progress and its snapped distance in metres, or null (T13). */
  dragPreview(): { roomId: string; face: string; distance: number } | null;
  /** The paste ghost's placement now, or null outside a paste preview (T15b). */
  ghost(): GhostInfo | null;
}

declare global {
  interface Window {
    __solid?: SolidHook;
  }
}

export function installTestHook(target: Window = window): SolidHook {
  const log: RunEvent[] = [];
  registry.onRun((e) => log.push(e));
  const hook: SolidHook = {
    run: (id, args, source = 'test') => registry.run(id, args, source),
    state: getState,
    commands: () =>
      registry.list().map((c) => ({
        id: c.id,
        name: c.name,
        description: c.description,
        category: c.category,
        keyContext: c.keyContext,
        modes: [...c.modes],
        defaultKeys: [...(c.defaultKeys ?? [])],
      })),
    log: () => [...log],
    camera: () => cameraController.info(orbitPivot(getState())),
    viewport: viewportInfo,
    surfaces: () => {
      const model = getState().project.model;
      return {
        surfaces: JSON.parse(JSON.stringify(deriveSurfaces(model).all)) as Surface[],
        violations: checkSurfaceInvariants(model),
      };
    },
    screenPoint,
    drawPreview: () => {
      const d = getDrawState();
      return { phase: d.phase, preview: previewBox(d) !== null };
    },
    dragPreview: () => {
      const d = getDragPreview();
      return d ? { roomId: d.roomId, face: d.face, distance: d.distance } : null;
    },
    ghost: ghostInfo,
    bindings: {
      apply: (o) => bindings.apply(o),
      resetAll: () => bindings.resetAll(),
      export: () => bindings.export(),
      import: (json) => bindings.import(json),
      all: () =>
        bindings.bindings().map((b) => ({
          command: b.command,
          keys: formatSequence(b.keys),
          context: b.context ?? 'global',
        })),
    },
  };
  target.__solid = hook;
  return hook;
}
