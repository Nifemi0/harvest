// The Harvest field: a low, late-December wheat field drawn with instanced blades.
// Written against the three.js namespace passed in, so the same code renders in the browser
// and in the offline still renderer.
import type * as THREE_NS from "three";

type Three = typeof THREE_NS;

export interface FieldPalette {
  sky: string; // flat sky and fog colour
  soil: string;
  stalkBase: string;
  stalkTip: string;
  stalkTipAlt: string;
  grassBase: string;
  grassTip: string;
  sun: string;
}

export const PALETTES: Record<"dusk" | "ember", FieldPalette> = {
  // deep green-black evening, ripe gold field, pale sun disc
  dusk: {
    sky: "#17201a",
    soil: "#0d120e",
    stalkBase: "#2a2b17",
    stalkTip: "#e2b04a",
    stalkTipAlt: "#c98f2e",
    grassBase: "#0b100c",
    grassTip: "#24331c",
    sun: "#f1dfb0",
  },
  // flat ember sky, near-black field in silhouette
  ember: {
    sky: "#d4501f",
    soil: "#120d0a",
    stalkBase: "#0b0806",
    stalkTip: "#5a2a12",
    stalkTipAlt: "#3b1d0e",
    grassBase: "#080605",
    grassTip: "#140d08",
    sun: "#f6e3c4",
  },
};

export interface FieldOptions {
  stalks: number; // wheat stalks
  grass: number; // short grass under them
  near: number; // tall stalks in the foreground
  palette: FieldPalette;
  width: number;
  depth: number;
}

const vertex = /* glsl */ `
  attribute vec3 aOffset;
  attribute float aAngle;
  attribute float aHeight;
  attribute float aTone;
  attribute float aPhase;
  attribute float aWidth;
  uniform float uTime;
  uniform float uWind;
  uniform vec2 uPointer; // world xz the pointer is over
  uniform float uPointerStrength;
  varying float vH;
  varying float vTone;
  varying float vFog;
  varying float vSide;

  void main() {
    vec3 p = position;
    float h = uv.y; // 0 at the root, 1 at the tip
    p.y *= aHeight;
    p.x *= aWidth;

    // face each blade its own way
    float c = cos(aAngle), s = sin(aAngle);
    p.xz = vec2(c * p.x - s * p.z, s * p.x + c * p.z);

    vec3 world = p + aOffset;

    // wind: a slow gust front rolling across the field, plus a quick flutter
    float gust = sin(aOffset.x * 0.11 + aOffset.z * 0.07 - uTime * 0.9) * 0.5 + 0.5;
    float flutter = sin(uTime * 2.3 + aPhase * 6.2831) * 0.18;
    float bend = (gust * 0.9 + flutter) * uWind;

    // the pointer pushes blades away from it
    vec2 away = aOffset.xz - uPointer;
    float d = length(away);
    float push = uPointerStrength * smoothstep(3.0, 0.0, d);
    vec2 dir = normalize(vec2(1.0, -0.35)) * bend + (d > 0.001 ? away / d : vec2(0.0)) * push;

    float k = h * h; // stiff at the root, loose at the tip
    world.xz += dir * k * aHeight * 0.32;
    world.y -= length(dir) * k * aHeight * 0.1;

    vec4 mv = modelViewMatrix * vec4(world, 1.0);
    gl_Position = projectionMatrix * mv;
    vH = h;
    vTone = aTone;
    vSide = uv.x;
    vFog = smoothstep(14.0, 62.0, -mv.z);
  }
`;

const fragment = /* glsl */ `
  uniform vec3 uBase;
  uniform vec3 uTip;
  uniform vec3 uTipAlt;
  uniform vec3 uSky;
  varying float vH;
  varying float vTone;
  varying float vFog;
  varying float vSide;

  void main() {
    vec3 tip = mix(uTip, uTipAlt, vTone);
    // darker toward the root: the field shades itself
    vec3 col = mix(uBase, tip, smoothstep(0.05, 0.85, vH));
    // a crisp lit edge on one side of each blade
    col *= mix(0.78, 1.08, step(0.5, vSide));
    col = mix(col, uSky, vFog);
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

/** Blade profile: thin stalk that swells into an ear near the top (wheat), or a plain taper (grass). */
function bladeGeometry(three: Three, kind: "wheat" | "grass") {
  const segs = kind === "wheat" ? 36 : 4;
  const widthAt = (t: number) => {
    if (kind === "grass") return 0.05 * (1 - t);
    if (t < 0.7) return 0.006; // stalk
    if (t > 0.94) return 0.0025; // awns at the very top
    const e = (t - 0.7) / 0.24; // ear: swell then close
    // spikelets: a stepped edge along the ear
    const step = 0.62 + 0.38 * Math.abs(Math.sin(e * Math.PI * 7));
    return 0.006 + Math.pow(Math.sin(e * Math.PI), 0.6) * 0.026 * step;
  };
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const w = widthAt(t);
    pos.push(-w, t, 0, w, t, 0);
    uv.push(0, t, 1, t);
    if (i < segs) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const g = new three.InstancedBufferGeometry();
  g.setIndex(idx);
  g.setAttribute("position", new three.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new three.Float32BufferAttribute(uv, 2));
  return g;
}

// deterministic, so the field looks the same on every load and in every still
function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Band {
  zNear: number; // closest row, in world z
  depth: number;
  width: number;
  hMin: number;
  hMax: number;
  wMin: number;
  wMax: number;
  clearX?: number; // keep the middle of the frame open
}

function scatter(three: Three, g: THREE_NS.InstancedBufferGeometry, n: number, b: Band, seed: number) {
  const r = rng(seed);
  const wid = new Float32Array(n);
  const off = new Float32Array(n * 3);
  const ang = new Float32Array(n);
  const hgt = new Float32Array(n);
  const tone = new Float32Array(n);
  const ph = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    // denser near the camera: sample depth with a bias toward the front
    const z = b.zNear - Math.pow(r(), 1.3) * b.depth;
    const spread = b.width * (0.35 + 0.65 * ((b.zNear - z) / b.depth));
    let x = (r() - 0.5) * spread;
    if (b.clearX && Math.abs(x) < b.clearX) x = Math.sign(x || 1) * (b.clearX + Math.abs(x));
    off[i * 3] = x;
    off[i * 3 + 1] = 0;
    off[i * 3 + 2] = z;
    ang[i] = r() * Math.PI;
    hgt[i] = b.hMin + r() * (b.hMax - b.hMin);
    wid[i] = b.wMin + r() * (b.wMax - b.wMin);
    tone[i] = r();
    ph[i] = r();
  }
  g.setAttribute("aOffset", new three.InstancedBufferAttribute(off, 3));
  g.setAttribute("aAngle", new three.InstancedBufferAttribute(ang, 1));
  g.setAttribute("aHeight", new three.InstancedBufferAttribute(hgt, 1));
  g.setAttribute("aTone", new three.InstancedBufferAttribute(tone, 1));
  g.setAttribute("aPhase", new three.InstancedBufferAttribute(ph, 1));
  g.setAttribute("aWidth", new three.InstancedBufferAttribute(wid, 1));
  g.instanceCount = n;
}

export function createField(three: Three, o: FieldOptions) {
  const scene = new three.Scene();
  const sky = new three.Color(o.palette.sky);
  scene.background = sky;

  const shared = {
    uTime: { value: 0 },
    uWind: { value: 1 },
    uPointer: { value: new three.Vector2(0, 100) },
    uPointerStrength: { value: 0 },
    uSky: { value: sky },
  };
  const material = (base: string, tip: string, tipAlt: string) =>
    new three.ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fragment,
      side: three.DoubleSide,
      uniforms: {
        ...shared,
        uBase: { value: new three.Color(base) },
        uTip: { value: new three.Color(tip) },
        uTipAlt: { value: new three.Color(tipAlt) },
      },
    });

  // ground
  const ground = new three.Mesh(
    new three.PlaneGeometry(400, 400),
    new three.MeshBasicMaterial({ color: new three.Color(o.palette.soil), fog: true }),
  );
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);
  scene.fog = new three.Fog(sky, 14, 62);

  // a hard-edged low sun, no halo
  const sun = new three.Mesh(new three.CircleGeometry(4.2, 64), new three.MeshBasicMaterial({ color: new three.Color(o.palette.sun), fog: false }));
  sun.position.set(-9, 4.6, -90);
  scene.add(sun);

  const grassGeo = bladeGeometry(three, "grass");
  scatter(three, grassGeo, o.grass, { zNear: 3, depth: o.depth, width: o.width, hMin: 0.25, hMax: 0.55, wMin: 0.8, wMax: 1.2 }, 7);
  const grass = new three.Mesh(grassGeo, material(o.palette.grassBase, o.palette.grassTip, o.palette.grassTip));
  grass.frustumCulled = false;
  scene.add(grass);

  const wheatGeo = bladeGeometry(three, "wheat");
  scatter(three, wheatGeo, o.stalks, { zNear: 3, depth: o.depth, width: o.width, hMin: 0.95, hMax: 1.45, wMin: 0.8, wMax: 1.2 }, 42);
  const wheatMat = material(o.palette.stalkBase, o.palette.stalkTip, o.palette.stalkTipAlt);
  const wheat = new three.Mesh(wheatGeo, wheatMat);
  wheat.frustumCulled = false;
  scene.add(wheat);

  // a few tall stalks right in front of the camera, so the ears read at full size
  const nearGeo = bladeGeometry(three, "wheat");
  scatter(three, nearGeo, o.near, { zNear: 5.2, depth: 2.2, width: 4.6, hMin: 1.15, hMax: 1.5, wMin: 1.0, wMax: 1.3, clearX: 1.1 }, 99);
  const near = new three.Mesh(nearGeo, wheatMat);
  near.frustumCulled = false;
  scene.add(near);

  const camera = new three.PerspectiveCamera(38, 16 / 9, 0.05, 200);
  camera.position.set(0, 1.35, 7);
  camera.lookAt(0, 1.6, -20);

  return {
    scene,
    camera,
    uniforms: shared,
    dispose() {
      grassGeo.dispose();
      wheatGeo.dispose();
      nearGeo.dispose();
      [grass, wheat, ground, sun].forEach((m) => (m.material as THREE_NS.Material).dispose());
    },
  };
}
