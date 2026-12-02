/**
 * Premium Canvas2D soap-glass field used when WebGL is unavailable
 * (software GL / headless / blocked). Renders ambient backdrop plus
 * iridescent orbs with refraction, thin-film, Fresnel rim, and specular.
 */

import {
  buildBubblesGlassBackdrop,
  createBubblesGlassGfx,
  drawBubblesGlassOrb,
  hueForBubbleAccent,
  orbPhaseForId,
  orbWobbleAngleForId,
  type IBubblesGlassGfx,
  type IBubblesOrbLook,
} from "./bubbles-glass-draw";
import type { IBubbleBody } from "./bubbles-types";

export interface IBubblesCanvas2dRenderer {
  resize: (width: number, height: number, dpr: number) => void;
  draw: (bodies: readonly IBubbleBody[], timeSec: number) => void;
  destroy: () => void;
  readonly canvas: HTMLCanvasElement;
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function lookForBody(body: IBubbleBody, timeSec: number, still: boolean): IBubblesOrbLook {
  const appear = body.appear >= 1 ? 1 : 1 - Math.pow(1 - Math.max(0, body.appear), 3);
  const alpha = (body.dimmed ? 0.3 : 1) * Math.min(1, appear * 1.5);
  const glow = body.matched ? 0.9 : 0;
  const wob = Math.max(-0.1, Math.min(0.1, body.wobble * 0.08));
  return {
    hue: typeof body.hue === "number" ? body.hue : hueForBubbleAccent(body.accentIndex),
    alpha,
    t: timeSec,
    phase: body.phase ?? orbPhaseForId(body.id),
    wob,
    wobA: body.wobbleAngle ?? orbWobbleAngleForId(body.id),
    glow,
    still,
  };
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
  const gfx: IBubblesGlassGfx = createBubblesGlassGfx();

  const rebuildBackdrop = (): void => {
    gfx.dpr = dpr;
    gfx.pad = Math.max(cssW, cssH) * 0.4;
    gfx.backdrop = buildBubblesGlassBackdrop(cssW, cssH, gfx.pad, dpr);
  };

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
    rebuildBackdrop();
  };

  const draw = (bodies: readonly IBubbleBody[], timeSec: number) => {
    if (!alive) return;
    if (!gfx.backdrop) rebuildBackdrop();

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    if (gfx.backdrop) {
      ctx.drawImage(
        gfx.backdrop,
        gfx.pad * dpr,
        gfx.pad * dpr,
        cssW * dpr,
        cssH * dpr,
        0,
        0,
        cssW,
        cssH,
      );
    }

    const still = prefersReducedMotion();
    const ordered = [...bodies].sort((a, b) => b.radius - a.radius);
    for (const body of ordered) {
      if ((body.appear ?? 1) <= 0.01) continue;
      const appear = body.appear >= 1 ? 1 : 1 - Math.pow(1 - Math.max(0, body.appear), 3);
      const r = Math.max(8, body.radius * appear);
      drawBubblesGlassOrb(ctx, gfx, body.x, body.y, r, lookForBody(body, timeSec, still));
    }
  };

  const destroy = () => {
    alive = false;
    gfx.backdrop = null;
  };

  return { canvas, resize, draw, destroy };
}
