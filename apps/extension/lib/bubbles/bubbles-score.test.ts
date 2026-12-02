import { describe, expect, it } from "vitest";
import { scoreBubbleTree } from "./bubbles-score";
import type { IBubbleNode } from "./bubbles-types";

function node(partial: Partial<IBubbleNode> & Pick<IBubbleNode, "id" | "label">): IBubbleNode {
  return {
    kind: "widget",
    priority: 0.5,
    action: { type: "openRecords" },
    accentIndex: 0,
    ...partial,
  };
}

describe("scoreBubbleTree", () => {
  it("puts weather hero above a quiet plugin in Balanced mode", () => {
    const roots = scoreBubbleTree(
      [
        node({ id: "weather", label: "Weather", hero: true, opens: 40, ageDays: 0 }),
        node({ id: "plugins", label: "Plugins", opens: 1, ageDays: 30 }),
      ],
      "balanced",
    );
    expect(roots[0]?.id).toBe("weather");
    expect(roots[0]!.priority).toBeGreaterThan(roots[1]!.priority);
  });

  it("Most used favors high opens", () => {
    const roots = scoreBubbleTree(
      [
        node({ id: "a", label: "A", opens: 2, ageDays: 0, manualRank: 0.9 }),
        node({ id: "b", label: "B", opens: 40, ageDays: 10, manualRank: 0.2 }),
      ],
      "mostUsed",
    );
    const byId = Object.fromEntries(roots.map((r) => [r.id, r.priority]));
    expect(byId.b).toBeGreaterThan(byId.a);
  });

  it("My ranking favors manualRank", () => {
    const roots = scoreBubbleTree(
      [
        node({ id: "a", label: "A", opens: 40, ageDays: 0, manualRank: 0.2 }),
        node({ id: "b", label: "B", opens: 2, ageDays: 20, manualRank: 0.95 }),
      ],
      "myRanking",
    );
    const byId = Object.fromEntries(roots.map((r) => [r.id, r.priority]));
    expect(byId.b).toBeGreaterThan(byId.a);
  });

  it("pins boost score", () => {
    const unpinned = scoreBubbleTree(
      [node({ id: "notes", label: "Notes", opens: 5, ageDays: 1 })],
      "balanced",
      [],
    );
    const pinned = scoreBubbleTree(
      [node({ id: "notes", label: "Notes", opens: 5, ageDays: 1 })],
      "balanced",
      ["notes"],
    );
    expect(pinned[0]!.priority).toBeGreaterThan(unpinned[0]!.priority);
  });

  it("search boost lifts matching labels", () => {
    const roots = scoreBubbleTree(
      [
        node({ id: "weather", label: "Weather", glance: "Rain", opens: 1, ageDays: 1 }),
        node({ id: "notes", label: "Notes", glance: "5 notes", opens: 1, ageDays: 1 }),
      ],
      "balanced",
      [],
      "rain",
    );
    expect(roots.find((r) => r.id === "weather")!.priority).toBeGreaterThan(
      roots.find((r) => r.id === "notes")!.priority,
    );
  });
});
