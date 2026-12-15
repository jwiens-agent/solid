// T33 round 1 (tester): ortho rays start on the near plane; perspective rays unchanged.
import { OrthographicCamera, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { ORTHO_FAR, ORTHO_NEAR } from './camera';
import { cameraRay, groundPointAt } from './pointer';

function oblique() {
  const cam = new OrthographicCamera(-4, 4, 3, -3, ORTHO_NEAR, ORTHO_FAR);
  cam.position.set(10, -8, 12);
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld();
  cam.updateProjectionMatrix();
  return cam;
}

describe('T33 round 1 tester: cameraRay origin', () => {
  it('ortho origin sits exactly `near` in front of the camera plane, at the pixel x/y', () => {
    const cam = oblique();
    const fwd = new Vector3();
    cam.getWorldDirection(fwd);
    for (const [nx, ny] of [
      [0, 0],
      [-0.9, 0.7],
      [0.5, -0.3],
    ] as const) {
      const out = { origin: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } };
      cameraRay(cam, nx, ny, out);
      const o = new Vector3(out.origin.x, out.origin.y, out.origin.z);
      expect(o.clone().sub(cam.position).dot(fwd)).toBeCloseTo(cam.near, 9);
      const ndc = o.clone().project(cam);
      expect(ndc.x).toBeCloseTo(nx, 9);
      expect(ndc.y).toBeCloseTo(ny, 9);
      expect(ndc.z).toBeCloseTo(-1, 9);
      expect(out.dir.x * fwd.x + out.dir.y * fwd.y + out.dir.z * fwd.z).toBeCloseTo(1, 9);
    }
  });
  it('a plane between camera and near plane is not hit; one past it is', () => {
    const cam = oblique();
    const d = cam.position.length(); // camera to origin along view
    expect(groundPointAt(cam, 0, 0, 0)).not.toBeNull();
    // Camera z = 12; view not vertical, so test with a plane that the centre ray crosses
    // before depth `near`: z just under the camera height.
    const fwd = new Vector3();
    cam.getWorldDirection(fwd);
    const t = (cam.near * 0.5) / -fwd.z; // ray param from camera plane for depth near/2
    const zIn = cam.position.z + (fwd.z * (cam.near * 0.5)) / 1;
    expect(t).toBeGreaterThan(0);
    expect(groundPointAt(cam, 0, 0, zIn)).toBeNull();
    expect(d).toBeGreaterThan(cam.near);
  });
  it('perspective rays still start at the camera', () => {
    const cam = new PerspectiveCamera(50, 4 / 3, 0.05, 5000);
    cam.position.set(3, 4, 5);
    cam.lookAt(0, 0, 0);
    cam.updateMatrixWorld();
    cam.updateProjectionMatrix();
    const out = { origin: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } };
    cameraRay(cam, 0.2, 0.1, out);
    expect(out.origin).toEqual({ x: 3, y: 4, z: 5 });
  });
});
