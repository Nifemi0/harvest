// Concept A: a dandelion clock drawn in hairlines. Five seeds have let go and
// drift up and away; on the results screen those five are the losing bags.
// Takes the THREE namespace so the same code runs in the app and in the still renderer.
import type * as T from "three";

type Three = typeof T;

function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const SEED_COLORS = { bg: "#0b0b0a", line: "#ecebe6", loss: "#ff4a1c", stem: "#3b4234", achene: "#8d8576" };

export type SeedOptions = { seeds?: number; filaments?: number; spread?: number; fogNear?: number; fogFar?: number };

/** Builds one seed (achene, beak, pappus) in local space, beak along +Y, base at origin. */
function seedLines(three: Three, r: () => number, filaments: number, beak: number, pos: number[]) {
  const top = beak;
  pos.push(0, 0.06, 0, 0, top, 0);
  const pap = 0.42 + r() * 0.06;
  for (let i = 0; i < filaments; i++) {
    const a = (i / filaments) * Math.PI * 2 + r() * 0.2;
    const tilt = (64 + r() * 18) * (Math.PI / 180);
    let px = 0, py = top, pz = 0;
    const segs = 3;
    for (let s = 1; s <= segs; s++) {
      const f = s / segs;
      const t2 = tilt - f * 0.32; // curls up at the ends like an umbrella
      const len = pap * f;
      const nx = Math.cos(a) * Math.sin(t2) * len;
      const ny = top + Math.cos(t2) * len + f * f * 0.05;
      const nz = Math.sin(a) * Math.sin(t2) * len;
      pos.push(px, py, pz, nx, ny, nz);
      px = nx; py = ny; pz = nz;
    }
  }
  void three;
}

export function createSeedhead(three: Three, o: SeedOptions = {}) {
  const r = rng(7);
  const N = o.seeds ?? 340, F = o.filaments ?? 28;
  const spread = o.spread ?? 1;
  const scene = new three.Scene();
  scene.background = new three.Color(SEED_COLORS.bg);
  scene.fog = new three.Fog(SEED_COLORS.bg, o.fogNear ?? 9, o.fogFar ?? 12.6);

  const head = new three.Group();
  scene.add(head);
  const R0 = 0.17, BEAK = 0.86;
  const drift = new three.Vector3(0.62, 1, 0.12).normalize();
  const still: number[] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  const up = new three.Vector3(0, 1, 0);
  const q = new three.Quaternion();
  const m = new three.Matrix4();
  const v = new three.Vector3();
  const local: number[] = [];
  let gone = 0;
  for (let i = 0; i < N; i++) {
    const y = 1 - (i / (N - 1)) * 2;
    if (y < -0.72) continue; // where the stem meets the head
    const rad = Math.sqrt(1 - y * y);
    const th = golden * i;
    const d = new three.Vector3(Math.cos(th) * rad, y, Math.sin(th) * rad);
    if (d.angleTo(drift) < 0.42) { gone++; continue; } // the gap the drifting seeds left
    local.length = 0;
    seedLines(three, r, F, BEAK * (0.94 + r() * 0.1), local);
    q.setFromUnitVectors(up, d);
    m.compose(d.clone().multiplyScalar(R0), q, new three.Vector3(1, 1, 1));
    for (let k = 0; k < local.length; k += 3) {
      v.set(local[k], local[k + 1], local[k + 2]).applyMatrix4(m);
      still.push(v.x, v.y, v.z);
    }
  }
  const g = new three.BufferGeometry();
  g.setAttribute("position", new three.Float32BufferAttribute(still, 3));
  head.add(new three.LineSegments(g, new three.LineBasicMaterial({ color: SEED_COLORS.line, transparent: true, opacity: 0.62, fog: true })));

  // receptacle and stem
  const light = new three.DirectionalLight(0xffffff, 2.2);
  light.position.set(-3, 4, 5);
  scene.add(light, new three.AmbientLight(0xffffff, 0.35));
  const rec = new three.Mesh(new three.SphereGeometry(R0 * 0.96, 32, 24), new three.MeshLambertMaterial({ color: SEED_COLORS.stem }));
  head.add(rec);
  const stemCurve = new three.CatmullRomCurve3([
    new three.Vector3(0, -R0 * 0.8, 0), new three.Vector3(-0.08, -1.6, 0.05),
    new three.Vector3(-0.34, -3.4, 0.1), new three.Vector3(-0.8, -6, 0.1),
  ]);
  head.add(new three.Mesh(new three.TubeGeometry(stemCurve, 64, 0.034, 10), new three.MeshLambertMaterial({ color: SEED_COLORS.stem })));

  // five seeds on their way out: the losing bags
  const anchors: Record<string, T.Vector3> = {};
  const side = new three.Vector3().crossVectors(drift, new three.Vector3(0, 0, 1)).normalize();
  const lift = new three.Vector3().crossVectors(side, drift).normalize();
  const places = [
    [2.05, 0.25, 0.3], [2.55, -1.05, -0.2], [3.3, 0.75, 0.1], [3.85, -0.55, -0.4], [4.75, 0.35, 0.2],
  ];
  places.forEach(([along, s1, s2], i) => {
    const seed: number[] = [];
    seedLines(three, r, F, BEAK, seed);
    const sg = new three.BufferGeometry();
    sg.setAttribute("position", new three.Float32BufferAttribute(seed, 3));
    const grp = new three.Group();
    grp.add(new three.LineSegments(sg, new three.LineBasicMaterial({ color: SEED_COLORS.loss, transparent: true, opacity: 0.9, fog: true })));
    const ach = new three.Mesh(new three.CylinderGeometry(0.008, 0.016, 0.13, 6), new three.MeshBasicMaterial({ color: SEED_COLORS.loss }));
    ach.position.y = 0.06; grp.add(ach);
    const dir = drift.clone().multiplyScalar(along * spread)
      .addScaledVector(side, s1 * spread).addScaledVector(lift, s2 * spread);
    grp.position.copy(dir);
    grp.quaternion.setFromUnitVectors(up, drift.clone().add(new three.Vector3((r() - 0.5) * 1.6, r() * 0.5, (r() - 0.5) * 1.2)).normalize());
    head.add(grp);
    anchors["loss" + i] = dir.clone();
  });
  anchors.head = new three.Vector3(0, 0, 0);

  const camera = new three.PerspectiveCamera(30, 1, 0.1, 40);
  return { scene, camera, head, anchors, gone, dispose: () => scene.traverse((x) => { const mm = x as T.Mesh; mm.geometry?.dispose?.(); }) };
}
