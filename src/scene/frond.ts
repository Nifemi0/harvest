// Concept C: a fern frond drawn as a herbarium plate, ink lines on white
// paper. Leaves are real 3D surfaces so the frond turns and sways; the five
// withered leaves near the base are the losing bags.
import type * as T from "three";

type Three = typeof T;

export const FROND_COLORS = { paper: "#f3f3ef", ink: "#151513", faint: "#b9b9b3", loss: "#ff4a1c" };

export type FrondOptions = { pairs?: number; withered?: number[] };

export function createFrond(three: Three, o: FrondOptions = {}) {
  const scene = new three.Scene();
  scene.background = new three.Color(FROND_COLORS.paper);
  const group = new three.Group();
  scene.add(group);
  const anchors: Record<string, T.Vector3> = {};

  const rachis = new three.CatmullRomCurve3([
    new three.Vector3(0.5, -3.7, 0), new three.Vector3(0.25, -2.2, 0.15), new three.Vector3(0.15, -0.6, 0.3),
    new three.Vector3(-0.2, 0.9, 0.2), new three.Vector3(-0.85, 2.15, -0.05), new three.Vector3(-1.75, 2.8, -0.3),
  ]);
  const ink = new three.LineBasicMaterial({ color: FROND_COLORS.ink });
  const paper = new three.MeshBasicMaterial({ color: FROND_COLORS.paper, side: three.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  const red = new three.MeshBasicMaterial({ color: FROND_COLORS.loss, side: three.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });

  const lines: number[] = [];
  const pushLine = (pts: T.Vector3[]) => { for (let i = 0; i < pts.length - 1; i++) lines.push(pts[i].x, pts[i].y, pts[i].z, pts[i + 1].x, pts[i + 1].y, pts[i + 1].z); };
  pushLine(rachis.getPoints(160));
  // a second stroke beside the stalk gives it weight, the way a pen would
  pushLine(rachis.getPoints(160).map((p, i, a) => p.clone().add(new three.Vector3(0.035 * (1 - i / a.length), 0, 0))));

  const pairs = o.pairs ?? 24;
  const withered = new Set(o.withered ?? [2, 9, 14, 21, 27]);
  const N0 = new three.Vector3(0, 0, 1);
  let leaf = 0;
  const lossOrder: number[] = [];
  for (let k = 0; k < pairs; k++) {
    const t = 0.1 + (k / (pairs - 1)) * 0.84;
    const P = rachis.getPointAt(t), Tg = rachis.getTangentAt(t);
    const L = 1.55 * Math.pow(1 - t, 0.85) * Math.min(1, (t - 0.04) * 4.2);
    for (const side of [-1, 1]) {
      const S = new three.Vector3().crossVectors(Tg, N0).normalize().multiplyScalar(side);
      const D = S.clone().addScaledVector(Tg, 0.42).normalize();
      const W = new three.Vector3().crossVectors(N0, D).normalize();
      const lobes = Math.max(3, Math.round(L * 7));
      const map = (x: number, y: number) => P.clone().addScaledVector(D, x).addScaledVector(W, y)
        .addScaledVector(N0, -0.16 * x * x + 0.06 * side * y);
      const top: [number, number][] = [], bot: [number, number][] = [];
      const steps = lobes * 10;
      for (let i = 0; i <= steps; i++) {
        const x = (i / steps) * L;
        const env = 0.2 * L * Math.pow(1 - x / L, 0.75) * Math.min(1, (x / L) * 6 + 0.35);
        const lobe = 0.62 + 0.38 * Math.pow(Math.abs(Math.sin((x / L) * lobes * Math.PI)), 0.6);
        top.push([x, env * lobe]); bot.push([x, -env * lobe]);
      }
      const outline = [...top, ...bot.reverse()];
      const shape = new three.Shape(outline.map(([x, y]) => new three.Vector2(x, y)));
      const g = new three.ShapeGeometry(shape);
      const pos = g.getAttribute("position");
      for (let i = 0; i < pos.count; i++) { const v = map(pos.getX(i), pos.getY(i)); pos.setXYZ(i, v.x, v.y, v.z); }
      const isLoss = withered.has(leaf);
      group.add(new three.Mesh(g, isLoss ? red : paper));
      pushLine([...outline, outline[0]].map(([x, y]) => map(x, y)));
      pushLine([0, 0.25, 0.5, 0.75, 0.96].map((f) => map(f * L, 0)));
      // veins into each lobe
      for (let j = 0; j < lobes; j++) {
        const xc = ((j + 0.5) / lobes) * L;
        const env = 0.2 * L * Math.pow(1 - xc / L, 0.75) * 0.8;
        pushLine([map(xc - 0.04 * L, 0), map(xc + 0.02 * L, env)]);
        pushLine([map(xc - 0.04 * L, 0), map(xc + 0.02 * L, -env)]);
      }
      if (isLoss) { lossOrder.push(leaf); anchors["loss" + (lossOrder.length - 1)] = map(L * 0.55, 0); }
      leaf++;
    }
  }
  const tip = rachis.getPointAt(1);
  const lg = new three.BufferGeometry();
  lg.setAttribute("position", new three.Float32BufferAttribute(lines, 3));
  group.add(new three.LineSegments(lg, ink));
  anchors.base = rachis.getPointAt(0);
  anchors.tip = tip;
  const camera = new three.PerspectiveCamera(24, 1, 0.1, 60);
  return { scene, camera, group, anchors };
}
