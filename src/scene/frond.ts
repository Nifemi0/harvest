// The botanical plate: a fern frond drawn in ink on white paper. Leaves are
// real 3D surfaces so the frond turns, sways and answers the pointer. The
// withered leaves (vermillion) are the losing bags; selling one curls it up
// and lets it fall.
//
// Everything here takes the three namespace as an argument, so the same code
// runs in the app and in the offline still renderer (kept locally, not in the repo).
import type * as T from "three";

type Three = typeof T;

export const FROND_COLORS = { paper: "#f3f3ef", ink: "#151513", faint: "#b9b9b3", loss: "#ff4a1c" };

export type FrondOptions = {
  pairs?: number;
  withered?: number[];
  /** paper is the background; fill is the leaf colour (defaults to the paper) */
  colors?: Partial<typeof FROND_COLORS> & { fill?: string };
};

/** What the frond should look like on this frame. Everything is optional and eased by the caller. */
export type FrondState = {
  /** 0..1, the pen drawing the frond from the base up, leaves unfurling as it passes */
  draw?: number;
  /** seconds, drives the idle breeze */
  time?: number;
  /** pointer in -1..1 screen space; the frond leans toward it */
  pointer?: { x: number; y: number };
  /** 0..1, how much the pointer has just moved; leaves near it rustle */
  stir?: number;
  /** per withered leaf, 0..1 through its fall after a sale */
  fall?: number[];
};

type Leaf = {
  group: T.Group;
  fill: T.Mesh;
  lines: T.LineSegments;
  segs: number;
  t: number;
  side: number;
  L: number;
  D: T.Vector3;
  W: T.Vector3;
  fillXY: Float32Array;
  lineXY: Float32Array;
  loss: number; // index among withered leaves, or -1
  curl: number;
};

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (v: number) => 1 - Math.pow(1 - clamp(v), 3);

export function createFrond(three: Three, o: FrondOptions = {}) {
  const C = { fill: o.colors?.paper ?? FROND_COLORS.paper, ...FROND_COLORS, ...o.colors };
  const scene = new three.Scene();
  scene.background = new three.Color(C.paper);
  const group = new three.Group();
  group.rotation.set(0.1, -0.28, -0.06);
  scene.add(group);
  const anchors: Record<string, T.Vector3> = {};

  const rachis = new three.CatmullRomCurve3([
    new three.Vector3(0.5, -3.7, 0), new three.Vector3(0.25, -2.2, 0.15), new three.Vector3(0.15, -0.6, 0.3),
    new three.Vector3(-0.2, 0.9, 0.2), new three.Vector3(-0.85, 2.15, -0.05), new three.Vector3(-1.75, 2.8, -0.3),
  ]);
  const ink = new three.LineBasicMaterial({ color: C.ink });
  const paper = new three.MeshBasicMaterial({
    color: C.fill, side: three.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
  });

  // the stalk: two pen strokes side by side, interleaved so the pen draws both at once from the base up
  const RS = 200;
  const a = rachis.getPoints(RS);
  const rl: number[] = [];
  for (let i = 0; i < RS; i++) {
    const w0 = 0.035 * (1 - i / RS), w1 = 0.035 * (1 - (i + 1) / RS);
    rl.push(a[i].x, a[i].y, a[i].z, a[i + 1].x, a[i + 1].y, a[i + 1].z);
    rl.push(a[i].x + w0, a[i].y, a[i].z, a[i + 1].x + w1, a[i + 1].y, a[i + 1].z);
  }
  const rg = new three.BufferGeometry();
  rg.setAttribute("position", new three.Float32BufferAttribute(rl, 3));
  const stalk = new three.LineSegments(rg, ink);
  group.add(stalk);

  const N0 = new three.Vector3(0, 0, 1);
  const pairs = o.pairs ?? 24;
  const withered = new Set(o.withered ?? [2, 9, 14, 21, 27]);
  const leaves: Leaf[] = [];
  let lossCount = 0;
  let idx = 0;
  for (let k = 0; k < pairs; k++) {
    const t = 0.1 + (k / (pairs - 1)) * 0.84;
    const P = rachis.getPointAt(t), Tg = rachis.getTangentAt(t);
    const L = 1.55 * Math.pow(1 - t, 0.85) * Math.min(1, (t - 0.04) * 4.2);
    for (const side of [-1, 1]) {
      const S = new three.Vector3().crossVectors(Tg, N0).normalize().multiplyScalar(side);
      const D = S.clone().addScaledVector(Tg, 0.42).normalize();
      const W = new three.Vector3().crossVectors(N0, D).normalize();
      const lobes = Math.max(3, Math.round(L * 7));
      const top: [number, number][] = [], bot: [number, number][] = [];
      const steps = lobes * 10;
      for (let i = 0; i <= steps; i++) {
        const x = (i / steps) * L;
        const env = 0.2 * L * Math.pow(1 - x / L, 0.75) * Math.min(1, (x / L) * 6 + 0.35);
        const lobe = 0.62 + 0.38 * Math.pow(Math.abs(Math.sin((x / L) * lobes * Math.PI)), 0.6);
        top.push([x, env * lobe]);
        bot.push([x, -env * lobe]);
      }
      const outline = [...top, ...bot.reverse()];
      const shape = new three.Shape(outline.map(([x, y]) => new three.Vector2(x, y)));
      const fg = new three.ShapeGeometry(shape);
      const fp = fg.getAttribute("position");
      const fillXY = new Float32Array(fp.count * 2);
      for (let i = 0; i < fp.count; i++) { fillXY[i * 2] = fp.getX(i); fillXY[i * 2 + 1] = fp.getY(i); }

      // outline first (the pen goes up one edge and back down the other), then the midrib and veins
      const xy: number[] = [];
      const seg = (p: [number, number], q: [number, number]) => xy.push(p[0], p[1], q[0], q[1]);
      const closed = [...outline, outline[0]];
      for (let i = 0; i < closed.length - 1; i++) seg(closed[i], closed[i + 1]);
      const rib = [0, 0.25, 0.5, 0.75, 0.96].map((f) => [f * L, 0] as [number, number]);
      for (let i = 0; i < rib.length - 1; i++) seg(rib[i], rib[i + 1]);
      for (let j = 0; j < lobes; j++) {
        const xc = ((j + 0.5) / lobes) * L;
        const env = 0.2 * L * Math.pow(1 - xc / L, 0.75) * 0.8;
        seg([xc - 0.04 * L, 0], [xc + 0.02 * L, env]);
        seg([xc - 0.04 * L, 0], [xc + 0.02 * L, -env]);
      }
      const lineXY = new Float32Array(xy);
      const lgeo = new three.BufferGeometry();
      lgeo.setAttribute("position", new three.Float32BufferAttribute(new Float32Array((lineXY.length / 2) * 3), 3));

      const loss = withered.has(idx) ? lossCount++ : -1;
      const fillMat = loss >= 0 ? paper.clone() : paper;
      const lineMat = loss >= 0 ? ink.clone() : ink;
      const g = new three.Group();
      g.position.copy(P);
      const fill = new three.Mesh(fg, fillMat);
      const lines = new three.LineSegments(lgeo, lineMat);
      g.add(fill, lines);
      group.add(g);
      const leaf: Leaf = { group: g, fill, lines, segs: lineXY.length / 4, t, side, L, D, W, fillXY, lineXY, loss, curl: -1 };
      // withered leaves are a little curled even before they fall
      shapeLeaf(leaf, loss >= 0 ? 0.35 : 0);
      leaves.push(leaf);
      idx++;
    }
  }

  // places a leaf's vertices for a given curl: the edges roll up around the midrib and the tip droops
  function shapeLeaf(l: Leaf, curl: number) {
    if (Math.abs(curl - l.curl) < 1e-3) return;
    l.curl = curl;
    const hw = 0.2 * l.L + 1e-4;
    const out = new three.Vector3();
    const place = (x: number, y: number) => {
      const phi = (curl * y) / hw;
      const wy = Math.abs(curl) < 1e-3 ? y : (hw / curl) * Math.sin(phi);
      const ny = Math.abs(curl) < 1e-3 ? 0 : (hw / curl) * (1 - Math.cos(phi));
      out.copy(l.D).multiplyScalar(x).addScaledVector(l.W, wy)
        .addScaledVector(N0, -0.16 * x * x + 0.06 * l.side * y + ny - curl * 0.35 * x * x);
      return out;
    };
    const fp = l.fill.geometry.getAttribute("position") as T.BufferAttribute;
    for (let i = 0; i < fp.count; i++) { const v = place(l.fillXY[i * 2], l.fillXY[i * 2 + 1]); fp.setXYZ(i, v.x, v.y, v.z); }
    fp.needsUpdate = true;
    const lp = l.lines.geometry.getAttribute("position") as T.BufferAttribute;
    for (let i = 0; i < lp.count; i++) { const v = place(l.lineXY[i * 2], l.lineXY[i * 2 + 1]); lp.setXYZ(i, v.x, v.y, v.z); }
    lp.needsUpdate = true;
    l.fill.geometry.computeBoundingSphere();
    l.lines.geometry.computeBoundingSphere();
  }

  const lossLeaves = leaves.filter((l) => l.loss >= 0).sort((p, q) => p.loss - q.loss);
  const baseRot = group.rotation.clone();
  const paperC = new three.Color(C.fill), lossC = new three.Color(C.loss);
  const q = new three.Quaternion(), q2 = new three.Quaternion();

  /** Sets every leaf for this frame. Cheap enough to call on every animation frame. */
  function update(s: FrondState = {}) {
    const d = s.draw ?? 1, time = s.time ?? 0, px = s.pointer?.x ?? 0, py = s.pointer?.y ?? 0, stir = s.stir ?? 0;
    group.rotation.set(baseRot.x - py * 0.1, baseRot.y + px * 0.22, baseRot.z - px * 0.04);
    stalk.geometry.setDrawRange(0, Math.floor(clamp(d * 1.6) * RS) * 4);
    const pointerY = py * 3.2;
    for (const l of leaves) {
      const grow = ease((d * 1.6 - l.t) / 0.45);
      const visible = grow > 0.001;
      l.group.visible = visible;
      if (!visible) continue;
      l.lines.geometry.setDrawRange(0, Math.floor(clamp(((d * 1.6 - l.t) / 0.45) * 1.15) * l.segs) * 2);
      l.fill.visible = grow > 0.25;
      // unfurl: the leaf starts folded up against the stalk and swings out as the pen passes
      const near = Math.exp(-Math.pow((l.group.position.y - pointerY) / 1.1, 2));
      const breeze = 0.03 * Math.sin(time * 1.1 + l.t * 7 + l.side) + 0.09 * stir * near * Math.sin(time * 9 + l.t * 20);
      q.setFromAxisAngle(N0, l.side * (1 - grow) * 1.15 + breeze);
      q2.setFromAxisAngle(l.W, (1 - grow) * 0.9 + 0.5 * breeze);
      l.group.quaternion.copy(q).multiply(q2);
      l.group.scale.setScalar(0.3 + 0.7 * grow);
      if (l.loss < 0) continue;
      // the withered leaves flush vermillion one after another once the frond is drawn
      const flush = ease((d - 0.8 - 0.02 * l.loss) / 0.08);
      const fm = l.fill.material as T.MeshBasicMaterial, lm = l.lines.material as T.LineBasicMaterial;
      fm.color.copy(paperC).lerp(lossC, flush);
      const f = clamp(s.fall?.[l.loss] ?? 0);
      shapeLeaf(l, 0.35 + 2.6 * ease(f / 0.45));
      if (f > 0) {
        // after a sale: the leaf curls, lets go, and drifts down out of the plate
        const drop = clamp((f - 0.25) / 0.75);
        l.group.position.x += 1.1 * drop + 0.25 * Math.sin(drop * 7);
        l.group.position.y -= 7.5 * drop * drop;
        l.group.position.z += 0.8 * drop;
        q.setFromAxisAngle(l.D, drop * 3.2);
        l.group.quaternion.multiply(q);
        q.setFromAxisAngle(N0, drop * 1.6 * l.side);
        l.group.quaternion.premultiply(q);
        const fade = 1 - clamp((drop - 0.6) / 0.4);
        fm.transparent = lm.transparent = fade < 1;
        fm.opacity = lm.opacity = fade;
        l.group.visible = fade > 0.01;
      }
    }
  }

  // resets a fallen leaf's position (positions are moved in update while falling)
  const homes = leaves.map((l) => l.group.position.clone());
  const baseUpdate = update;
  function frame(s: FrondState = {}) {
    leaves.forEach((l, i) => l.group.position.copy(homes[i]));
    baseUpdate(s);
  }

  /** world-space middle of withered leaf i, for pinning a label to it */
  function lossAnchor(i: number, target = new three.Vector3()) {
    const l = lossLeaves[i];
    group.updateMatrixWorld(true);
    return target.copy(l.D).multiplyScalar(l.L * 0.55).applyQuaternion(l.group.quaternion)
      .multiplyScalar(l.group.scale.x).add(l.group.position).applyMatrix4(group.matrixWorld);
  }

  anchors.base = rachis.getPointAt(0);
  anchors.tip = rachis.getPointAt(1);
  frame({ draw: 1 });
  lossLeaves.forEach((_, i) => (anchors["loss" + i] = lossAnchor(i)));
  const camera = new three.PerspectiveCamera(24, 1, 0.1, 60);

  function dispose() {
    scene.traverse((obj) => {
      const m = obj as T.Mesh;
      if (m.geometry) m.geometry.dispose();
      const mat = m.material as T.Material | T.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
      else mat?.dispose();
    });
  }

  return { scene, camera, group, anchors, update: frame, lossAnchor, lossCount: lossLeaves.length, dispose };
}
