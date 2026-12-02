/**
 * Lightweight circle physics for the Bubbles prototype.
 *
 * No Matter.js / d3-force: keeps the new-tab cold start small and deterministic.
 * O(n²) pairwise collisions are fine for the prototype body count (≲ 40).
 */

import { attractionPointForPriority, radiusForPriority } from "./bubbles-priority";
import type { IBubbleBody, IBubbleNode, IBubblePhysicsWorld } from "./bubbles-types";

const DAMPING = 0.985;
const ATTRACT_STRENGTH = 0.012;
const COLLISION_SOFTNESS = 0.55;
const EDGE_BOUNCE = 0.72;
const RADIUS_LERP = 0.12;
const MAX_SPEED = 7.5;

function hashUnit(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

export function createBodiesFromNodes(
  nodes: IBubbleNode[],
  width: number,
  height: number,
): IBubbleBody[] {
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  return nodes.map((node, index) => {
    const childCount = node.children?.length ?? 0;
    const radius = radiusForPriority(node.priority, {
      childCount,
      minPx: node.surface?.type === "weather" ? 52 : 36,
      maxPx: node.surface?.type === "weather" ? 118 : 96,
    });
    const attract = attractionPointForPriority(node.priority, w, h);
    const angle = hashUnit(`${node.id}:a`) * Math.PI * 2;
    const spread = 0.18 + hashUnit(`${node.id}:r`) * 0.35;
    const x = attract.x + Math.cos(angle) * w * spread;
    const y = attract.y + Math.sin(angle) * h * spread * 0.7;
    const speed = 0.4 + hashUnit(`${node.id}:s`) * 1.2;
    const dir = hashUnit(`${node.id}:d`) * Math.PI * 2;
    return {
      id: node.id,
      label: node.label,
      kind: node.kind,
      priority: node.priority,
      action: node.action,
      accentIndex: node.accentIndex,
      expandable: childCount > 0 || node.action.type === "expand",
      records: node.records ? [...node.records] : [],
      surface: node.surface,
      x: Math.min(w - radius, Math.max(radius, x)),
      y: Math.min(h - radius, Math.max(radius, y + (index % 3) * 4)),
      vx: Math.cos(dir) * speed,
      vy: Math.sin(dir) * speed,
      radius,
      targetRadius: radius,
      attractX: attract.x,
      attractY: attract.y,
    };
  });
}

export function syncBodyTargets(
  bodies: IBubbleBody[],
  nodes: IBubbleNode[],
  width: number,
  height: number,
): void {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  for (const body of bodies) {
    const node = byId.get(body.id);
    if (!node) continue;
    body.label = node.label;
    body.kind = node.kind;
    body.priority = node.priority;
    body.action = node.action;
    body.accentIndex = node.accentIndex;
    body.records = node.records ? [...node.records] : [];
    body.surface = node.surface;
    const childCount = node.children?.length ?? 0;
    body.expandable = childCount > 0 || node.action.type === "expand";
    body.targetRadius = radiusForPriority(node.priority, {
      childCount,
      minPx: node.surface?.type === "weather" ? 52 : 36,
      maxPx: node.surface?.type === "weather" ? 118 : 96,
    });
    const attract = attractionPointForPriority(node.priority, width, height);
    body.attractX = attract.x;
    body.attractY = attract.y;
  }
}

function clampSpeed(body: IBubbleBody): void {
  const speed = Math.hypot(body.vx, body.vy);
  if (speed > MAX_SPEED) {
    const s = MAX_SPEED / speed;
    body.vx *= s;
    body.vy *= s;
  }
}

/** Advance the world by one frame (`dt` ≈ 1 at 60fps). Mutates bodies in place. */
export function stepBubblePhysics(world: IBubblePhysicsWorld, dt = 1): void {
  const { width, height, bodies } = world;
  if (width <= 0 || height <= 0 || bodies.length === 0) return;
  const step = Math.min(2.5, Math.max(0.2, dt));

  for (const body of bodies) {
    body.radius += (body.targetRadius - body.radius) * RADIUS_LERP;
    body.vx += (body.attractX - body.x) * ATTRACT_STRENGTH * step;
    body.vy += (body.attractY - body.y) * ATTRACT_STRENGTH * step;
    // Gentle upward float so the field feels alive even at rest.
    body.vy -= 0.018 * body.priority * step;
    body.vx *= DAMPING;
    body.vy *= DAMPING;
    clampSpeed(body);
    body.x += body.vx * step;
    body.y += body.vy * step;

    const r = body.radius;
    if (body.x < r) {
      body.x = r;
      body.vx = Math.abs(body.vx) * EDGE_BOUNCE;
    } else if (body.x > width - r) {
      body.x = width - r;
      body.vx = -Math.abs(body.vx) * EDGE_BOUNCE;
    }
    if (body.y < r) {
      body.y = r;
      body.vy = Math.abs(body.vy) * EDGE_BOUNCE;
    } else if (body.y > height - r) {
      body.y = height - r;
      body.vy = -Math.abs(body.vy) * EDGE_BOUNCE;
    }
  }

  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i];
    if (!a) continue;
    for (let j = i + 1; j < bodies.length; j++) {
      const b = bodies[j];
      if (!b) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 0.0001;
      const minDist = a.radius + b.radius;
      if (dist >= minDist) continue;
      const overlap = (minDist - dist) * COLLISION_SOFTNESS;
      const nx = dx / dist;
      const ny = dy / dist;
      const push = overlap * 0.5;
      a.x -= nx * push;
      a.y -= ny * push;
      b.x += nx * push;
      b.y += ny * push;
      const dvx = b.vx - a.vx;
      const dvy = b.vy - a.vy;
      const closing = dvx * nx + dvy * ny;
      if (closing < 0) {
        const impulse = closing * 0.5;
        a.vx += impulse * nx;
        a.vy += impulse * ny;
        b.vx -= impulse * nx;
        b.vy -= impulse * ny;
      }
    }
  }
}

export function createBubbleWorld(
  nodes: IBubbleNode[],
  width: number,
  height: number,
): IBubblePhysicsWorld {
  return {
    width,
    height,
    bodies: createBodiesFromNodes(nodes, width, height),
  };
}
