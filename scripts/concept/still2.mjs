// usage: node still2.mjs <scene.mjs> <out.png> <w> <h> [variant]
// scene module: export function create(THREE, {w,h,variant}) -> {scene, camera, anchors?: {name: Vector3}}
import * as THREE from 'three';
import createGL from 'gl';
import { PNG } from 'pngjs';
import fs from 'fs';
const [,, mod, out, W, H, variant] = process.argv;
const w = +W, h = +H;
const { create } = await import(mod);
const gl = createGL(w, h, { preserveDrawingBuffer: true, antialias: true });
const canvas = { width: w, height: h, style: {}, addEventListener(){}, removeEventListener(){}, getContext: () => gl };
const renderer = new THREE.WebGLRenderer({ canvas, context: gl, antialias: true });
renderer.setSize(w, h, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
const s = create(THREE, { w, h, variant: variant || 'landing' });
s.camera.aspect = w / h; s.camera.updateProjectionMatrix();
renderer.render(s.scene, s.camera);
const px = new Uint8Array(w * h * 4);
gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
const png = new PNG({ width: w, height: h });
for (let y = 0; y < h; y++) for (let x = 0; x < w * 4; x++) png.data[y * w * 4 + x] = px[(h - 1 - y) * w * 4 + x];
fs.writeFileSync(out, PNG.sync.write(png));
const anchors = {};
for (const [k, v] of Object.entries(s.anchors || {})) { const p = v.clone().project(s.camera); anchors[k] = [ (p.x + 1) / 2 * w, (1 - p.y) / 2 * h ]; }
fs.writeFileSync(out.replace(/\.png$/, '.json'), JSON.stringify(anchors));
console.log('wrote', out, Object.keys(anchors).length, 'anchors');
