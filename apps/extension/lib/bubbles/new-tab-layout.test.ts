import { describe, expect, it } from "vitest";
import { coerceNewTabLayout } from "./new-tab-layout";

describe("coerceNewTabLayout", () => {
  it("accepts hud and bubbles", () => {
    expect(coerceNewTabLayout("hud")).toBe("hud");
    expect(coerceNewTabLayout("bubbles")).toBe("bubbles");
  });

  it("falls back for unknown values", () => {
    expect(coerceNewTabLayout("matrix", "hud")).toBe("hud");
    expect(coerceNewTabLayout(undefined, "bubbles")).toBe("bubbles");
  });
});
