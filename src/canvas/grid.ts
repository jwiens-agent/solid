// The ground grid (z = 0) and snapping (PLAN §3.6, R4.1).
import {
  BufferGeometry,
  Float32BufferAttribute,
  LineSegments,
  ShaderMaterial,
  type Object3D,
} from 'three';
import type { GroundPoint } from '../core/command';
import { round6 } from '../model/geometry';

/** A heavier line every this many grid steps. */
export const MAJOR_EVERY = 10;
/** Steps drawn on each side of the origin. */
export const HALF_STEPS = 100;

export interface SnapSettings {
  gridSize: number;
  snap: boolean;
}

/** Rounds to the nearest grid line when snapping is on. A bad grid size leaves the value as it is. */
export function snapValue(value: number, settings: SnapSettings): number {
  if (!settings.snap || !(settings.gridSize > 0) || !Number.isFinite(value)) return value;
  return round6(Math.round(value / settings.gridSize) * settings.gridSize);
}

/** A new point; the input is not changed. */
export function snapPoint(point: GroundPoint, settings: SnapSettings): GroundPoint {
  return { x: snapValue(point.x, settings), y: snapValue(point.y, settings) };
}

const vertexShader = /* glsl */ `
  attribute float major;
  varying float vMajor;
  varying vec2 vXY;
  void main() {
    vMajor = major;
    vXY = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform float uRadius;
  varying float vMajor;
  varying vec2 vXY;
  void main() {
    float fade = 1.0 - smoothstep(0.5 * uRadius, uRadius, length(vXY));
    vec3 minor = vec3(0.30, 0.34, 0.41);
    vec3 heavy = vec3(0.52, 0.58, 0.68);
    float alpha = mix(0.45, 0.9, vMajor) * fade;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(mix(minor, heavy, vMajor), alpha);
  }
`;

export interface GridHandle {
  object: Object3D;
  /** The grid size it was built for, metres. */
  size: number;
  dispose(): void;
}

/** Builds the grid for `size` metres. The caller adds `object` to a scene and calls `dispose`. */
export function createGrid(size: number): GridHandle {
  if (!(size > 0) || !Number.isFinite(size)) throw new RangeError('Grid size must be above 0');
  const extent = HALF_STEPS * size;
  const positions: number[] = [];
  const majors: number[] = [];
  // Each line is cut into short segments. Software GL drivers (SwiftShader, llvmpipe) draw
  // long lines that cross the camera plane wrongly, and cutting them avoids that.
  for (let i = -HALF_STEPS; i <= HALF_STEPS; i++) {
    const m = i % MAJOR_EVERY === 0 ? 1 : 0;
    const c = i * size;
    for (let s = -HALF_STEPS; s < HALF_STEPS; s += MAJOR_EVERY) {
      const a = s * size;
      const b = (s + MAJOR_EVERY) * size;
      positions.push(c, a, 0, c, b, 0, a, c, 0, b, c, 0);
      majors.push(m, m, m, m);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('major', new Float32BufferAttribute(majors, 1));
  const material = new ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: { uRadius: { value: extent } },
    transparent: true,
    depthWrite: false,
  });
  const object = new LineSegments(geometry, material);
  object.frustumCulled = false;
  object.name = 'grid';
  return {
    object,
    size,
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
