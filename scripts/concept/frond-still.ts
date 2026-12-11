/* eslint-disable @typescript-eslint/no-explicit-any -- offline still renderer, takes a pinned three build */
import { createFrond } from "/home/user/harvest/src/scene/frond";
export function create(THREE: any, { variant }: { w: number; h: number; variant: string }) {
  const s = createFrond(THREE);
  if (variant === "results") { s.camera.position.set(0, 0, 17.5); s.camera.lookAt(-1.6, -0.15, 0); }
  else { s.camera.position.set(0, 0, 17.5); s.camera.lookAt(-2.7, -0.15, 0); }
  return s;
}
