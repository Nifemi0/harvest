/* eslint-disable @typescript-eslint/no-explicit-any -- offline still renderer, takes a pinned three build */
import { createSeedhead } from "/home/user/harvest/src/scene/seedhead";
export function create(THREE: any, { variant }: { w: number; h: number; variant: string }) {
  const s = createSeedhead(THREE, variant === "results" ? { spread: 0.8, fogNear: 10, fogFar: 13.6 } : { spread: 0.68 });
  if (variant === "results") {
    s.head.rotation.set(0.12, -0.35, 0.06);
    s.head.position.set(0.05, -1.95, 0);
    s.camera.position.set(0, 0.3, 11.5); s.camera.lookAt(-1.7, 0.25, 0);
  } else if (variant === "phone") {
    s.head.rotation.set(0.1, -0.5, 0.05);
    s.head.position.set(0, -0.6, 0);
    s.camera.position.set(0, 0.2, 8.4); s.camera.lookAt(0.6, 0.6, 0);
  } else {
    s.head.rotation.set(0.12, -0.35, 0.06);
    s.head.position.set(0.1, -1.35, 0);
    s.camera.position.set(0, 0.3, 10.5); s.camera.lookAt(-2.0, 0.62, 0);
  }
  s.head.updateMatrixWorld(true);
  for (const k of Object.keys(s.anchors)) s.anchors[k].applyMatrix4(s.head.matrixWorld);
  return s;
}
