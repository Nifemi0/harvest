"use client";

// The three.js frond, sized to its box. It loads three after first paint, so the page shows
// its type straight away and the fern draws itself in once the code arrives.
import { useEffect, useRef } from "react";
import type { createFrond as CreateFrond } from "@/scene/frond";

export type StagePoint = { x: number; y: number } | null;

export type StageLayout = {
  /** where the middle of the frond sits across the box, 0..1 */
  center: number;
  /** how much of the box's width the frond may take, 0..1 */
  width: number;
};

type Props = {
  /** how many leaves are withered (losing bags pinned to the fern) */
  withered: number;
  /** loss indices that were sold and should curl and fall */
  fallen: number[];
  /** loss index the reader is pointing at, so that leaf stirs */
  focus: number | null;
  layout: StageLayout;
  /** skip the pen drawing the fern, for a rebuild after a refresh */
  skipIntro?: boolean;
  /** called every frame with each withered leaf's position in the box, in pixels */
  onFrame?: (points: StagePoint[], size: { w: number; h: number }) => void;
  className?: string;
};

// leaves that read well as withered, best spread first (indices run base to tip, alternating sides)
const WITHERED_ORDER = [27, 14, 21, 9, 2, 33, 17, 5];
export const MAX_WITHERED = 6;

export function witheredLeaves(n: number) {
  return WITHERED_ORDER.slice(0, Math.max(0, Math.min(n, MAX_WITHERED))).sort((a, b) => a - b);
}

const INTRO_SECONDS = 3.1;
const FALL_SECONDS = 2.3;

export function FernStage({ withered, fallen, focus, layout, skipIntro, onFrame, className }: Props) {
  const box = useRef<HTMLDivElement>(null);
  // the render loop reads the latest props through this ref, so prop changes don't restart it
  const live = useRef({ fallen, focus, layout, onFrame });
  useEffect(() => {
    live.current = { fallen, focus, layout, onFrame };
  });

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let stop = false;
    let cleanup = () => {};
    (async () => {
      const [three, { createFrond }] = await Promise.all([import("three"), import("@/scene/frond")]);
      if (stop) return;
      cleanup = run(three, createFrond, el, withered, !!skipIntro, live);
    })();
    return () => {
      stop = true;
      cleanup();
    };
    // a new withered count rebuilds the frond; everything else flows through `live`
  }, [withered, skipIntro]);

  return <div ref={box} className={className} aria-hidden="true" />;
}

function run(
  three: typeof import("three"),
  createFrond: typeof CreateFrond,
  el: HTMLDivElement,
  withered: number,
  skipIntro: boolean,
  live: React.RefObject<{ fallen: number[]; focus: number | null; layout: StageLayout; onFrame?: Props["onFrame"] }>,
) {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const renderer = new three.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.outputColorSpace = three.SRGBColorSpace;
  const canvas = renderer.domElement;
  canvas.style.display = "block";
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  el.appendChild(canvas);

  const frond = createFrond(three, { withered: witheredLeaves(withered) });
  const cam = frond.camera;
  // the frond's own extent, measured once fully drawn, for fitting it to the box
  frond.update({ draw: 1 });
  const bounds = new three.Box3().setFromObject(frond.group);
  const mid = bounds.getCenter(new three.Vector3());
  const ext = bounds.getSize(new three.Vector3());

  let w = 1, h = 1;
  const resize = () => {
    w = Math.max(1, el.clientWidth);
    h = Math.max(1, el.clientHeight);
    renderer.setSize(w, h, false);
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
  };
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(el);

  // pointer, eased; stir rises when the pointer moves and settles on its own
  const pointer = { x: 0, y: 0, tx: 0, ty: 0, stir: 0 };
  const onMove = (e: PointerEvent) => {
    const nx = (e.clientX / window.innerWidth) * 2 - 1, ny = -((e.clientY / window.innerHeight) * 2 - 1);
    pointer.stir = Math.min(1, pointer.stir + Math.hypot(nx - pointer.tx, ny - pointer.ty) * 2.5);
    pointer.tx = nx;
    pointer.ty = ny;
  };
  window.addEventListener("pointermove", onMove, { passive: true });

  let visible = true;
  const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
  io.observe(el);

  const fallStart = new Map<number, number>();
  const t0 = performance.now();
  const fall = new Array(frond.lossCount).fill(0);
  let center = live.current.layout.center;
  let raf = 0;
  const v = new three.Vector3();
  const points: StagePoint[] = new Array(frond.lossCount).fill(null);

  const tick = (now: number) => {
    raf = requestAnimationFrame(tick);
    if (!visible || document.hidden) return;
    const t = (now - t0) / 1000;
    const { fallen, focus, layout, onFrame } = live.current;
    const u = skipIntro || reduce ? 1 : Math.min(1, Math.max(0, (t - 0.15) / INTRO_SECONDS));
    const draw = u * u * (3 - 2 * u);

    pointer.x += (pointer.tx - pointer.x) * 0.06;
    pointer.y += (pointer.ty - pointer.y) * 0.06;
    pointer.stir *= 0.95;
    let px = pointer.x, py = pointer.y, stir = pointer.stir;
    if (focus !== null && points[focus]) {
      // pointing at a label lifts its leaf
      const p = points[focus]!;
      px = (p.x / w) * 2 - 1;
      py = -((p.y / h) * 2 - 1);
      stir = Math.max(stir, 0.6);
    }
    for (const i of fallen) if (i < fall.length && !fallStart.has(i)) fallStart.set(i, t);
    fallStart.forEach((s, i) => (fall[i] = reduce ? 1 : Math.min(1, (t - s) / FALL_SECONDS)));

    frond.update({ draw, time: reduce ? 0 : t, pointer: { x: px * 0.6, y: py * 0.6 }, stir: reduce ? 0 : stir, fall });

    // fit: the frond's height fills the box, its width stays inside its share of the box
    center += (layout.center - center) * 0.06;
    const tan = Math.tan(((cam.fov / 2) * Math.PI) / 180);
    const dist = Math.max((ext.y * 0.56) / tan, (ext.x * 0.5) / (tan * cam.aspect * layout.width));
    const halfW = tan * dist * cam.aspect;
    cam.position.set(mid.x - (center - 0.5) * 2 * halfW, mid.y, mid.z + dist);
    cam.lookAt(cam.position.x, mid.y, mid.z);
    renderer.render(frond.scene, cam);

    if (onFrame) {
      for (let i = 0; i < frond.lossCount; i++) {
        frond.lossAnchor(i, v).project(cam);
        points[i] = fall[i] > 0.15 ? null : { x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h };
      }
      onFrame(points, { w, h });
    }
  };
  raf = requestAnimationFrame(tick);

  return () => {
    cancelAnimationFrame(raf);
    ro.disconnect();
    io.disconnect();
    window.removeEventListener("pointermove", onMove);
    frond.dispose();
    renderer.dispose();
    canvas.remove();
  };
}
