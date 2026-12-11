// Concept B: farmland from above in early winter. Parcels are a jittered
// Voronoi patchwork read from a small data texture, so the app knows where
// every field is and can pin a token to it. Losing bags are the fields
// marked for clearing, in vermillion.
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

export const FARM_COLORS = { haze: "#d9ddd6", ink: "#111311", loss: "#ff4a1c" };

const GRID = 32, BLOCK = 15;

// Gently bends the field grid so it reads as land, not graph paper. Mirrored in JS for pinning.
const WARP_GLSL = `vec2 warp(vec2 p) {
  float a = 0.21;
  p = mat2(cos(a), -sin(a), sin(a), cos(a)) * p;
  return p + vec2(3.0 * sin(p.y * 0.043 + 1.0), 2.4 * sin(p.x * 0.051 + 2.0));
}`;
function warp(x: number, z: number) {
  const a = 0.21;
  // GLSL mat2(c, -s, s, c) * p is column-major: (c*x + s*y, -s*x + c*y)
  const px = Math.cos(a) * x + Math.sin(a) * z, pz = -Math.sin(a) * x + Math.cos(a) * z;
  return [px + 3 * Math.sin(pz * 0.043 + 1), pz + 2.4 * Math.sin(px * 0.051 + 2)];
}

const vert = /* glsl */ `
uniform float uTime;
varying vec2 vP;
varying vec3 vN;
varying float vFog;
varying float vH;
float height(vec2 p) {
  return 1.6 * sin(p.x * 0.041 + 0.8) * cos(p.y * 0.034 - 0.4)
       + 0.7 * sin(p.x * 0.093 + p.y * 0.071)
       + 0.25 * sin(p.x * 0.21 - p.y * 0.17);
}
void main() {
  vec2 p = position.xz;
  float h = height(p);
  float e = 0.6;
  vec3 n = normalize(vec3(height(p - vec2(e, 0.0)) - height(p + vec2(e, 0.0)), 2.0 * e,
                          height(p - vec2(0.0, e)) - height(p + vec2(0.0, e))));
  vP = p; vN = n; vH = h;
  vec4 mv = modelViewMatrix * vec4(p.x, h, p.y, 1.0);
  vFog = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const frag = /* glsl */ `
uniform sampler2D uParcels;
uniform vec3 uHaze;
uniform vec3 uCrops[6];
uniform vec3 uHedge;
uniform vec3 uWater;
uniform float uFogNear;
uniform float uFogFar;
varying vec2 vP;
varying vec3 vN;
varying float vFog;
varying float vH;
const float GRID = ${GRID.toFixed(1)};
const float B = ${BLOCK.toFixed(1)};
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
${WARP_GLSL}
void main() {
  vec2 q = warp(vP);
  float row = floor(q.y / B);
  q.x += mod(row, 2.0) * B * 0.5;
  vec2 cell = floor(q / B);
  vec2 uv = fract(q / B);
  vec4 d = texture2D(uParcels, (cell + GRID * 0.5 + 0.5) / GRID);
  float n = 1.0 + floor(d.r * 3.99);            // 1 to 4 strips
  float axis = step(0.5, d.g);                  // strips run along x or y
  float t = mix(uv.x, uv.y, axis);
  // uneven strip widths
  float tw = t + 0.12 * sin(t * 6.283 * n + d.b * 6.0) / n;
  float strip = floor(clamp(tw, 0.0, 0.999) * n);
  float fs = fract(clamp(tw, 0.0, 0.999) * n);
  float edge = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y)) * B;
  // lines between strips of one block are thinner than the hedges around it, measured in pixels
  float sline = n > 1.0 ? min(fs, 1.0 - fs) / max(fwidth(tw * n), 1e-4) : 1e3;
  float marked = floor(d.a * 255.0 + 0.5);
  float h = hash(cell * 1.7 + strip * 13.1);
  float kind = floor(h * 5.0);
  if (abs(marked - strip) < 0.5) kind = 5.0;
  vec3 col = uCrops[0];
  for (int k = 1; k < 6; k++) if (abs(kind - float(k)) < 0.5) col = uCrops[k];
  col *= 0.9 + 0.18 * hash(cell + strip * 3.3);
  // crop rows, along the strip
  vec2 dir = axis > 0.5 ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  float rows = sin(dot(q, dir) * (kind == 2.0 ? 9.0 : 6.5));
  float rd = kind == 2.0 ? 0.07 : (kind == 5.0 ? 0.035 : 0.025);
  col *= 1.0 + rd * rows;
  col *= 0.95 + 0.1 * noise(vP * 0.25);
  // hedgerows: thin dark lines
  col = mix(col, uHedge, 1.0 - smoothstep(0.12, 0.3, edge));
  col = mix(col, uHedge, (1.0 - smoothstep(0.6, 1.4, sline)) * 0.85);
  // contour lines, the way a survey map draws relief
  float ch = vH * 1.6;
  float cl = abs(fract(ch) - 0.5) / fwidth(ch);
  col = mix(col, uHedge, (1.0 - smoothstep(0.0, 1.0, cl)) * 0.22);
  // a river with a ragged bank of trees
  float rx = vP.y - (14.0 * sin(vP.x * 0.031 + 1.3) - 18.0 + 5.0 * sin(vP.x * 0.09));
  float rw = 0.45 + 0.3 * sin(vP.x * 0.07) + 0.15 * sin(vP.x * 0.23);
  float rv = abs(rx);
  col = mix(col, uHedge, 1.0 - smoothstep(rw + 0.25, rw + 0.4, rv));
  col = mix(col, uWater, 1.0 - smoothstep(rw, rw + 0.12, rv));
  vec3 L = normalize(vec3(-0.7, 0.55, -0.35));
  col *= 0.7 + 0.45 * max(dot(vN, L), 0.0);
  float f = smoothstep(uFogNear, uFogFar, vFog);
  gl_FragColor = vec4(mix(col, uHaze, f), 1.0);
  #include <colorspace_fragment>
}`;

export type FarmOptions = { segments?: number; losing?: [number, number][] };

export function createFarmland(three: Three, o: FarmOptions = {}) {
  const r = rng(11);
  const data = new Uint8Array(GRID * GRID * 4);
  for (let i = 0; i < GRID * GRID; i++) {
    data[i * 4] = Math.floor(r() * 255);
    data[i * 4 + 1] = Math.floor(r() * 255);
    data[i * 4 + 2] = Math.floor(r() * 255);
    data[i * 4 + 3] = 255; // no strip marked
  }
  const idx = (cx: number, cz: number) => (cz + GRID / 2) * GRID + (cx + GRID / 2);
  // blocks (in warped field space) holding a losing bag, and which strip
  const losing = o.losing ?? [[-1, 0], [1, -2], [2, 0], [0, -4], [3, -3]];
  const anchors: Record<string, T.Vector3> = {};
  const height = (x: number, z: number) =>
    1.6 * Math.sin(x * 0.041 + 0.8) * Math.cos(z * 0.034 - 0.4) + 0.7 * Math.sin(x * 0.093 + z * 0.071) + 0.25 * Math.sin(x * 0.21 - z * 0.17);
  const marks: Record<string, [number, number]> = {};
  losing.forEach(([cx, cz], n) => {
    const i = idx(cx, cz);
    const strips = 1 + Math.floor((data[i * 4] / 255) * 3.99);
    data[i * 4 + 3] = 0;
    marks["loss" + n] = [cx, cz];
    void strips;
  });
  // find a world point inside each marked strip by sampling: cheap and exact enough for a pin
  const fieldAt = (x: number, z: number) => {
    const w = warp(x, z);
    let qx = w[0];
    const qz = w[1];
    const row = Math.floor(qz / BLOCK);
    qx += (((row % 2) + 2) % 2) * BLOCK * 0.5;
    const cx = Math.floor(qx / BLOCK), cz = Math.floor(qz / BLOCK);
    const ux = qx / BLOCK - cx, uz = qz / BLOCK - cz;
    const i = idx(cx, cz);
    const n = 1 + Math.floor((data[i * 4] / 255) * 3.99);
    const axis = data[i * 4 + 1] / 255 >= 0.5 ? 1 : 0;
    const t = axis ? uz : ux;
    const tw = Math.min(Math.max(t + (0.12 * Math.sin(t * 6.283 * n + (data[i * 4 + 2] / 255) * 6)) / n, 0), 0.999);
    return { cx, cz, strip: Math.floor(tw * n), inner: Math.min(ux, 1 - ux, uz, 1 - uz) };
  };
  const sums: Record<string, [number, number, number]> = {};
  for (let x = -110; x <= 110; x += 0.75) for (let z = -110; z <= 110; z += 0.75) {
    const f = fieldAt(x, z);
    if (f.strip !== 0 || f.inner < 0.08) continue;
    for (const [k, [cx, cz]] of Object.entries(marks)) {
      if (f.cx === cx && f.cz === cz) { const a = (sums[k] ??= [0, 0, 0]); a[0] += x; a[1] += z; a[2]++; }
    }
  }
  for (const [k, [sx, sz, c]] of Object.entries(sums)) {
    const x = sx / c, z = sz / c;
    anchors[k] = new three.Vector3(x, height(x, z), z);
  }
  const tex = new three.DataTexture(data, GRID, GRID, three.RGBAFormat);
  tex.magFilter = three.NearestFilter; tex.minFilter = three.NearestFilter; tex.generateMipmaps = false;
  tex.needsUpdate = true;

  const scene = new three.Scene();
  scene.background = new three.Color(FARM_COLORS.haze);
  const c = (h: string) => new three.Color(h);
  const uniforms = {
    uTime: { value: 0 },
    uParcels: { value: tex },
    uHaze: { value: c(FARM_COLORS.haze) },
    uCrops: { value: [c("#a48d5c"), c("#66773f"), c("#544436"), c("#7b8655"), c("#a6ab9c"), c(FARM_COLORS.loss)] },
    uHedge: { value: c("#283022") },
    uWater: { value: c("#46585b") },
    uFogNear: { value: 150 },
    uFogFar: { value: 340 },
  };
  const seg = o.segments ?? 360;
  const geo = new three.PlaneGeometry(260, 260, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const mat = new three.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms, extensions: { derivatives: true } as never });
  scene.add(new three.Mesh(geo, mat));
  const camera = new three.PerspectiveCamera(32, 1, 1, 600);
  return { scene, camera, uniforms, anchors, dispose: () => { geo.dispose(); mat.dispose(); tex.dispose(); } };
}
