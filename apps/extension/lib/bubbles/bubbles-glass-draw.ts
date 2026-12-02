/**
 * Soap-glass orb drawing (Canvas2D). Ported from bubbles design reference.
 * Shared by the Canvas2D fallback renderer; safe in browser-only contexts.
 */

export const BUBBLE_GLASS_TAU = Math.PI * 2;

/** Accent index → dominant orb hue (degrees). */
export const BUBBLE_ACCENT_HUES: readonly number[] = [
  200, 215, 235, 42, 145, 265, 300, 165, 22, 210, 335, 185, 280, 55, 95,
];

interface IConicCtx {
  createConicGradient(start: number, x: number, y: number): CanvasGradient;
}

export interface IBubblesGlassGfx {
  backdrop: HTMLCanvasElement | null;
  scratch: HTMLCanvasElement;
  pad: number;
  dpr: number;
}

export interface IBubblesOrbLook {
  hue: number;
  alpha: number;
  t: number;
  phase: number;
  wob: number;
  wobA: number;
  glow: number;
  still: boolean;
}

export function createBubblesGlassGfx(): IBubblesGlassGfx {
  return {
    backdrop: null,
    scratch: document.createElement("canvas"),
    pad: 0,
    dpr: 1,
  };
}

export function buildBubblesGlassBackdrop(
  width: number,
  height: number,
  pad: number,
  dpr: number,
): HTMLCanvasElement {
  const c = document.createElement("canvas");
  const w = width + pad * 2;
  const h = height + pad * 2;
  c.width = Math.ceil(w * dpr);
  c.height = Math.ceil(h * dpr);
  const g = c.getContext("2d");
  if (!g) return c;
  g.scale(dpr, dpr);
  const base = g.createLinearGradient(0, 0, 0, h);
  base.addColorStop(0, "#0b0e1f");
  base.addColorStop(1, "#04050b");
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);
  const m = Math.max(width, height);
  const blob = (x: number, y: number, r: number, col: string): void => {
    const rg = g.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, col);
    rg.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = rg;
    g.fillRect(0, 0, w, h);
  };
  blob(pad + width * 0.16, pad + height * 0.2, m * 0.55, "rgba(104,64,214,0.42)");
  blob(pad + width * 0.9, pad + height * 0.82, m * 0.5, "rgba(0,160,200,0.32)");
  blob(pad + width * 0.64, pad + height * 0.02, m * 0.34, "rgba(232,70,160,0.24)");
  blob(pad + width * 0.38, pad + height * 1.0, m * 0.42, "rgba(40,96,230,0.26)");
  g.save();
  g.globalCompositeOperation = "lighter";
  for (let i = 0; i < 3; i++) {
    const x0 = pad + width * (0.15 + i * 0.3);
    const lg = g.createLinearGradient(x0, 0, x0 + width * 0.18, h);
    lg.addColorStop(0, "rgba(255,255,255,0)");
    lg.addColorStop(0.5, `rgba(180,200,255,${0.035 - i * 0.008})`);
    lg.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = lg;
    g.beginPath();
    g.moveTo(x0, 0);
    g.lineTo(x0 + width * 0.08, 0);
    g.lineTo(x0 + width * 0.28, h);
    g.lineTo(x0 + width * 0.2, h);
    g.closePath();
    g.fill();
  }
  let seed = 11;
  const rnd = (): number => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < 60; i++) {
    const x = rnd() * w;
    const y = rnd() * h;
    const r = 3 + rnd() * 26;
    const a = 0.03 + rnd() * 0.08;
    const hue = 190 + rnd() * 120;
    const rg = g.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, `hsla(${hue},80%,80%,${a})`);
    rg.addColorStop(1, `hsla(${hue},80%,80%,0)`);
    g.fillStyle = rg;
    g.beginPath();
    g.arc(x, y, r, 0, BUBBLE_GLASS_TAU);
    g.fill();
  }
  g.restore();
  const vg = g.createRadialGradient(
    w / 2,
    h / 2,
    Math.min(w, h) * 0.3,
    w / 2,
    h / 2,
    Math.max(w, h) * 0.72,
  );
  vg.addColorStop(0, "rgba(0,0,0,0)");
  vg.addColorStop(1, "rgba(0,0,0,0.6)");
  g.fillStyle = vg;
  g.fillRect(0, 0, w, h);
  return c;
}

function conicGradient(
  g: CanvasRenderingContext2D,
  start: number,
  x: number,
  y: number,
  size: number,
): CanvasGradient {
  const cg = g as unknown as Partial<IConicCtx>;
  if (typeof cg.createConicGradient === "function") return cg.createConicGradient(start, x, y);
  return g.createLinearGradient(0, 0, size, size);
}

function drawThinFilm(
  ctx: CanvasRenderingContext2D,
  gfx: IBubblesGlassGfx,
  r: number,
  look: IBubblesOrbLook,
): void {
  const sc = gfx.scratch;
  const px = Math.min(900, Math.ceil(2 * r * gfx.dpr) + 2);
  if (sc.width < px || sc.height < px) {
    sc.width = Math.max(sc.width, px);
    sc.height = Math.max(sc.height, px);
  }
  const g = sc.getContext("2d");
  if (!g) return;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = "source-over";
  g.clearRect(0, 0, px, px);
  const c = px / 2;
  const start = (look.still ? 0 : look.t * 0.32) + look.phase;
  const grad = conicGradient(g, start, c, c, px);
  const stops: [number, string][] = [
    [0, "hsl(318,95%,66%)"],
    [0.17, "hsl(42,98%,64%)"],
    [0.33, "hsl(130,85%,60%)"],
    [0.5, "hsl(188,95%,64%)"],
    [0.67, "hsl(240,90%,72%)"],
    [0.84, "hsl(290,90%,68%)"],
    [1, "hsl(318,95%,66%)"],
  ];
  for (const [o, col] of stops) grad.addColorStop(o, col);
  g.fillStyle = grad;
  g.fillRect(0, 0, px, px);
  const sw = conicGradient(g, -start * 1.7 + 1.3, c * 0.9, c * 1.1, px);
  sw.addColorStop(0, "rgba(255,255,255,0)");
  sw.addColorStop(0.25, "rgba(120,255,220,0.55)");
  sw.addColorStop(0.5, "rgba(255,255,255,0)");
  sw.addColorStop(0.75, "rgba(255,120,200,0.5)");
  sw.addColorStop(1, "rgba(255,255,255,0)");
  g.globalCompositeOperation = "overlay";
  g.fillStyle = sw;
  g.fillRect(0, 0, px, px);
  g.globalCompositeOperation = "destination-in";
  const mask = g.createRadialGradient(c * 0.92, c * 0.9, 0, c, c, c);
  mask.addColorStop(0, "rgba(0,0,0,0.04)");
  mask.addColorStop(0.55, "rgba(0,0,0,0.1)");
  mask.addColorStop(0.82, "rgba(0,0,0,0.6)");
  mask.addColorStop(0.96, "rgba(0,0,0,1)");
  mask.addColorStop(1, "rgba(0,0,0,0.5)");
  g.fillStyle = mask;
  g.fillRect(0, 0, px, px);
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  ctx.globalAlpha = 0.5 * look.alpha;
  ctx.drawImage(sc, 0, 0, px, px, -r, -r, 2 * r, 2 * r);
  ctx.restore();
}

export function drawBubblesGlassOrb(
  ctx: CanvasRenderingContext2D,
  gfx: IBubblesGlassGfx,
  x: number,
  y: number,
  r: number,
  look: IBubblesOrbLook,
): void {
  if (r < 1.5 || look.alpha <= 0.01) return;
  const a = look.alpha;
  ctx.save();
  ctx.globalAlpha = a;
  const sx = x + r * 0.12;
  const sy = y + r * 0.26;
  const sg = ctx.createRadialGradient(sx, sy, r * 0.35, sx, sy, r * 1.22);
  sg.addColorStop(0, "rgba(0,0,0,0.5)");
  sg.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = sg;
  ctx.beginPath();
  ctx.arc(sx, sy, r * 1.22, 0, BUBBLE_GLASS_TAU);
  ctx.fill();
  if (look.glow > 0) {
    const gg = ctx.createRadialGradient(x, y, r * 0.92, x, y, r * 1.5);
    gg.addColorStop(0, `hsla(${look.hue},95%,72%,${0.55 * look.glow})`);
    gg.addColorStop(1, `hsla(${look.hue},95%,72%,0)`);
    ctx.fillStyle = gg;
    ctx.beginPath();
    ctx.arc(x, y, r * 1.5, 0, BUBBLE_GLASS_TAU);
    ctx.fill();
  }
  ctx.translate(x, y);
  ctx.rotate(look.wobA);
  ctx.scale(1 + look.wob, 1 - look.wob);
  ctx.rotate(-look.wobA);
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, BUBBLE_GLASS_TAU);
  ctx.clip();
  if (gfx.backdrop) {
    const src = r * 1.9;
    const bx = (x - src + gfx.pad) * gfx.dpr;
    const by = (y - src + gfx.pad) * gfx.dpr;
    const bs = src * 2 * gfx.dpr;
    ctx.save();
    ctx.scale(-1, -1);
    ctx.drawImage(gfx.backdrop, bx, by, bs, bs, -r, -r, 2 * r, 2 * r);
    ctx.restore();
  }
  const body = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.05, 0, 0, r);
  body.addColorStop(0, `hsla(${look.hue},85%,80%,0.10)`);
  body.addColorStop(0.6, `hsla(${look.hue},70%,45%,0.16)`);
  body.addColorStop(1, `hsla(${look.hue},90%,62%,0.42)`);
  ctx.fillStyle = body;
  ctx.fillRect(-r, -r, 2 * r, 2 * r);
  drawThinFilm(ctx, gfx, r, look);
  const rim = ctx.createRadialGradient(0, 0, r * 0.7, 0, 0, r);
  rim.addColorStop(0, "rgba(255,255,255,0)");
  rim.addColorStop(0.82, "rgba(255,255,255,0.05)");
  rim.addColorStop(0.95, "rgba(255,255,255,0.3)");
  rim.addColorStop(1, "rgba(255,255,255,0.75)");
  ctx.fillStyle = rim;
  ctx.fillRect(-r, -r, 2 * r, 2 * r);
  const bl = ctx.createRadialGradient(r * 0.1, r * 0.82, 0, r * 0.1, r * 0.82, r * 0.62);
  bl.addColorStop(0, `hsla(${look.hue + 40},95%,78%,0.4)`);
  bl.addColorStop(1, `hsla(${look.hue + 40},95%,78%,0)`);
  ctx.fillStyle = bl;
  ctx.fillRect(-r, -r, 2 * r, 2 * r);
  ctx.restore();
  ctx.lineWidth = Math.max(0.8, r * 0.012);
  ctx.strokeStyle = "rgba(255,255,255,0.5)";
  ctx.beginPath();
  ctx.arc(0, 0, r - 0.5, 0, BUBBLE_GLASS_TAU);
  ctx.stroke();
  ctx.lineCap = "round";
  const band = ctx.createLinearGradient(-r, -r, 0, 0);
  band.addColorStop(0, "rgba(255,255,255,0.75)");
  band.addColorStop(1, "rgba(255,255,255,0.05)");
  ctx.strokeStyle = band;
  ctx.lineWidth = Math.max(1.5, Math.min(r * 0.085, 9));
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.8, Math.PI * 1.08, Math.PI * 1.42);
  ctx.stroke();
  ctx.save();
  ctx.rotate(-0.78);
  const hr = Math.min(r * 0.26, 34);
  const hs = ctx.createRadialGradient(0, -r * 0.6, 0, 0, -r * 0.6, hr);
  hs.addColorStop(0, "rgba(255,255,255,0.98)");
  hs.addColorStop(0.4, "rgba(255,255,255,0.55)");
  hs.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = hs;
  ctx.beginPath();
  ctx.ellipse(0, -r * 0.6, hr, hr * 0.42, 0, 0, BUBBLE_GLASS_TAU);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = "rgba(255,255,255,0.32)";
  ctx.lineWidth = Math.max(1, r * 0.03);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.86, Math.PI * 0.12, Math.PI * 0.36);
  ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.beginPath();
  ctx.arc(r * 0.5, r * 0.5, Math.max(1, r * 0.04), 0, BUBBLE_GLASS_TAU);
  ctx.fill();
  ctx.restore();
}

/** Soft sibling orb used behind zoom transitions (optional). */
export function drawBubblesGlassBokeh(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  hue: number,
  a: number,
): void {
  if (a <= 0.01) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `hsla(${hue},70%,75%,${0.1 * a})`);
  g.addColorStop(0.8, `hsla(${hue},70%,78%,${0.16 * a})`);
  g.addColorStop(1, `hsla(${hue},70%,80%,0)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, BUBBLE_GLASS_TAU);
  ctx.fill();
}

export function hueForBubbleAccent(accentIndex: number): number {
  const hues = BUBBLE_ACCENT_HUES;
  return hues[accentIndex % hues.length] ?? hues[0]!;
}

export function orbPhaseForId(id: string): number {
  return (id.charCodeAt(0) * 0.37 + id.length) % BUBBLE_GLASS_TAU;
}

export function orbWobbleAngleForId(id: string): number {
  return (id.length * 1.7 + id.charCodeAt(0) * 0.13) % BUBBLE_GLASS_TAU;
}
