/* eslint-disable @typescript-eslint/no-explicit-any -- offline renderer, takes a pinned three build */
// Still frames of the frond for browsers without WebGL: one per withered count, cropped to the
// frond, with each withered leaf's position as a fraction of the image.
import { createFrond } from "../../src/scene/frond";
import { FERN_COLORS, witheredLeaves } from "../../src/app/fern-leaves";
export function render(THREE: any, renderer: any, gl: any, H: number, n: number) {
  const s = createFrond(THREE, { withered: witheredLeaves(n), colors: FERN_COLORS });
  s.update({ draw: 1, time: 0, pointer: { x: 0, y: 0 }, stir: 0, fall: [] });
  const box = new THREE.Box3().setFromObject(s.group);
  const mid = box.getCenter(new THREE.Vector3());
  const ext = box.getSize(new THREE.Vector3());
  const pad = 1.04;
  const aspect = ext.x / ext.y;
  const W = Math.round(H * aspect);
  const cam = s.camera;
  cam.aspect = aspect;
  cam.updateProjectionMatrix();
  const tan = Math.tan(((cam.fov / 2) * Math.PI) / 180);
  const dist = (ext.y * 0.5 * pad) / tan;
  cam.position.set(mid.x, mid.y, mid.z + dist);
  cam.lookAt(mid.x, mid.y, mid.z);
  renderer.setSize(W, H, false);
  renderer.render(s.scene, cam);
  const px = new Uint8Array(W * H * 4);
  gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const anchors: number[][] = [];
  const v = new THREE.Vector3();
  for (let i = 0; i < s.lossCount; i++) {
    s.lossAnchor(i, v).project(cam);
    anchors.push([+((v.x + 1) / 2).toFixed(4), +((1 - v.y) / 2).toFixed(4)]);
  }
  return { W, H, px, anchors };
}
