// usage: node fallback.mjs <bundled fallback module> <outdir> <height>
import * as THREE from 'three';
import createGL from 'gl';
import { PNG } from 'pngjs';
import fs from 'fs';
const [,, mod, out, Hs] = process.argv;
const H = +Hs;
const { render } = await import(mod);
const gl = createGL(4000, H, { preserveDrawingBuffer: true, antialias: true });
const canvas = { width: 4000, height: H, style: {}, addEventListener(){}, removeEventListener(){}, getContext: () => gl };
const renderer = new THREE.WebGLRenderer({ canvas, context: gl, antialias: true });
renderer.outputColorSpace = THREE.SRGBColorSpace;
fs.mkdirSync(out, { recursive: true });
const meta = {};
for (let n = 0; n <= 6; n++) {
  const { W, px, anchors } = render(THREE, renderer, gl, H, n);
  const png = new PNG({ width: W, height: H });
  for (let y = 0; y < H; y++) png.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
  fs.writeFileSync(`${out}/fern-${n}.png`, PNG.sync.write(png));
  meta[n] = { w: W, h: H, anchors };
}
fs.writeFileSync(`${out}/fern.json`, JSON.stringify(meta));
console.log(JSON.stringify(meta).slice(0, 300));
