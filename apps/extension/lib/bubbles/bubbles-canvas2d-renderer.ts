/**
 * Premium Canvas2D soap-orb field used when WebGL is unavailable
 * (software GL / headless / blocked). Approximates Fresnel rim,
 * iridescence, specular, and soft contact shadows without shaders.
 */

import type { IBubbleBody } from "./bubbles-types";

const ACCENT_RGB: readonly [number, number, number][] = [
  [57, 255, 20],
  [255, 38, 178],
  [51, 217, 242],
  [242, 191, 51],
  [166, 102, 255],
];

export interface IBubblesCanvas2dRenderer {
  resize: (width: number, height: number, dpr: number) => void;
  draw: (bodies: readonly IBubbleBody[], timeSec: number) => void;
  destroy: () => void;
  readonly canvas: HTMLCanvasElement;
}

function rgba(r: number, g: number, b: number, a: number): string {
  return `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${a})`;
}

export function createBubblesCanvas2dRenderer(canvas: HTMLCanvasElement): IBubblesCanvas2dRenderer {
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("2d context unavailable");
  }

  let cssW = 1;
  let cssH = 1;
  let dpr = 1;
  let alive = true;

  const resize = (width: number, height: number, nextDpr: number) => {
    if (!alive) return;
    cssW = Math.max(1, width);
    cssH = Math.max(1, height);
    dpr = Math.min(2, Math.max(1, nextDpr));
    const bw = Math.floor(cssW * dpr);
    const bh = Math.floor(cssH * dpr);
    if (canvas.width !== bw || canvas.height !== bh) {
      canvas.width = bw;
      canvas.height = bh;
    }
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;
  };

  const drawOrb = (body: IBubbleBody, timeSec: number) => {
    const tint = ACCENT_RGB[body.accentIndex % ACCENT_RGB.length] ?? ACCENT_RGB[0]!;
    const wobble = 1 + (body.wobble ?? 0) * 0.04 * Math.sin(timeSec * 9 + body.x * 0.01);
    const r = Math.max(8, body.radius * wobble);
    const x = body.x;
    const y = body.y;
    const dim = body.dimmed ? 0.45 : 1;

    ctx.save();
    ctx.globalAlpha = dim;

    // Contact shadow
    ctx.beginPath();
    ctx.ellipse(x, y + r * 0.78, r * 1.05, r * 0.28, 0, 0, Math.PI * 2);
    const shadow = ctx.createRadialGradient(x, y + r * 0.78, 0, x, y + r * 0.78, r);
    shadow.addColorStop(0, "rgba(0,0,0,0.55)");
    shadow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = shadow;
    ctx.fill();

    // Clip to sphere for refraction-ish ambient blobs
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.clip();

    // Fake refraction: warped ambient lights inside the orb
    const refrA = ctx.createRadialGradient(
      x + r * 0.35,
      y - r * 0.1,
      0,
      x + r * 0.35,
      y - r * 0.1,
      r * 0.9,
    );
    refrA.addColorStop(0, rgba(tint[0], tint[1], tint[2], 0.22));
    refrA.addColorStop(1, rgba(0, 0, 0, 0));
    ctx.fillStyle = refrA;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);

    const refrB = ctx.createRadialGradient(
      x - r * 0.4,
      y + r * 0.35,
      0,
      x - r * 0.4,
      y + r * 0.35,
      r * 0.85,
    );
    refrB.addColorStop(0, "rgba(255,40,180,0.16)");
    refrB.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = refrB;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);

    // Volume body (glass depth)
    const bodyGrad = ctx.createRadialGradient(x - r * 0.28, y - r * 0.4, r * 0.02, x, y, r);
    bodyGrad.addColorStop(0, rgba(255, 255, 255, 0.5));
    bodyGrad.addColorStop(0.22, rgba(255, 255, 255, 0.12));
    bodyGrad.addColorStop(0.45, rgba(tint[0], tint[1], tint[2], 0.14));
    bodyGrad.addColorStop(0.78, rgba(8, 12, 18, 0.35));
    bodyGrad.addColorStop(1, rgba(0, 0, 0, 0.62));
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = bodyGrad;
    ctx.fill();

    // Thin-film iridescent rim
    const phase = timeSec * 0.55 + body.x * 0.012;
    ctx.globalCompositeOperation = "screen";
    const hues: [number, number, number][] = [
      [60, 255, 210],
      [255, 90, 210],
      [110, 170, 255],
      [255, 210, 90],
    ];
    for (let i = 0; i < hues.length; i++) {
      const ang = phase + i * 1.7;
      const hx = x + Math.cos(ang) * r * 0.22;
      const hy = y + Math.sin(ang) * r * 0.22;
      const film = ctx.createRadialGradient(hx, hy, r * 0.05, x, y, r);
      const h = hues[i]!;
      const boost = body.matched ? 0.14 : 0;
      film.addColorStop(0.5, rgba(h[0], h[1], h[2], 0));
      film.addColorStop(0.72, rgba(h[0], h[1], h[2], 0.18 + boost));
      film.addColorStop(0.88, rgba(h[0], h[1], h[2], 0.42 + boost));
      film.addColorStop(0.97, rgba(255, 255, 255, 0.25));
      film.addColorStop(1, rgba(h[0], h[1], h[2], 0));
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = film;
      ctx.fill();
    }
    ctx.globalCompositeOperation = "source-over";

    // Fresnel edge rings
    ctx.beginPath();
    ctx.arc(x, y, r - 0.6, 0, Math.PI * 2);
    ctx.strokeStyle = rgba(255, 255, 255, 0.55);
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, r - 2.8, 0, Math.PI * 2);
    ctx.strokeStyle = rgba(tint[0], tint[1], tint[2], 0.45);
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // Specular highlight cluster
    const spec = ctx.createRadialGradient(
      x - r * 0.34,
      y - r * 0.4,
      0,
      x - r * 0.34,
      y - r * 0.4,
      r * 0.48,
    );
    spec.addColorStop(0, "rgba(255,255,255,0.98)");
    spec.addColorStop(0.28, "rgba(255,255,255,0.4)");
    spec.addColorStop(1, "rgba(255,255,255,0)");
    ctx.beginPath();
    ctx.ellipse(x - r * 0.3, y - r * 0.36, r * 0.36, r * 0.22, -0.45, 0, Math.PI * 2);
    ctx.fillStyle = spec;
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(x + r * 0.3, y - r * 0.16, r * 0.11, r * 0.05, 0.55, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255,255,255,0.4)";
    ctx.fill();

    ctx.restore();
  };

  const draw = (bodies: readonly IBubbleBody[], timeSec: number) => {
    if (!alive) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);
    const ordered = [...bodies].sort((a, b) => b.radius - a.radius);
    for (const body of ordered) drawOrb(body, timeSec);
  };

  const destroy = () => {
    alive = false;
  };

  return { canvas, resize, draw, destroy };
}
