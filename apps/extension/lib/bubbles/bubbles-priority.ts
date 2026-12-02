/**
 * Priority / importance scoring for Bubbles.
 *
 * Prototype signals (no dedicated user ranking store yet):
 * - Group base weights (widget category importance)
 * - Todo: undone > done
 * - Note: pinned panel + recency
 * - Bookmark / top-site list index (earlier = higher)
 * - Search query match boost
 */

const SEARCH_BOOST = 0.35;

export function clampPriority(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

/** Rank index 0 is most important; `count` is list length. */
export function priorityFromListIndex(index: number, count: number): number {
  if (count <= 1) return 0.72;
  const t = 1 - index / Math.max(1, count - 1);
  return clampPriority(0.35 + t * 0.55);
}

export function priorityForTodo(done: boolean): number {
  return done ? 0.28 : 0.78;
}

export function priorityForNote(input: {
  pinned: boolean;
  updatedAt: number;
  nowMs: number;
}): number {
  const ageMs = Math.max(0, input.nowMs - input.updatedAt);
  const dayMs = 86_400_000;
  const freshness = clampPriority(1 - ageMs / (14 * dayMs));
  const base = 0.32 + freshness * 0.4;
  return clampPriority(input.pinned ? Math.max(base, 0.88) : base);
}

/** Base importance for a top-level group / widget bubble. */
export function priorityForGroup(kind: string): number {
  switch (kind) {
    case "weather":
      // Owner: weather is a big one — largest / most central by default.
      return 0.96;
    case "todo":
      return 0.84;
    case "notes":
      return 0.78;
    case "clock":
      return 0.74;
    case "bookmarks":
      return 0.7;
    case "topSites":
      return 0.66;
    case "crypto":
      return 0.62;
    case "balancedNews":
      return 0.58;
    case "steamCharts":
      return 0.54;
    case "search":
      return 0.5;
    case "humorBanner":
      return 0.46;
    case "tabGuilt":
      return 0.44;
    case "aiChat":
      return 0.42;
    case "speedTest":
      return 0.4;
    case "pluginDeck":
      return 0.48;
    default:
      return 0.45;
  }
}

function normalizeSearchText(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function applySearchBoost(priority: number, label: string, query: string): number {
  const q = normalizeSearchText(query);
  if (!q) return clampPriority(priority);
  const hay = normalizeSearchText(label);
  // Compact form so "todo" matches "To-do".
  if (hay.includes(q) || hay.replace(/\s+/g, "").includes(q.replace(/\s+/g, ""))) {
    return clampPriority(priority + SEARCH_BOOST);
  }
  return clampPriority(priority * 0.55);
}

/**
 * Map priority to a soft attraction point inside the world.
 * Higher priority → nearer the horizontal center and upper third.
 */
export function attractionPointForPriority(
  priority: number,
  width: number,
  height: number,
): { x: number; y: number } {
  const p = clampPriority(priority);
  const marginX = width * 0.12;
  const centerX = width / 2;
  // Low priority drifts toward the sides; high stays near center.
  const sideSpread = (1 - p) * (width * 0.32);
  const x = centerX + (p < 0.5 ? -sideSpread : sideSpread * 0.15);
  const topY = height * 0.22;
  const bottomY = height * 0.72;
  const y = bottomY + (topY - bottomY) * p;
  return {
    x: Math.min(width - marginX, Math.max(marginX, x)),
    y: Math.min(height * 0.85, Math.max(height * 0.12, y)),
  };
}

/** Pixel radius from priority (and optional child-count bump for groups). */
export function radiusForPriority(
  priority: number,
  opts: { childCount?: number; minPx?: number; maxPx?: number } = {},
): number {
  const minPx = opts.minPx ?? 36;
  const maxPx = opts.maxPx ?? 96;
  const childBump = Math.min(18, (opts.childCount ?? 0) * 2.5);
  return minPx + clampPriority(priority) * (maxPx - minPx) + childBump;
}
