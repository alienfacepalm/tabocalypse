import { describe, expect, it } from "vitest";
import { createBubbleWorld, stepBubblePhysics, syncBodyTargets } from "./bubbles-physics";
import type { IBubbleNode } from "./bubbles-types";

const SAMPLE: IBubbleNode[] = [
  {
    id: "a",
    label: "Alpha",
    kind: "group",
    priority: 0.9,
    action: { type: "expand" },
    accentIndex: 0,
    children: [
      {
        id: "a1",
        label: "Child",
        kind: "todo",
        priority: 0.5,
        action: { type: "openRecords" },
        accentIndex: 0,
        records: [{ id: "r1", kind: "todo", title: "Child", done: false }],
      },
    ],
  },
  {
    id: "b",
    label: "Beta",
    kind: "widget",
    priority: 0.3,
    action: { type: "openRecords" },
    accentIndex: 1,
    records: [{ id: "r2", kind: "widget", title: "Beta" }],
  },
];

describe("bubbles-physics", () => {
  it("creates bodies with radii and keeps them inside the world after steps", () => {
    const world = createBubbleWorld(SAMPLE, 800, 600);
    expect(world.bodies).toHaveLength(2);
    for (let i = 0; i < 90; i++) stepBubblePhysics(world, 1);
    for (const body of world.bodies) {
      expect(body.x).toBeGreaterThanOrEqual(body.radius - 0.5);
      expect(body.x).toBeLessThanOrEqual(800 - body.radius + 0.5);
      expect(body.y).toBeGreaterThanOrEqual(body.radius - 0.5);
      expect(body.y).toBeLessThanOrEqual(600 - body.radius + 0.5);
      expect(body.radius).toBeGreaterThan(0);
    }
  });

  it("animates target radius when priority changes", () => {
    const world = createBubbleWorld(SAMPLE, 800, 600);
    const next = SAMPLE.map((n) =>
      n.id === "a" ? { ...n, priority: 0.1, children: n.children } : n,
    );
    syncBodyTargets(world.bodies, next, 800, 600);
    const before = world.bodies[0]!.radius;
    const target = world.bodies[0]!.targetRadius;
    expect(target).toBeLessThan(before);
    for (let i = 0; i < 40; i++) stepBubblePhysics(world, 1);
    expect(world.bodies[0]!.radius).toBeLessThan(before);
  });
});
