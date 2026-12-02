import { describe, expect, it } from "vitest";
import { createBubbleWorld, stepBubblePhysics } from "./bubbles-physics";
import type { IBubbleNode } from "./bubbles-types";

const nodes: IBubbleNode[] = [
  {
    id: "a",
    label: "Weather",
    kind: "widget",
    priority: 0.96,
    action: { type: "openRecords" },
    accentIndex: 0,
  },
  {
    id: "b",
    label: "To-do",
    kind: "group",
    priority: 0.84,
    action: { type: "expand" },
    accentIndex: 1,
    children: [],
  },
  {
    id: "c",
    label: "Notes",
    kind: "group",
    priority: 0.5,
    action: { type: "expand" },
    accentIndex: 2,
    children: [],
  },
];

describe("bubbles-physics", () => {
  it("assigns center slot to the highest-priority body", () => {
    const world = createBubbleWorld(nodes, 800, 600);
    const weather = world.bodies.find((b) => b.id === "a");
    expect(weather).toBeTruthy();
    expect(Math.abs(weather!.slotX - 400)).toBeLessThan(8);
    expect(Math.abs(weather!.slotY - 600 * 0.46)).toBeLessThan(8);
  });

  it("settles near slots without overlap after many fixed steps", () => {
    const world = createBubbleWorld(nodes, 900, 700, { reducedMotion: false });
    for (let i = 0; i < 240; i++) {
      stepBubblePhysics(world, 1 / 60);
    }
    for (const body of world.bodies) {
      expect(Math.hypot(body.x - body.slotX, body.y - body.slotY)).toBeLessThan(24);
    }
    for (let i = 0; i < world.bodies.length; i++) {
      for (let j = i + 1; j < world.bodies.length; j++) {
        const a = world.bodies[i]!;
        const b = world.bodies[j]!;
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        expect(dist + 0.5).toBeGreaterThanOrEqual(a.radius + b.radius);
      }
    }
  });

  it("snaps under reduced motion", () => {
    const world = createBubbleWorld(nodes, 800, 600, { reducedMotion: true });
    stepBubblePhysics(world, 1 / 60);
    for (const body of world.bodies) {
      expect(Math.hypot(body.x - body.slotX, body.y - body.slotY)).toBeLessThan(40);
      expect(body.asleep).toBe(true);
    }
  });
});
