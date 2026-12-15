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
  type Object3D,
  type Camera,
  type Scene,
  Vector3,
} from 'three';
import type { SelectionItem } from '../core/state';
import { getState, subscribe } from '../core/store';
import { deriveSurfaces, type Surface } from '../model/surfaces';
import type { SurfaceType, Vec3 } from '../model/types';
import { getDrawState, previewBox, subscribeDraw } from './tools/drawBox';
import { getDragPreview, subscribeDrag } from './tools/select';
import { getPartHighlightState, onChange as onPartHighlight } from './partHighlight';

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
export const PART_HIGHLIGHT_COLOR = 0x00e5ff;

/** Lift of the part hover overlay off its face, metres: in front of the face, a few mm. */
export const PART_LIFT = 0.005;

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

/** The four edges of a face lifted along its normal, as line segment endpoints. */
function loopSegments(s: Surface, lift: number, out: number[]): void {
  const n = s.vertices.length;
  for (let i = 0; i < n; i++) {
    for (const v of [s.vertices[i]!, s.vertices[(i + 1) % n]!]) {
      out.push(v.x + s.normal.x * lift, v.y + s.normal.y * lift, v.z + s.normal.z * lift);
    }
  }
}

function segments(pos: number[]): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  return g;
}

/** What a room's meshes depend on: each face's corners, effective type and override flag. */
function faceKey(s: Surface): string {
  let k = `${s.id}|${s.type.effective}|${s.type.overridden ? 1 : 0}`;
  for (const v of s.vertices) k += `|${v.x},${v.y},${v.z}`;
  return k;
}

/**
 * One room's drawing: a coloured mesh of its faces, one line object for the outlines and one for
 * the override markers (if any). Fifty rooms are then about 100 draw calls, not 650, which is
 * what a frame costs under software GL (T18).
 */
interface RoomEntry {
  key: string;
  objects: Object3D[];
  faces: { surfaceId: string; color: number }[];
  markers: number;
}

export class SceneSync {
  private roomCache = new Map<string, RoomEntry>();
  private readonly roomMaterial = new MeshBasicMaterial({ vertexColors: true });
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
  private readonly partGroup = new Group();
  private readonly partFill = new MeshBasicMaterial({
    color: PART_HIGHLIGHT_COLOR,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  private readonly partLines = new LineBasicMaterial({ color: PART_HIGHLIGHT_COLOR });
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
    // The part overlay lives in `rooms` (re-added on each rebuild) and is drawn after the selection
    // highlight (renderOrder), in whichever projection is active.
    scene.add(this.rooms, this.preview);
    this.stops.push(
      subscribe(() => this.syncRooms()),
      subscribeDraw(() => this.syncPreview()),
      subscribeDrag(() => this.syncPreview()),
      onPartHighlight(() => this.syncPartHighlight()),
    );
    this.syncRooms();
    this.syncPreview();
    this.syncPartHighlight();
  }

  /** Number of part overlay rectangles drawn now, for tests. */
  partHighlightCount(): number {
    return this.partGroup.children.filter((c) => c instanceof Mesh).length;
  }

  /** The part hover overlay: one translucent quad and outline per rectangle, lifted along the normal. */
  private syncPartHighlight(): void {
    this.clear(this.partGroup);
    const h = getPartHighlightState();
    if (h) {
      const n = h.normal ?? { x: 0, y: 0, z: 0 };
      for (const rect of h.rects) {
        const pos: number[] = [];
        for (const v of rect) {
          pos.push(v.x + n.x * PART_LIFT, v.y + n.y * PART_LIFT, v.z + n.z * PART_LIFT);
        }
        const g = new BufferGeometry();
        g.setAttribute('position', new Float32BufferAttribute(pos, 3));
        g.setIndex([0, 1, 2, 0, 2, 3]);
        const fill = new Mesh(g, this.partFill);
        const edge = new BufferGeometry();
        edge.setAttribute('position', new Float32BufferAttribute(pos, 3));
        const line = new LineLoop(edge, this.partLines);
        fill.renderOrder = 10;
        line.renderOrder = 10;
        this.partGroup.add(fill, line);
      }
    }
    this.invalidate();
  }

  /** Faces drawn and the type colour of each, for tests. */
  faces(): { surfaceId: string; color: number }[] {
    return [...this.roomCache.values()].flatMap((e) => e.faces);
  }

  /** Surface ids drawn highlighted now, for tests. */
  highlighted(): string[] {
    return this.highlight.children
      .filter((c): c is Mesh => c instanceof Mesh)
      .map((m) => String(m.userData.surfaceId));
  }

  /** Override markers in the scene, for tests. */
  markerCount(): number {
    return [...this.roomCache.values()].reduce((n, e) => n + e.markers, 0);
  }

  private clear(group: Group): void {
    for (const child of [...group.children]) {
      group.remove(child);
      (child as Mesh).geometry?.dispose();
    }
  }

  private disposeEntry(entry: RoomEntry): void {
    for (const o of entry.objects) (o as Mesh).geometry?.dispose();
  }

  /** The room's faces as one coloured mesh, its outlines as one line object, its markers as one. */
  private buildRoom(roomId: string, key: string, surfaces: Surface[]): RoomEntry {
    const pos: number[] = [];
    const col: number[] = [];
    const index: number[] = [];
    const lines: number[] = [];
    const marks: number[] = [];
    const faces: RoomEntry['faces'] = [];
    for (const s of surfaces) {
      const color = this.materials.get(s.type.effective)!.color;
      const base = pos.length / 3;
      for (const v of s.vertices) {
        pos.push(v.x, v.y, v.z);
        col.push(color.r, color.g, color.b);
      }
      index.push(base, base + 1, base + 2, base, base + 2, base + 3);
      loopSegments(s, 0, lines);
      if (s.type.overridden) loopSegments(s, MARKER_LIFT, marks);
      faces.push({ surfaceId: s.id, color: color.getHex() });
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new Float32BufferAttribute(col, 3));
    geo.setIndex(index);
    const mesh = new Mesh(geo, this.roomMaterial);
    mesh.userData = { roomId, surfaceIds: faces.map((f) => f.surfaceId) };
    const objects: Object3D[] = [mesh, new LineSegments(segments(lines), this.outlineMaterial)];
    if (marks.length > 0) objects.push(new LineSegments(segments(marks), this.markerMaterial));
    for (const o of objects) o.userData.roomId = roomId;
    return { key, objects, faces, markers: surfaces.filter((s) => s.type.overridden).length };
  }

  private syncRooms(): void {
    const rooms = getState().project.model.rooms;
    if (rooms === this.lastRooms) {
      this.syncSelection();
      return;
    }
    this.lastRooms = rooms;
    this.clear(this.highlight);
    // Rebuild only the rooms that changed: disposing and creating a geometry costs GL calls,
    // and a nudge changes one room and its neighbours out of fifty (T18).
    const set = deriveSurfaces(getState().project.model);
    const byRoom = new Map<string, Surface[]>();
    for (const s of set.all) {
      const list = byRoom.get(s.roomId);
      if (list) list.push(s);
      else byRoom.set(s.roomId, [s]);
    }
    const previous = this.roomCache;
    this.roomCache = new Map();
    this.rooms.clear();
    for (const [roomId, surfaces] of byRoom) {
      const key = surfaces.map(faceKey).join('/');
      let entry = previous.get(roomId);
      if (entry && entry.key === key) previous.delete(roomId);
      else entry = this.buildRoom(roomId, key, surfaces);
      this.roomCache.set(roomId, entry);
      this.rooms.add(...entry.objects);
    }
    for (const entry of previous.values()) this.disposeEntry(entry);
    this.rooms.add(this.highlight, this.partGroup);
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
    this.clear(this.partGroup);
    this.scene.remove(this.rooms, this.preview);
    for (const m of this.materials.values()) m.dispose();
    this.roomMaterial.dispose();
    this.roomCache.clear();
    this.outlineMaterial.dispose();
    this.markerMaterial.dispose();
    this.highlightLines.dispose();
    this.highlightFill.dispose();
    this.previewLines.dispose();
    this.previewFill.dispose();
    this.partFill.dispose();
    this.partLines.dispose();
  }
}

// ---------------------------------------------------------------- screenPoint (test hook)

export interface ScreenPoint {
  /** Page (client) coordinates, ready for `page.mouse`. */
  x: number;
  y: number;
}

/** Maps a world point to page pixels through the drawn camera, or null (T29). */
export type WorldProjector = (p: Vec3) => ScreenPoint | null;
let worldProjector: WorldProjector | null = null;

/** The viewport registers its projector here on mount and clears it (null) on unmount. */
export function setScreenPointProbe(fn: WorldProjector | null): void {
  worldProjector = fn;
}

/** A world point on screen through the registered projector; null when no viewport is mounted. */
export function projectWorld(p: Vec3): ScreenPoint | null {
  return worldProjector ? worldProjector(p) : null;
}

const scratch = new Vector3();

/**
 * Projects a world point through `camera` (matrices already up to date) to client coordinates
 * inside `rect`. Null when the result is not finite or NDC z is outside [-1, 1] (behind the
 * camera, or beyond near or far).
 */
export function projectToRect(
  p: Vec3,
  camera: Camera,
  rect: { left: number; top: number; width: number; height: number },
): ScreenPoint | null {
  scratch.set(p.x, p.y, p.z).project(camera);
  if (!Number.isFinite(scratch.x) || !Number.isFinite(scratch.y)) return null;
  if (!Number.isFinite(scratch.z) || scratch.z < -1 || scratch.z > 1) return null;
  return {
    x: rect.left + ((scratch.x + 1) / 2) * rect.width,
    y: rect.top + ((1 - scratch.y) / 2) * rect.height,
  };
}
