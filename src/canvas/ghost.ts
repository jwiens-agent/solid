// The paste ghost (PLAN §3.6, §3.10, T15b): translucent, unpickable boxes of the clipboard rooms
// at the preview's current placement. Like the drag preview it is drawn without touching the
// store: pointer moves update `previewState` here, never the app state. The strategy decides the
// placement (`place`); this module only holds the transient state and draws it.
import {
  BoxGeometry,
  EdgesGeometry,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  type Scene,
} from 'three';
import { getStrategy, type PlacementInput } from '../clipboard/pipeline';
import type { PasteSession } from '../clipboard/types';
import { getState, subscribe } from '../core/store';
import type { Vec3 } from '../model/types';
import { pointerTracker } from './pointer';

export const GHOST_COLOR = 0x35e0c8;

/** What `__solid.ghost()` reports: the placement now, and the placed bounding box. */
export interface GhostInfo {
  strategy: string;
  /** The strategy's transient state, plain data: `{ side }` for adjacent, `{ at }` for at-cursor. */
  state: unknown;
  offset: Vec3;
  bounds: { min: Vec3; max: Vec3 };
}

interface Local {
  session: PasteSession;
  state: unknown;
}

let local: Local | null = null;
const listeners = new Set<() => void>();

export function subscribeGhost(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function emit(): void {
  for (const fn of [...listeners]) fn();
}

function currentSession(): PasteSession | null {
  const m = getState().mode;
  return m.kind === 'pastePreview' ? m.session : null;
}

/**
 * The preview's current strategy state: the pointer-updated one, or the session's own. A new
 * session (a side key, a new preview) drops the pointer-updated state. Null outside a preview.
 */
export function previewState(): unknown {
  const session = currentSession();
  if (!session) {
    local = null;
    return undefined;
  }
  if (!local || local.session !== session) local = { session, state: session.state };
  return local.state;
}

function inputFor(session: PasteSession, cursor: PlacementInput['cursor']): PlacementInput {
  const { project } = getState();
  return {
    payload: session.payload,
    model: project.model,
    settings: project.settings,
    cursor,
  };
}

/** The pointer moved over the canvas: let the strategy update its state, locally. */
export function pointerMoved(): void {
  const session = currentSession();
  if (!session) return;
  const strategy = getStrategy(session.strategy);
  if (!strategy?.pointer) return;
  const before = previewState();
  const after = strategy.pointer(before, inputFor(session, pointerTracker.current()));
  if (after === before || !local) return;
  local = { session, state: after };
  emit();
}

/** The ghost now, or null outside a paste preview. */
export function ghostInfo(): GhostInfo | null {
  const session = currentSession();
  if (!session) return null;
  const strategy = getStrategy(session.strategy);
  if (!strategy) return null;
  const state = previewState();
  const { offset } = strategy.place(state, inputFor(session, null));
  const { min, max } = session.payload.bounds;
  return {
    strategy: session.strategy,
    state: JSON.parse(JSON.stringify(state ?? null)) as unknown,
    offset: { ...offset },
    bounds: {
      min: { x: min.x + offset.x, y: min.y + offset.y, z: min.z + offset.z },
      max: { x: max.x + offset.x, y: max.y + offset.y, z: max.z + offset.z },
    },
  };
}

/** Draws the ghost into a scene. The meshes cannot be hit by rays. */
export class GhostLayer {
  private readonly group = new Group();
  private readonly lines = new LineBasicMaterial({ color: GHOST_COLOR });
  private readonly fill = new MeshBasicMaterial({
    color: GHOST_COLOR,
    transparent: true,
    opacity: 0.25,
    depthWrite: false,
  });
  private key = '';
  private readonly stops: (() => void)[] = [];

  constructor(
    private readonly scene: Scene,
    private readonly invalidate: () => void,
  ) {
    this.group.name = 'paste-ghost';
    scene.add(this.group);
    this.stops.push(
      subscribe(() => this.sync()),
      subscribeGhost(() => this.sync()),
    );
    this.sync();
  }

  /** Number of ghost boxes in the scene, for tests. */
  boxCount(): number {
    return this.group.children.filter((c) => c instanceof Mesh).length;
  }

  private sync(): void {
    const info = ghostInfo();
    const session = currentSession();
    const key =
      info && session
        ? `${session.payload.rooms.map((r) => r.id).join(',')}|${info.offset.x},${info.offset.y},${info.offset.z}`
        : '';
    if (key === this.key) return;
    this.key = key;
    for (const child of [...this.group.children]) {
      this.group.remove(child);
      (child as Mesh).geometry?.dispose();
    }
    if (info && session) {
      for (const r of session.payload.rooms) {
        const geo = new BoxGeometry(r.width, r.depth, r.height);
        const x = r.x + info.offset.x + r.width / 2;
        const y = r.y + info.offset.y + r.depth / 2;
        const z = r.base + info.offset.z + r.height / 2;
        const edges = new LineSegments(new EdgesGeometry(geo), this.lines);
        edges.position.set(x, y, z);
        const mesh = new Mesh(geo, this.fill);
        mesh.position.set(x, y, z);
        for (const o of [edges, mesh]) o.raycast = () => {};
        this.group.add(edges, mesh);
      }
    }
    this.invalidate();
  }

  dispose(): void {
    for (const stop of this.stops) stop();
    for (const child of [...this.group.children]) {
      this.group.remove(child);
      (child as Mesh).geometry?.dispose();
    }
    this.scene.remove(this.group);
    this.lines.dispose();
    this.fill.dispose();
  }
}
