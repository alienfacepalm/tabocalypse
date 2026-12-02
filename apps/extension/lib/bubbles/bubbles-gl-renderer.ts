/**
 * Lazy WebGL2 soap-bubble field. One raymarched sphere quad per body.
 * Call `tryCreateBubblesGlRenderer` after first paint; null = use CSS fallback.
 */

import { BUBBLES_GL_FRAG, BUBBLES_GL_VERT } from "./bubbles-gl-shader";
import type { IBubbleBody } from "./bubbles-types";

const ACCENT_RGB: readonly [number, number, number][] = [
  [0.35, 1.0, 0.12],
  [1.0, 0.15, 0.7],
  [0.2, 0.85, 0.95],
  [0.95, 0.75, 0.2],
  [0.65, 0.4, 1.0],
];

export interface IBubblesGlRenderer {
  resize: (width: number, height: number, dpr: number) => void;
  draw: (bodies: readonly IBubbleBody[], timeSec: number) => void;
  destroy: () => void;
  readonly canvas: HTMLCanvasElement;
}

function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function link(
  gl: WebGL2RenderingContext,
  vert: WebGLShader,
  frag: WebGLShader,
): WebGLProgram | null {
  const program = gl.createProgram();
  if (!program) return null;
  gl.attachShader(program, vert);
  gl.attachShader(program, frag);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  return program;
}

/** Attempt WebGL2 init. Returns null when unavailable or shader compile fails. */
export function tryCreateBubblesGlRenderer(canvas: HTMLCanvasElement): IBubblesGlRenderer | null {
  const gl = canvas.getContext("webgl2", {
    alpha: true,
    antialias: true,
    premultipliedAlpha: true,
    preserveDrawingBuffer: false,
  });
  if (!gl) return null;

  const vert = compile(gl, gl.VERTEX_SHADER, BUBBLES_GL_VERT);
  const frag = compile(gl, gl.FRAGMENT_SHADER, BUBBLES_GL_FRAG);
  if (!vert || !frag) return null;
  const program = link(gl, vert, frag);
  gl.deleteShader(vert);
  gl.deleteShader(frag);
  if (!program) return null;

  const vao = gl.createVertexArray();
  const vbo = gl.createBuffer();
  if (!vao || !vbo) {
    gl.deleteProgram(program);
    return null;
  }
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  // Fullscreen quad in clip-ish local [-1,1]
  const quad = new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]);
  gl.bufferData(gl.ARRAY_BUFFER, quad, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const uResolution = gl.getUniformLocation(program, "u_resolution");
  const uCenter = gl.getUniformLocation(program, "u_center");
  const uRadius = gl.getUniformLocation(program, "u_radius");
  const uShadowPad = gl.getUniformLocation(program, "u_shadowPad");
  const uTime = gl.getUniformLocation(program, "u_time");
  const uWobble = gl.getUniformLocation(program, "u_wobble");
  const uTint = gl.getUniformLocation(program, "u_tint");
  const uMatched = gl.getUniformLocation(program, "u_matched");
  const uDim = gl.getUniformLocation(program, "u_dim");

  let cssW = 1;
  let cssH = 1;
  let dpr = 1;
  let alive = true;

  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0, 0, 0, 0);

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
    gl.viewport(0, 0, bw, bh);
  };

  const draw = (bodies: readonly IBubbleBody[], timeSec: number) => {
    if (!alive) return;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(program);
    gl.bindVertexArray(vao);
    gl.uniform2f(uResolution, cssW, cssH);
    gl.uniform1f(uTime, timeSec);
    gl.uniform1f(uShadowPad, 1.65);

    // Draw larger (more important) first so small ones composite on top edges softly
    const ordered = [...bodies].sort((a, b) => b.radius - a.radius);
    for (const body of ordered) {
      const tint = ACCENT_RGB[body.accentIndex % ACCENT_RGB.length] ?? ACCENT_RGB[0]!;
      gl.uniform2f(uCenter, body.x, body.y);
      gl.uniform1f(uRadius, Math.max(8, body.radius));
      gl.uniform1f(uWobble, body.wobble ?? 0);
      gl.uniform3f(uTint, tint[0], tint[1], tint[2]);
      gl.uniform1f(uMatched, body.matched ? 1 : 0);
      gl.uniform1f(uDim, body.dimmed ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
  };

  const destroy = () => {
    alive = false;
    gl.deleteBuffer(vbo);
    gl.deleteVertexArray(vao);
    gl.deleteProgram(program);
  };

  return { canvas, resize, draw, destroy };
}
