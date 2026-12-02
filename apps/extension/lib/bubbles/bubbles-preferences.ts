/** Coerce Bubbles layout prefs (sort mode, manual ranks). */

import {
  BUBBLE_SORT_MODES,
  type TBubbleSortMode,
} from "./bubbles-types";

export function coerceBubbleSortMode(
  raw: unknown,
  fallback: TBubbleSortMode = "balanced",
): TBubbleSortMode {
  if (typeof raw !== "string") return fallback;
  return (BUBBLE_SORT_MODES as readonly string[]).includes(raw)
    ? (raw as TBubbleSortMode)
    : fallback;
}

/** Keep at most 128 finite ranks in [0, 1]. */
export function coerceBubbleManualRanks(
  raw: unknown,
  fallback: Record<string, number> = {},
): Record<string, number> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ...fallback };
  }
  const out: Record<string, number> = {};
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof id !== "string" || !id.trim()) continue;
    if (typeof value !== "number" || !Number.isFinite(value)) continue;
    out[id.trim()] = Math.min(1, Math.max(0, value));
    if (Object.keys(out).length >= 128) break;
  }
  return out;
}

export function nudgeBubbleManualRank(current: number | null | undefined, delta: number): number {
  const base = typeof current === "number" && Number.isFinite(current) ? current : 0.5;
  const next = base + (Number.isFinite(delta) ? delta : 0);
  return Math.min(1, Math.max(0, next));
}
