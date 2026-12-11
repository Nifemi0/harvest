/* eslint-disable @typescript-eslint/no-explicit-any -- offline still renderer, takes a pinned three build */
import { createFrond } from "/home/user/harvest/src/scene/frond";
export function create(THREE: any, { variant }: { w: number; h: number; variant: string }) {
  const s = createFrond(THREE);
  s.group.rotation.set(0.1, -0.28, -0.06);
  if (variant === "results") { s.camera.position.set(0, 0, 17.5); s.camera.lookAt(-1.6, -0.15, 0); }
  else { s.camera.position.set(0, 0, 17.5); s.camera.lookAt(-2.7, -0.15, 0); }
  s.group.updateMatrixWorld(true);
  for (const k of Object.keys(s.anchors)) s.anchors[k].applyMatrix4(s.group.matrixWorld);
  return s;
}
