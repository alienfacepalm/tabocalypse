import { describe, expect, it } from "vitest";
import {
  applySearchBoost,
  attractionPointForPriority,
  clampPriority,
  priorityForGroup,
  priorityForNote,
  priorityForTodo,
  priorityFromListIndex,
  radiusForPriority,
} from "./bubbles-priority";

describe("bubbles-priority", () => {
  it("clamps non-finite and out-of-range values", () => {
    expect(clampPriority(Number.NaN)).toBe(0);
    expect(clampPriority(-1)).toBe(0);
    expect(clampPriority(2)).toBe(1);
    expect(clampPriority(0.4)).toBe(0.4);
  });

  it("ranks list indices with earlier items higher", () => {
    expect(priorityFromListIndex(0, 5)).toBeGreaterThan(priorityFromListIndex(4, 5));
  });

  it("prefers undone todos and pinned/recent notes", () => {
    expect(priorityForTodo(false)).toBeGreaterThan(priorityForTodo(true));
    const now = 1_700_000_000_000;
    const pinned = priorityForNote({ pinned: true, updatedAt: now - 1000, nowMs: now });
    const stale = priorityForNote({
      pinned: false,
      updatedAt: now - 30 * 86_400_000,
      nowMs: now,
    });
    expect(pinned).toBeGreaterThan(stale);
  });

  it("boosts search matches and pulls high priority toward the upper center", () => {
    expect(applySearchBoost(0.5, "To-do list", "todo")).toBeGreaterThan(0.5);
    expect(applySearchBoost(0.5, "Weather", "zzz")).toBeLessThan(0.5);
    const high = attractionPointForPriority(0.95, 1000, 800);
    const low = attractionPointForPriority(0.1, 1000, 800);
    expect(high.y).toBeLessThan(low.y);
    expect(Math.abs(high.x - 500)).toBeLessThan(Math.abs(low.x - 500) + 1);
    expect(radiusForPriority(0.9)).toBeGreaterThan(radiusForPriority(0.2));
  });

  it("assigns known group bases with weather as the hero", () => {
    expect(priorityForGroup("weather")).toBeGreaterThan(priorityForGroup("todo"));
    expect(priorityForGroup("todo")).toBeGreaterThan(priorityForGroup("steamCharts"));
  });
});
