import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CameraController } from './camera';
import {
  CUBE_MARGIN,
  CUBE_SIZE,
  OrbitCube,
  createCubeGeometry,
  REGIONS,
  directionForRegion,
  regionFromPoint,
  regionKey,
  regionName,
  type Region,
} from './orbitCube';

const instant = { now: () => 0, schedule: () => 0, cancel: () => {} };

function cubeFor(direction: { x: number; y: number; z: number }) {
  const controller = new CameraController(instant);
  controller.setView(direction, { x: 0, y: 0, z: 0 }, { duration: 0 });
  const cube = new OrbitCube();
  cube.layout(800);
  cube.sync(controller);
  return { controller, cube };
}

describe('regions', () => {
  it('has 26 distinct regions: 6 faces, 12 edges, 8 corners', () => {
    expect(REGIONS).toHaveLength(26);
    expect(new Set(REGIONS.map(regionKey)).size).toBe(26);
    const kind = (r: Region) => r.filter((s) => s !== 0).length;
    expect(REGIONS.filter((r) => kind(r) === 1)).toHaveLength(6);
    expect(REGIONS.filter((r) => kind(r) === 2)).toHaveLength(12);
    expect(REGIONS.filter((r) => kind(r) === 3)).toHaveLength(8);
    expect(new Set(REGIONS.map(regionName)).size).toBe(26);
  });

  it('names the six faces', () => {
    expect(regionName([0, 0, 1])).toBe('Top');
    expect(regionName([0, 0, -1])).toBe('Bottom');
    expect(regionName([0, -1, 0])).toBe('Front');
    expect(regionName([0, 1, 0])).toBe('Back');
    expect(regionName([-1, 0, 0])).toBe('Left');
    expect(regionName([1, 0, 0])).toBe('Right');
    expect(regionName([1, -1, 1])).toBe('Top-Front-Right');
  });

  it('classifies a surface point by its bands', () => {
    expect(regionFromPoint({ x: 0, y: 0, z: 0.5 })).toEqual([0, 0, 1]);
    expect(regionFromPoint({ x: 0.2, y: -0.29, z: 0.5 })).toEqual([0, 0, 1]);
    expect(regionFromPoint({ x: 0.4, y: 0, z: 0.5 })).toEqual([1, 0, 1]);
    expect(regionFromPoint({ x: -0.5, y: 0.45, z: -0.45 })).toEqual([-1, 1, -1]);
  });

  it('the camera sits on the clicked side: Front looks from -y toward +y', () => {
    expect(directionForRegion([0, -1, 0])).toEqual({ x: 0, y: 1, z: 0 });
    expect(directionForRegion([0, 0, 1])).toEqual({ x: 0, y: 0, z: -1 });
    expect(directionForRegion([1, 0, 0])).toEqual({ x: -1, y: 0, z: 0 });
  });

  it('a corner gives an isometric direction and an edge a 45 degree one', () => {
    const iso = directionForRegion([1, -1, 1]);
    const k = 1 / Math.sqrt(3);
    expect(iso.x).toBeCloseTo(-k, 12);
    expect(iso.y).toBeCloseTo(k, 12);
    expect(iso.z).toBeCloseTo(-k, 12);
    const edge = directionForRegion([0, -1, 1]);
    const angleToDown = (Math.acos(-edge.z) * 180) / Math.PI;
    expect(angleToDown).toBeCloseTo(45, 9);
    expect(edge.x).toBe(0);
  });
});

describe('picking', () => {
  it('the widget sits in the top-right corner', () => {
    const cube = new OrbitCube();
    cube.layout(800);
    expect(cube.rect()).toEqual({
      x: 800 - CUBE_SIZE - CUBE_MARGIN,
      y: CUBE_MARGIN,
      size: CUBE_SIZE,
    });
    expect(cube.contains(500, 300)).toBe(false);
    expect(cube.pick(500, 300)).toBeNull();
  });

  it('clicking the drawn position of each visible region picks that region, from many views', () => {
    const views = [
      { x: -5, y: 7, z: -5 }, // home
      { x: 0, y: 0, z: -1 },
      { x: 0, y: 0, z: 1 },
      { x: 0, y: 1, z: 0 },
      { x: 1, y: 0.3, z: -0.2 },
      { x: -0.4, y: -0.7, z: 0.5 },
    ];
    for (const view of views) {
      const { cube } = cubeFor(view);
      let visible = 0;
      for (const region of REGIONS) {
        const p = cube.regionPoint(region);
        if (!p) continue;
        visible++;
        expect(cube.contains(p.x, p.y)).toBe(true);
        expect(cube.pick(p.x, p.y), `${regionName(region)} from ${JSON.stringify(view)}`).toEqual(
          region,
        );
      }
      // Every view shows at least one face, and info() lists all 26 regions.
      expect(visible).toBeGreaterThanOrEqual(7);
      expect(Object.keys(cube.info().regions)).toHaveLength(26);
    }
  });

  it('a click that misses the cube but is inside the widget picks nothing', () => {
    const { cube } = cubeFor({ x: -5, y: 7, z: -5 });
    const r = cube.rect();
    expect(cube.pick(r.x + 1, r.y + 1)).toBeNull();
  });
});

describe('turning with the camera', () => {
  it('reports the main camera view direction and up after sync', () => {
    const { controller, cube } = cubeFor({ x: 0, y: 0, z: -1 });
    controller.orbit(40, 20, { x: 0, y: 0, z: 0 });
    cube.sync(controller);
    const info = cube.info();
    const dir = controller.direction(new Vector3());
    expect(info.viewDirection.x).toBeCloseTo(dir.x, 12);
    expect(info.viewDirection.y).toBeCloseTo(dir.y, 12);
    expect(info.viewDirection.z).toBeCloseTo(dir.z, 12);
    const cubeDir = cube.camera.getWorldDirection(new Vector3());
    expect(cubeDir.angleTo(dir)).toBeLessThan(1e-9);
  });
});

describe('face labels', () => {
  // For each face: the world direction of texture +v ("up") and +u (left to right seen from
  // outside), read from the geometry's positions and UVs.
  const faces = [
    { name: 'Right', normal: [1, 0, 0], up: [0, 0, 1] },
    { name: 'Left', normal: [-1, 0, 0], up: [0, 0, 1] },
    { name: 'Back', normal: [0, 1, 0], up: [0, 0, 1] },
    { name: 'Front', normal: [0, -1, 0], up: [0, 0, 1] },
    { name: 'Top', normal: [0, 0, 1], up: [0, 1, 0] },
    { name: 'Bottom', normal: [0, 0, -1], up: [0, 1, 0] },
  ] as const;

  it.each(faces.map((f, i) => [f.name, i, f.normal, f.up] as const))(
    '%s reads upright and unmirrored from outside',
    (_name, index, normal, up) => {
      const g = createCubeGeometry();
      const pos = g.getAttribute('position');
      const uv = g.getAttribute('uv');
      const gradient = (axis: 0 | 1) => {
        const hi = new Vector3();
        const lo = new Vector3();
        for (let i = index * 4; i < index * 4 + 4; i++) {
          const target = uv.getComponent(i, axis) > 0.5 ? hi : lo;
          target.add(new Vector3().fromBufferAttribute(pos, i));
        }
        return hi.sub(lo).normalize();
      };
      const n = new Vector3(...normal);
      const upWorld = gradient(1);
      const uWorld = gradient(0);
      // Every vertex of the face lies on its outward side.
      for (let i = index * 4; i < index * 4 + 4; i++) {
        expect(new Vector3().fromBufferAttribute(pos, i).dot(n)).toBeCloseTo(0.5, 12);
      }
      expect(upWorld.distanceTo(new Vector3(...up))).toBeLessThan(1e-9);
      // Seen from outside the viewer looks along -n, so "right" is (-n) x up.
      const right = n.clone().negate().cross(upWorld);
      expect(uWorld.distanceTo(right)).toBeLessThan(1e-9);
    },
  );
});
