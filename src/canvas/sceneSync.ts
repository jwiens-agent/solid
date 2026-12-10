// Keeps the three.js scene in step with the model (PLAN §3.6, §3.13): one flat-coloured quad per
// derived surface, coloured by its effective type, an outline per face and a marker on faces whose
// type is overridden. Also draws the draw box preview. Rebuilds only when the rooms change.
import {
  BoxGeometry,
  BufferGeometry,
  EdgesGeometry,
  Float32BufferAttribute,
  Group,
  LineBasicMaterial,
  LineLoop,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  type PerspectiveCamera,
  type Scene,
  Vector3,
} from 'three';
import type { SelectionItem } from '../core/state';
import { getState, subscribe } from '../core/store';
import { deriveSurfaces, type Surface } from '../model/surfaces';
import type { FaceKey, SurfaceType } from '../model/types';
import { getDrawState, previewBox, subscribeDraw } from './tools/drawBox';
import { getDragPreview, subscribeDrag } from './tools/select';

/** Face colours per effective type. The Legend and the e2e pixel checks read these. */
export const SURFACE_COLORS: Readonly<Record<SurfaceType, number>> = {
  floor: 0x8d6e63,
  externalWall: 0x4a90d9,
  internalWall: 0x66bb6a,
  ceiling: 0xe6c34a,
  roof: 0xd9534f,
};

export const SURFACE_LABELS: Readonly<Record<SurfaceType, string>> = {
  floor: 'Floor',
  externalWall: 'External wall',
  internalWall: 'Internal wall',
  ceiling: 'Ceiling',
  roof: 'Roof',
};

export const OUTLINE_COLOR = 0x10131a;
export const OVERRIDE_COLOR = 0xff00ff;
export const PREVIEW_COLOR = 0xffffff;
export const SELECTION_COLOR = 0xffeb3b;

/** Lift of the selection outline and fill off their face, metres. */
const HIGHLIGHT_LIFT = 0.02;

/** Lift of the override marker off its face, metres, so it is not hidden by the face. */
const MARKER_LIFT = 0.01;

function quad(s: Surface): BufferGeometry {
  const g = new BufferGeometry();
  const pos: number[] = [];
  for (const v of s.vertices) pos.push(v.x, v.y, v.z);
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}

function outline(s: Surface, lift: number): BufferGeometry {
  const g = new BufferGeometry();
  const pos: number[] = [];
  for (const v of s.vertices) {
    pos.push(v.x + s.normal.x * lift, v.y + s.normal.y * lift, v.z + s.normal.z * lift);
  }
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  return g;
}

/** The face lifted off its plane, for the translucent selection fill. */
function liftedQuad(s: Surface): BufferGeometry {
  const g = quad(s);
  g.setAttribute('position', outline(s, HIGHLIGHT_LIFT).getAttribute('position'));
  return g;
}

export class SceneSync {
  private readonly rooms = new Group();
  private readonly preview = new Group();
  private readonly materials = new Map<SurfaceType, MeshBasicMaterial>();
  private readonly outlineMaterial = new LineBasicMaterial({ color: OUTLINE_COLOR });
  private readonly markerMaterial = new LineBasicMaterial({ color: OVERRIDE_COLOR });
  private readonly previewLines = new LineBasicMaterial({ color: PREVIEW_COLOR });
  private readonly previewFill = new MeshBasicMaterial({
    color: PREVIEW_COLOR,
    transparent: true,
    opacity: 0.18,
    depthWrite: false,
  });
  private readonly highlight = new Group();
  private readonly highlightLines = new LineBasicMaterial({ color: SELECTION_COLOR });
  private readonly highlightFill = new MeshBasicMaterial({
    color: SELECTION_COLOR,
    transparent: true,
    opacity: 0.35,
    depthWrite: false,
  });
  private lastRooms: unknown = null;
  private hidden = new Set<string>();
  private lastSelection: unknown = null;
  private readonly stops: (() => void)[] = [];

  constructor(
    private readonly scene: Scene,
    private readonly invalidate: () => void,
  ) {
    for (const [type, color] of Object.entries(SURFACE_COLORS) as [SurfaceType, number][]) {
      // Flat colour, no lighting: the pixel on a face is exactly its type's colour.
      this.materials.set(type, new MeshBasicMaterial({ color }));
    }
    scene.add(this.rooms, this.preview);
    this.stops.push(
      subscribe(() => this.syncRooms()),
      subscribeDraw(() => this.syncPreview()),
      subscribeDrag(() => this.syncPreview()),
    );
    this.syncRooms();
    this.syncPreview();
  }

  /** Face meshes in the scene and the type colour of each, for tests. */
  faces(): { surfaceId: string; color: number }[] {
    return this.rooms.children
      .filter((c): c is Mesh => c instanceof Mesh)
      .map((m) => ({
        surfaceId: String(m.userData.surfaceId),
        color: (m.material as MeshBasicMaterial).color.getHex(),
      }));
  }

  /** Surface ids drawn highlighted now, for tests. */
  highlighted(): string[] {
    return this.highlight.children
      .filter((c): c is Mesh => c instanceof Mesh)
      .map((m) => String(m.userData.surfaceId));
  }

  /** Override markers in the scene, for tests. */
  markerCount(): number {
    return this.rooms.children.filter(
      (c) => c instanceof LineLoop && c.material === this.markerMaterial,
    ).length;
  }

  private clear(group: Group): void {
    for (const child of [...group.children]) {
      group.remove(child);
      (child as Mesh).geometry?.dispose();
    }
  }

  private syncRooms(): void {
    const rooms = getState().project.model.rooms;
    if (rooms === this.lastRooms) {
      this.syncSelection();
      return;
    }
    this.lastRooms = rooms;
    this.clear(this.highlight);
    this.clear(this.rooms);
    const set = deriveSurfaces(getState().project.model);
    for (const s of set.all) {
      const mesh = new Mesh(quad(s), this.materials.get(s.type.effective));
      mesh.userData = { surfaceId: s.id, roomId: s.roomId, face: s.face };
      this.rooms.add(mesh);
      const loop = new LineLoop(outline(s, 0), this.outlineMaterial);
      loop.userData = { roomId: s.roomId };
      this.rooms.add(loop);
      if (s.type.overridden) {
        const marker = new LineLoop(outline(s, MARKER_LIFT), this.markerMaterial);
        marker.userData = { roomId: s.roomId };
        this.rooms.add(marker);
      }
    }
    this.rooms.add(this.highlight);
    this.lastSelection = null;
    this.applyHidden();
    this.syncSelection();
    this.invalidate();
  }

  /** Highlights the selected surfaces, and every face of a selected room. */
  private syncSelection(): void {
    const selection = getState().selection;
    if (selection === this.lastSelection) return;
    this.lastSelection = selection;
    this.clear(this.highlight);
    const set = deriveSurfaces(getState().project.model);
    const wanted = new Map<string, Surface>();
    for (const item of selection as readonly SelectionItem[]) {
      if (item.kind === 'room') {
        for (const s of set.ofRoom(item.roomId)) wanted.set(s.id, s);
      } else {
        const s = set.get(`${item.roomId}:${item.face}`);
        if (s) wanted.set(s.id, s);
      }
    }
    for (const s of wanted.values()) {
      const fill = new Mesh(liftedQuad(s), this.highlightFill);
      fill.userData = { surfaceId: s.id };
      this.highlight.add(fill, new LineLoop(outline(s, HIGHLIGHT_LIFT), this.highlightLines));
    }
    this.invalidate();
  }

  private syncPreview(): void {
    this.clear(this.preview);
    const p = previewBox(getDrawState());
    if (p) {
      const h = p.height ?? 0.001;
      const geo = new BoxGeometry(p.width, p.depth, h);
      const cx = p.x + p.width / 2;
      const cy = p.y + p.depth / 2;
      const cz = p.base + h / 2;
      const edges = new LineSegments(new EdgesGeometry(geo), this.previewLines);
      edges.position.set(cx, cy, cz);
      this.preview.add(edges);
      if (p.height !== null) {
        const fill = new Mesh(geo, this.previewFill);
        fill.position.set(cx, cy, cz);
        this.preview.add(fill);
      }
    }
    this.drawDragPreview();
    this.invalidate();
  }

  /** The surface drag's preview: every room the drag changes, as a white box (not in the store). */
  private drawDragPreview(): void {
    const drag = getDragPreview();
    this.hidden = new Set();
    if (!drag) {
      this.applyHidden();
      return;
    }
    const before = new Map(getState().project.model.rooms.map((r) => [r.id, r]));
    for (const r of drag.model.rooms) {
      if (before.get(r.id) === r) continue;
      this.hidden.add(r.id);
      const geo = new BoxGeometry(r.width, r.depth, r.height);
      const cx = r.x + r.width / 2;
      const cy = r.y + r.depth / 2;
      const cz = r.base + r.height / 2;
      const edges = new LineSegments(new EdgesGeometry(geo), this.previewLines);
      edges.position.set(cx, cy, cz);
      const fill = new Mesh(geo, this.previewFill);
      fill.position.set(cx, cy, cz);
      this.preview.add(edges, fill);
    }
    this.applyHidden();
  }

  /** Hides the stored meshes and outlines of rooms the drag preview stands in for. */
  private applyHidden(): void {
    for (const c of this.rooms.children) {
      const id = c.userData?.roomId;
      if (typeof id === 'string') c.visible = !this.hidden.has(id);
    }
  }

  /** Room ids whose stored meshes are hidden by a drag preview now, for tests. */
  hiddenRooms(): string[] {
    const out = new Set<string>();
    for (const c of this.rooms.children) {
      const id = c.userData?.roomId;
      if (typeof id === 'string' && !c.visible) out.add(id);
    }
    return [...out];
  }

  dispose(): void {
    for (const stop of this.stops) stop();
    this.clear(this.highlight);
    this.clear(this.rooms);
    this.clear(this.preview);
    this.scene.remove(this.rooms, this.preview);
    for (const m of this.materials.values()) m.dispose();
    this.outlineMaterial.dispose();
    this.markerMaterial.dispose();
    this.highlightLines.dispose();
    this.highlightFill.dispose();
    this.previewLines.dispose();
    this.previewFill.dispose();
  }
}

// ---------------------------------------------------------------- screenPoint (test hook)

export interface ScreenPoint {
  /** Page (client) coordinates, ready for `page.mouse`. */
  x: number;
  y: number;
}

type ScreenProbe = (roomId: string, face: FaceKey) => ScreenPoint | null;
let screenProbe: ScreenProbe | null = null;

export function setScreenPointProbe(fn: ScreenProbe | null): void {
  screenProbe = fn;
}

/** The projected centre of a face on screen, or null (no viewport, unknown face, behind the camera). */
export function screenPoint(roomId: string, face: FaceKey): ScreenPoint | null {
  return screenProbe ? screenProbe(roomId, face) : null;
}

const scratch = new Vector3();

/** Projects the centre of a surface through `camera` to client coordinates inside `rect`. */
export function projectSurfaceCentre(
  s: Surface,
  camera: PerspectiveCamera,
  rect: { left: number; top: number; width: number; height: number },
): ScreenPoint | null {
  const n = s.vertices.length;
  if (n === 0) return null;
  let x = 0;
  let y = 0;
  let z = 0;
  for (const v of s.vertices) {
    x += v.x;
    y += v.y;
    z += v.z;
  }
  scratch.set(x / n, y / n, z / n).project(camera);
  if (!Number.isFinite(scratch.x) || scratch.z > 1) return null;
  return {
    x: rect.left + ((scratch.x + 1) / 2) * rect.width,
    y: rect.top + ((1 - scratch.y) / 2) * rect.height,
  };
}
