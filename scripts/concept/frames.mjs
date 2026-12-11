// usage: node frames.mjs <scene.mjs> <states.json> <out.rgba> <w> <h>
import * as THREE from 'three';
import createGL from 'gl';
import fs from 'fs';
import { PNG } from 'pngjs';
const [,, mod, statesPath, out, W, H] = process.argv;
const w = +W, h = +H;
const { make } = await import(mod);
const states = JSON.parse(fs.readFileSync(statesPath, 'utf8'));
const gl = createGL(w, h, { preserveDrawingBuffer: true, antialias: true });
const canvas = { width: w, height: h, style: {}, addEventListener(){}, removeEventListener(){}, getContext: () => gl };
const renderer = new THREE.WebGLRenderer({ canvas, context: gl, antialias: true });
renderer.setSize(w, h, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
const s = make(THREE);
s.camera.aspect = w / h; s.camera.updateProjectionMatrix();
fs.mkdirSync(out, { recursive: true });
let n = 0;
const px = new Uint8Array(w * h * 4), flip = new Uint8Array(w * h * 4);
const anchors = [];
for (const st of states) {
  s.camera.position.set(st.cam[0], st.cam[1], st.cam[2]);
  s.camera.lookAt(st.look[0], st.look[1], st.look[2]);
  s.update(st);
  renderer.render(s.scene, s.camera);
  gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
  for (let y = 0; y < h; y++) flip.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
  const png = new PNG({ width: w, height: h }); png.data = Buffer.from(flip); fs.writeFileSync(`${out}/r${String(n++).padStart(4, '0')}.png`, PNG.sync.write(png, { deflateLevel: 1 }));
  const a = [];
  for (let i = 0; i < s.lossCount; i++) { const p = s.lossAnchor(i).project(s.camera); a.push([(p.x + 1) / 2 * w, (1 - p.y) / 2 * h]); }
  anchors.push(a);
}
fs.writeFileSync(`${out}/anchors.json`, JSON.stringify(anchors));
console.log('frames', states.length);
