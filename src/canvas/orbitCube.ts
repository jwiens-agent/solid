// The orbit cube (PLAN §3.6, R4.2): a small labelled cube in a corner of the viewport that
// turns with the main camera. A click on it picks one of 26 regions (6 faces, 12 edges, 8
// corners) and the viewport runs `view.setOrientation` for that region's direction.
// The picking maths needs no WebGL, so it is unit-tested directly.
import {
  BoxGeometry,
  CanvasTexture,
  EdgesGeometry,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
  type Material,
  type WebGLRenderer,
} from 'three';
import type { Vec3 } from '../model/types';
import type { CameraController } from './camera';

/** Side length of the cube widget on screen, CSS pixels. */
export const CUBE_SIZE = 112;
/** Gap between the widget and the corner of the viewport. */
export const CUBE_MARGIN = 10;
/** Width of the edge and corner bands, as a fraction of the cube's edge. */
export const EDGE_BAND = 0.2;

const CUBE_FOV = 30;
const CUBE_DISTANCE = 3.6;

/** Which side of the cube along each axis: -1, 0 or +1. Not (0, 0, 0). */
export type Region = readonly [number, number, number];

export interface CubePoint {
  x: number;
  y: number;
}

export interface CubeInfo {
  /** The widget's box in canvas CSS pixels. */
  rect: { x: number; y: number; size: number };
  /** View direction and screen-up of the cube's own camera, as last drawn. */
  viewDirection: Vec3;
  up: Vec3;
  /** Where each clickable region shows on screen (canvas CSS pixels), or null if it is hidden. */
  regions: Record<string, CubePoint | null>;
}

const AXIS_NAMES: readonly [
  readonly [string, string],
  readonly [string, string],
  readonly [string, string],
] = [
  ['Left', 'Right'], // x
  ['Front', 'Back'], // y: Front looks from -y toward +y
  ['Bottom', 'Top'], // z
];

/** All 26 regions. */
export const REGIONS: readonly Region[] = (() => {
  const out: Region[] = [];
  for (const x of [-1, 0, 1]) {
    for (const y of [-1, 0, 1]) {
      for (const z of [-1, 0, 1]) {
        if (x !== 0 || y !== 0 || z !== 0) out.push([x, y, z]);
      }
    }
  }
  return out;
})();

export function regionKey(r: Region): string {
  return r.join(',');
}

/** "Top", "Front-Right", "Top-Front-Right": the vertical side first, then y, then x. */
export function regionName(r: Region): string {
  const parts: string[] = [];
  for (const axis of [2, 1, 0] as const) {
    const s = r[axis];
    if (s !== 0) parts.push(AXIS_NAMES[axis][s > 0 ? 1 : 0]);
  }
  return parts.join('-');
}

/**
 * The region a point on the cube's surface belongs to. The cube spans -0.5..0.5 on each axis:
 * a coordinate within `EDGE_BAND` of a face counts as that side, the rest as the middle.
 */
export function regionFromPoint(p: Vec3): Region {
  const side = (v: number) => (Math.abs(v) > 0.5 - EDGE_BAND ? Math.sign(v) : 0);
  return [side(p.x), side(p.y), side(p.z)];
}

/**
 * The view direction (from the camera toward the target) for a region: the camera sits on the
 * region's side. Front looks from -y toward +y, so its direction is +y.
 */
export function directionForRegion(r: Region): Vec3 {
  const len = Math.hypot(r[0], r[1], r[2]);
  return { x: 0 - r[0] / len, y: 0 - r[1] / len, z: 0 - r[2] / len };
}

function faceTexture(label: string): CanvasTexture | null {
  if (typeof document === 'undefined' || /jsdom/i.test(navigator.userAgent)) return null;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null; // jsdom has no 2D context; the face stays a plain colour
  ctx.fillStyle = '#4c566a';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#8f9bb3';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 122, 122);
  ctx.fillStyle = '#eceff4';
  ctx.font = 'bold 28px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 64, 66);
  return new CanvasTexture(canvas);
}

/**
 * BoxGeometry's faces in material-group order, each with the world direction its label's
 * "up" points. The scene is z-up: side labels stand upright (+z), Top reads with north (+y) up
 * like the plan view, and Bottom reads with +y up as seen from below.
 */
const FACES: readonly { normal: Vec3; up: Vec3 }[] = [
  { normal: { x: 1, y: 0, z: 0 }, up: { x: 0, y: 0, z: 1 } }, // Right
  { normal: { x: -1, y: 0, z: 0 }, up: { x: 0, y: 0, z: 1 } }, // Left
  { normal: { x: 0, y: 1, z: 0 }, up: { x: 0, y: 0, z: 1 } }, // Back
  { normal: { x: 0, y: -1, z: 0 }, up: { x: 0, y: 0, z: 1 } }, // Front
  { normal: { x: 0, y: 0, z: 1 }, up: { x: 0, y: 1, z: 0 } }, // Top
  { normal: { x: 0, y: 0, z: -1 }, up: { x: 0, y: 1, z: 0 } }, // Bottom
];

/**
 * A unit cube whose texture coordinates are rewritten per face, so each label reads upright and
 * not mirrored from outside. Texture +v is the face's up; texture +u is "right" for a viewer
 * outside looking at the face (look direction x up).
 */
export function createCubeGeometry(): BoxGeometry {
  const geometry = new BoxGeometry(1, 1, 1);
  const pos = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');
  FACES.forEach(({ normal: n, up }, face) => {
    // right = (-normal) x up
    const right = {
      x: -(n.y * up.z - n.z * up.y),
      y: -(n.z * up.x - n.x * up.z),
      z: -(n.x * up.y - n.y * up.x),
    };
    for (let i = face * 4; i < face * 4 + 4; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      uv.setXY(
        i,
        0.5 + x * right.x + y * right.y + z * right.z,
        0.5 + x * up.x + y * up.y + z * up.z,
      );
    }
  });
  uv.needsUpdate = true;
  return geometry;
}

const tmpPoint = new Vector3();
const ndc = new Vector2();

export class OrbitCube {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(CUBE_FOV, 1, 0.1, 20);
  private readonly mesh: Mesh;
  private readonly raycaster = new Raycaster();
  private readonly disposables: { dispose(): void }[] = [];
  private box = { x: 0, y: CUBE_MARGIN, size: CUBE_SIZE };
  private readonly drawnDir = new Vector3(0, 1, 0);
  private readonly drawnUp = new Vector3(0, 0, 1);

  constructor() {
    // BoxGeometry's material groups run +x, -x, +y, -y, +z, -z.
    const labels = ['Right', 'Left', 'Back', 'Front', 'Top', 'Bottom'];
    const materials: Material[] = labels.map((label) => {
      const map = faceTexture(label);
      if (map) this.disposables.push(map);
      return new MeshBasicMaterial(map ? { map } : { color: 0x4c566a });
    });
    const geometry = createCubeGeometry();
    this.mesh = new Mesh(geometry, materials);
    const edges = new EdgesGeometry(geometry);
    const lines = new LineSegments(edges, new LineBasicMaterial({ color: 0xd8dee9 }));
    this.scene.add(this.mesh, lines);
    this.disposables.push(geometry, edges, lines.material as Material, ...materials);
    this.scene.updateMatrixWorld(true);
  }

  /** Puts the widget in the top-right corner of a canvas of this CSS size. */
  layout(width: number): void {
    this.box = { x: Math.max(0, width - CUBE_SIZE - CUBE_MARGIN), y: CUBE_MARGIN, size: CUBE_SIZE };
  }

  rect(): { x: number; y: number; size: number } {
    return { ...this.box };
  }

  contains(x: number, y: number): boolean {
    const b = this.box;
    return x >= b.x && x <= b.x + b.size && y >= b.y && y <= b.y + b.size;
  }

  /** Turns the cube with the main camera: same view direction, same screen-up. */
  sync(controller: CameraController): void {
    controller.direction(this.drawnDir);
    controller.viewUp(this.drawnUp);
    this.camera.up.copy(this.drawnUp);
    this.camera.position.copy(tmpPoint.copy(this.drawnDir).multiplyScalar(-CUBE_DISTANCE));
    this.camera.updateMatrixWorld();
    this.camera.lookAt(0, 0, 0);
    this.camera.updateMatrixWorld();
    this.camera.updateProjectionMatrix();
  }

  /** The region under a canvas point, or null when the point misses the cube. */
  pick(x: number, y: number): Region | null {
    if (!this.contains(x, y)) return null;
    const b = this.box;
    ndc.set(((x - b.x) / b.size) * 2 - 1, -(((y - b.y) / b.size) * 2 - 1));
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = this.raycaster.intersectObject(this.mesh, false)[0];
    return hit ? regionFromPoint(hit.point) : null;
  }

  /** Canvas position of the middle of a region's patch on a face turned toward us, or null. */
  regionPoint(r: Region): CubePoint | null {
    const cam = this.camera.position;
    let axis = -1;
    let best = 0.5; // a face shows when the camera is beyond it
    for (const i of [0, 1, 2] as const) {
      const side = r[i];
      if (side === 0) continue;
      const beyond = side * cam.getComponent(i);
      if (beyond > best) {
        best = beyond;
        axis = i;
      }
    }
    if (axis < 0) return null;
    const p = [0, 0, 0];
    for (const i of [0, 1, 2] as const) {
      const side = r[i];
      p[i] = i === axis ? side * 0.5 : side * (0.5 - EDGE_BAND / 2);
    }
    tmpPoint.set(p[0] ?? 0, p[1] ?? 0, p[2] ?? 0).project(this.camera);
    const b = this.box;
    return {
      x: b.x + ((tmpPoint.x + 1) / 2) * b.size,
      y: b.y + ((1 - tmpPoint.y) / 2) * b.size,
    };
  }

  info(): CubeInfo {
    const regions: Record<string, CubePoint | null> = {};
    for (const r of REGIONS) regions[regionKey(r)] = this.regionPoint(r);
    return {
      rect: this.rect(),
      viewDirection: { x: this.drawnDir.x, y: this.drawnDir.y, z: this.drawnDir.z },
      up: { x: this.drawnUp.x, y: this.drawnUp.y, z: this.drawnUp.z },
      regions,
    };
  }

  /** Draws the cube into its corner of the canvas, over what is already there. */
  render(gl: WebGLRenderer, canvasWidth: number, canvasHeight: number): void {
    const b = this.box;
    const autoClear = gl.autoClear;
    gl.autoClear = false;
    gl.setScissorTest(true);
    // WebGL viewports count from the bottom.
    gl.setViewport(b.x, canvasHeight - b.y - b.size, b.size, b.size);
    gl.setScissor(b.x, canvasHeight - b.y - b.size, b.size, b.size);
    gl.clearDepth();
    gl.render(this.scene, this.camera);
    gl.setScissorTest(false);
    gl.setViewport(0, 0, canvasWidth, canvasHeight);
    gl.autoClear = autoClear;
  }

  dispose(): void {
    for (const d of this.disposables) d.dispose();
    this.disposables.length = 0;
  }
}
