/* eslint-disable @typescript-eslint/no-explicit-any -- offline still renderer, takes a pinned three build */
import { createFarmland } from "/home/user/harvest/src/scene/farmland";
export function create(THREE: any, { variant }: { w: number; h: number; variant: string }) {
  const s = createFarmland(THREE);
  if (variant === "results") { s.camera.position.set(14, 128, 52); s.camera.lookAt(14, 0, -16); }
  else { s.camera.position.set(4, 105, 40); s.camera.lookAt(4, 0, -22); }
  s.camera.updateMatrixWorld(true);
  return s;
}
