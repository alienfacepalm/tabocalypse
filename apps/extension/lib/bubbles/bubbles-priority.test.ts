import { describe, expect, it } from "vitest";
import {
  applySearchBoost,
  isBubblePinned,
  priorityForGroup,
  prioritySlotForIndex,
  scoreBubblePriority,
  toggleBubblePin,
} from "./bubbles-priority";

describe("bubbles-priority", () => {
  it("scores weather above todo and applies pin boost", () => {
    expect(priorityForGroup("weather")).toBeGreaterThan(priorityForGroup("todo"));
    const base = scoreBubblePriority({ groupKind: "todo", label: "To-do" });
    const pinned = scoreBubblePriority({ groupKind: "todo", label: "To-do", pinned: true });
    expect(pinned).toBeGreaterThan(base);
  });

  it("boosts search matches and demotes misses", () => {
    const hit = applySearchBoost(0.5, "To-do list", "todo");
    const miss = applySearchBoost(0.5, "Weather", "todo");
    expect(hit).toBeGreaterThan(0.5);
    expect(miss).toBeLessThan(0.5);
  });

  it("toggles pin ids", () => {
    expect(toggleBubblePin("a", [])).toEqual(["a"]);
    expect(toggleBubblePin("a", ["a"])).toEqual([]);
    expect(isBubblePinned("a", ["a", "b"])).toBe(true);
  });

  it("places index 0 at center of the spiral", () => {
    const c = prioritySlotForIndex(0, 5, 1000, 800);
    expect(c.x).toBeCloseTo(500, 0);
    expect(c.y).toBeCloseTo(800 * 0.46, 0);
    const outer = prioritySlotForIndex(4, 5, 1000, 800);
    expect(Math.hypot(outer.x - c.x, outer.y - c.y)).toBeGreaterThan(40);
  });
});
