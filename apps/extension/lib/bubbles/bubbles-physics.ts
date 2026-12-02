/**
 * Calm fixed-timestep circle physics for Bubbles.
 *
 * - Priority spiral slots (center = most important)
 * - Soft springs + heavy damping → settle quickly
 * - Soft collisions with rest separation
 * - Sleep when near slot; idle drift when awake
 * - Throw via velocity on drag release (caller sets vx/vy)
 */

import {
  BUBBLE_PHYSICS_DT_SEC,
  BUBBLE_PHYSICS_MAX_SUBSTEPS,
  type IBubbleBody,
  type IBubbleNode,
  type IBubblePhysicsWorld,
} from "./bubbles-types";
import { labelMatchesSearch, prioritySlotForIndex, radiusForPriority } from "./bubbles-priority";

const SPRING = 0.085;
const DAMPING = 0.88;
const COLLISION_SOFTNESS = 0.62;
const COLLISION_RESTITUTION = 0.18;
const EDGE_PAD = 8;
const SLEEP_SPEED = 0.12;
const SLEEP_DIST = 3.5;
const DRIFT = 0.011;
const WOBBLE_DECAY = 0.92;
const RADIUS_LERP = 0.18;
const MAX_SPEED = 14;

function hashUnit(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

function radiusOptsForNode(node: IBubbleNode): {
  childCount: number;
  minPx: number;
  maxPx: number;
} {
  const childCount = node.children?.length ?? 0;
  const weather = node.surface?.type === "weather" || Boolean(node.hero);
  return {
    childCount,
    minPx: weather ? 56 : 40,
    maxPx: weather ? 128 : 100,
  };
}

function hueForNode(node: IBubbleNode): number {
  if (typeof node.hue === "number" && Number.isFinite(node.hue)) return node.hue;
  return (node.accentIndex * 17 + 200) % 360;
}

function assignSlots(bodies: IBubbleBody[], width: number, height: number): void {
  const ranked = [...bodies].sort((a, b) => b.priority - a.priority);
  ranked.forEach((body, index) => {
    const slot = prioritySlotForIndex(index, ranked.length, width, height);
    body.slotX = slot.x;
    body.slotY = slot.y;
  });
}

export function createBodiesFromNodes(
  nodes: IBubbleNode[],
  width: number,
  height: number,
  searchQuery = "",
): IBubbleBody[] {
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  const q = searchQuery.trim();
  const ranked = [...nodes].sort((a, b) => b.priority - a.priority);
  const bodies: IBubbleBody[] = ranked.map((node, index) => {
    const opts = radiusOptsForNode(node);
    const radius = radiusForPriority(node.priority, opts);
    const matched = q ? labelMatchesSearch(`${node.label} ${node.glance ?? ""}`, q) : false;
    const dimmed = q.length > 0 && !matched;
    const phase = hashUnit(`${node.id}:phase`) * Math.PI * 2;
    return {
      id: node.id,
      label: node.label,
      kind: node.kind,
      priority: node.priority,
      action: node.action,
      accentIndex: node.accentIndex,
      expandable: (node.children?.length ?? 0) > 0 || node.action.type === "expand",
      records: node.records ? [...node.records] : [],
      surface: node.surface,
      pinned: Boolean(node.pinned),
      glance: node.glance ?? "",
      hue: hueForNode(node),
      hero: Boolean(node.hero),
      detail: node.detail,
      x: w * 0.5,
      y: h * 0.46,
      vx: 0,
      vy: 0,
      radius,
      targetRadius: radius,
      slotX: w * 0.5,
      slotY: h * 0.46,
      asleep: false,
      matched,
      dimmed,
      wobble: 0,
      wobbleAngle: phase,
      appear: 0,
      delay: 0.08 + index * 0.05,
      phase,
    };
  });

  assignSlots(bodies, w, h);

  // Scatter spawn near slots so entrance feels alive but not chaotic
  for (const body of bodies) {
    const a = hashUnit(`${body.id}:a`) * Math.PI * 2;
    const spread = 40 + hashUnit(`${body.id}:r`) * 90;
    body.x = body.slotX + Math.cos(a) * spread;
    body.y = body.slotY + Math.sin(a) * spread * 0.7;
    body.vx = (hashUnit(`${body.id}:vx`) - 0.5) * 1.4;
    body.vy = (hashUnit(`${body.id}:vy`) - 0.5) * 1.4;
  }
  return bodies;
}

export function syncBodyTargets(
  bodies: IBubbleBody[],
  nodes: IBubbleNode[],
  width: number,
  height: number,
  searchQuery = "",
): void {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const q = searchQuery.trim();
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
    body.pinned = Boolean(node.pinned);
    body.glance = node.glance ?? "";
    body.hue = hueForNode(node);
    body.hero = Boolean(node.hero);
    body.detail = node.detail;
    body.expandable = (node.children?.length ?? 0) > 0 || node.action.type === "expand";
    const opts = radiusOptsForNode(node);
    body.targetRadius = radiusForPriority(node.priority, opts);
    body.matched = q ? labelMatchesSearch(`${node.label} ${node.glance ?? ""}`, q) : false;
    body.dimmed = q.length > 0 && !body.matched;
  }
  assignSlots(bodies, width, height);
}

function clampSpeed(body: IBubbleBody): void {
  const speed = Math.hypot(body.vx, body.vy);
  if (speed > MAX_SPEED) {
    const s = MAX_SPEED / speed;
    body.vx *= s;
    body.vy *= s;
  }
}

function wake(body: IBubbleBody): void {
  body.asleep = false;
}

function integrateBody(
  body: IBubbleBody,
  width: number,
  height: number,
  reducedMotion: boolean,
  timeSec: number,
): void {
  body.radius += (body.targetRadius - body.radius) * RADIUS_LERP;
  body.wobble *= WOBBLE_DECAY;

  if (body.delay > 0) {
    body.delay = Math.max(0, body.delay - BUBBLE_PHYSICS_DT_SEC);
  } else if (body.appear < 1) {
    body.appear = Math.min(1, body.appear + BUBBLE_PHYSICS_DT_SEC * 2.2);
  }

  if (body.asleep) {
    body.x += (body.slotX - body.x) * 0.2;
    body.y += (body.slotY - body.y) * 0.2;
    body.vx = 0;
    body.vy = 0;
    return;
  }

  const dx = body.slotX - body.x;
  const dy = body.slotY - body.y;
  body.vx += dx * SPRING;
  body.vy += dy * SPRING;

  if (!reducedMotion) {
    const phase = timeSec * 0.7 + hashUnit(body.id) * 12;
    body.vx += Math.cos(phase) * DRIFT * (0.4 + body.priority);
    body.vy += Math.sin(phase * 1.13) * DRIFT * (0.4 + body.priority);
  }

  // Search matches get a gentle center pull
  if (body.matched) {
    body.vx += (width * 0.5 - body.x) * 0.01;
    body.vy += (height * 0.42 - body.y) * 0.01;
  }

  body.vx *= DAMPING;
  body.vy *= DAMPING;
  clampSpeed(body);
  body.x += body.vx;
  body.y += body.vy;

  const r = body.radius + EDGE_PAD;
  if (body.x < r) {
    body.x = r;
    body.vx = Math.abs(body.vx) * 0.4;
  } else if (body.x > width - r) {
    body.x = width - r;
    body.vx = -Math.abs(body.vx) * 0.4;
  }
  if (body.y < r) {
    body.y = r;
    body.vy = Math.abs(body.vy) * 0.4;
  } else if (body.y > height - r) {
    body.y = height - r;
    body.vy = -Math.abs(body.vy) * 0.4;
  }

  const distSlot = Math.hypot(body.slotX - body.x, body.slotY - body.y);
  const speed = Math.hypot(body.vx, body.vy);
  if (distSlot < SLEEP_DIST && speed < SLEEP_SPEED) {
    body.asleep = true;
    body.vx = 0;
    body.vy = 0;
    body.x = body.slotX;
    body.y = body.slotY;
  }
}

function resolveCollisions(bodies: IBubbleBody[]): void {
  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i];
    if (!a) continue;
    for (let j = i + 1; j < bodies.length; j++) {
      const b = bodies[j];
      if (!b) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 0.0001;
      const minDist = a.radius + b.radius + 2;
      if (dist >= minDist) continue;

      wake(a);
      wake(b);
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
        const impulse = closing * (0.5 + COLLISION_RESTITUTION * 0.5);
        a.vx += impulse * nx;
        a.vy += impulse * ny;
        b.vx -= impulse * nx;
        b.vy -= impulse * ny;
        const impact = Math.min(1.5, Math.abs(closing) * 0.35);
        a.wobble = Math.min(1.5, a.wobble + impact);
        b.wobble = Math.min(1.5, b.wobble + impact);
      }
    }
  }
}

function substep(world: IBubblePhysicsWorld, timeSec: number): void {
  const { width, height, bodies, reducedMotion } = world;
  for (const body of bodies) {
    integrateBody(body, width, height, reducedMotion, timeSec);
  }
  resolveCollisions(bodies);
}

/**
 * Advance the world by wall-clock `frameSec` using a fixed timestep accumulator.
 * Mutates bodies in place — callers should write DOM/GL from refs, not React state.
 */
/** True when every body is asleep and fully appeared (safe to pause RAF). */
export function isBubbleWorldSettled(world: IBubblePhysicsWorld): boolean {
  if (world.bodies.length === 0) return true;
  return world.bodies.every((b) => b.asleep && b.appear >= 1 && b.delay <= 0);
}

export function stepBubblePhysics(world: IBubblePhysicsWorld, frameSec: number): void {
  const { width, height, bodies } = world;
  if (width <= 0 || height <= 0 || bodies.length === 0) return;

  if (world.reducedMotion) {
    // Snap to slots; no drift / no multi-step chaos
    for (const body of bodies) {
      body.radius = body.targetRadius;
      body.x = body.slotX;
      body.y = body.slotY;
      body.vx = 0;
      body.vy = 0;
      body.wobble = 0;
      body.appear = 1;
      body.delay = 0;
      body.asleep = true;
    }
    resolveCollisions(bodies);
    for (const body of bodies) {
      body.x = body.slotX;
      body.y = body.slotY;
      body.vx = 0;
      body.vy = 0;
      body.asleep = true;
    }
    return;
  }

  // Pause integration while fully settled (caller may also skip RAF when tab hidden).
  if (isBubbleWorldSettled(world) && frameSec < 0.08) {
    world.accumulatorSec = 0;
    return;
  }

  world.accumulatorSec += Math.min(0.1, Math.max(0, frameSec));
  let steps = 0;
  let t = world.timeSec || performance.now() / 1000;
  while (world.accumulatorSec >= BUBBLE_PHYSICS_DT_SEC && steps < BUBBLE_PHYSICS_MAX_SUBSTEPS) {
    substep(world, t);
    world.accumulatorSec -= BUBBLE_PHYSICS_DT_SEC;
    t += BUBBLE_PHYSICS_DT_SEC;
    steps += 1;
  }
  world.timeSec = t;
}

/** Wake a body (e.g. after drag). */
export function wakeBubbleBody(body: IBubbleBody): void {
  wake(body);
}

export function createBubbleWorld(
  nodes: IBubbleNode[],
  width: number,
  height: number,
  opts: { searchQuery?: string; reducedMotion?: boolean } = {},
): IBubblePhysicsWorld {
  return {
    width,
    height,
    bodies: createBodiesFromNodes(nodes, width, height, opts.searchQuery ?? ""),
    accumulatorSec: 0,
    reducedMotion: Boolean(opts.reducedMotion),
    timeSec: 0,
  };
}
