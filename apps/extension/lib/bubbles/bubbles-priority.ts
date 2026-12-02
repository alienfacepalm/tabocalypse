/**
 * Priority / importance scoring for Bubbles.
 *
 * ## Scoring function (documented)
 *
 * Final priority ∈ [0, 1]:
 *
 * ```
 * score = clamp(
 *   base(groupKind)
 *   + pinBoost          // +0.18 if id ∈ bubblePinnedIds
 *   + itemSignal        // todo/note/list overrides when scoring leaves
 * )
 * score = applySearchBoost(score, label, query)
 * ```
 *
 * ### Base group weights (`priorityForGroup`)
 * Weather is the hero (~0.96). Then To-do, Notes, Clock, Bookmarks, Top sites,
 * Markets/Crypto, News, Steam, Search, … descending.
 *
 * ### Item signals
 * - Todo: undone 0.78 / done 0.28
 * - Note: freshness over 14d + pinned sticky ≥ 0.88
 * - List index: earlier bookmarks/top sites → higher
 *
 * ### Manual pin
 * User-pinned bubble ids get `PIN_BOOST` so they claim inner spiral slots.
 *
 * ### Layout
 * Sorted by score desc → spiral **slots** around canvas center (index 0 = center).
 * Size scales with score via `radiusForPriority`.
 */

export const PIN_BOOST = 0.18;
const SEARCH_BOOST = 0.32;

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
    case "pluginDeck":
      return 0.48;
    case "humorBanner":
      return 0.46;
    case "tabGuilt":
      return 0.44;
    case "aiChat":
      return 0.42;
    case "speedTest":
      return 0.4;
    default:
      return 0.45;
  }
}

export function isBubblePinned(id: string, pinnedIds: readonly string[] | undefined): boolean {
  if (!pinnedIds || pinnedIds.length === 0) return false;
  return pinnedIds.includes(id);
}

export function toggleBubblePin(id: string, pinnedIds: readonly string[]): string[] {
  if (pinnedIds.includes(id)) return pinnedIds.filter((x) => x !== id);
  return [...pinnedIds, id];
}

/**
 * Compose the final score for a bubble node.
 * Pass `itemPriority` when the leaf already has a domain signal (todo/note/list).
 */
export function scoreBubblePriority(input: {
  groupKind: string;
  itemPriority?: number;
  pinned?: boolean;
  label: string;
  searchQuery?: string;
}): number {
  const base =
    input.itemPriority != null
      ? clampPriority(input.itemPriority)
      : priorityForGroup(input.groupKind);
  const withPin = clampPriority(base + (input.pinned ? PIN_BOOST : 0));
  return applySearchBoost(withPin, input.label, input.searchQuery ?? "");
}

function normalizeSearchText(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function labelMatchesSearch(label: string, query: string): boolean {
  const q = normalizeSearchText(query);
  if (!q) return false;
  const hay = normalizeSearchText(label);
  return hay.includes(q) || hay.replace(/\s+/g, "").includes(q.replace(/\s+/g, ""));
}

export function applySearchBoost(priority: number, label: string, query: string): number {
  const q = normalizeSearchText(query);
  if (!q) return clampPriority(priority);
  if (labelMatchesSearch(label, query)) {
    return clampPriority(priority + SEARCH_BOOST);
  }
  return clampPriority(priority * 0.5);
}

/**
 * Spiral priority slots: index 0 at center, then golden-angle spiral outward.
 * Higher priority should use lower indices (caller sorts desc first).
 */
export function prioritySlotForIndex(
  index: number,
  count: number,
  width: number,
  height: number,
): { x: number; y: number } {
  const cx = width * 0.5;
  const cy = height * 0.46;
  if (index <= 0 || count <= 1) {
    return { x: cx, y: cy };
  }
  const golden = Math.PI * (3 - Math.sqrt(5));
  const maxR = Math.min(width, height) * 0.36;
  const t = index / Math.max(1, count - 1);
  const radius = Math.sqrt(t) * maxR + 28;
  const angle = index * golden;
  const x = cx + Math.cos(angle) * radius;
  const y = cy + Math.sin(angle) * radius * 0.82;
  const margin = 48;
  return {
    x: Math.min(width - margin, Math.max(margin, x)),
    y: Math.min(height - margin, Math.max(margin, y)),
  };
}

/** @deprecated Use prioritySlotForIndex after sorting — kept for callers. */
export function attractionPointForPriority(
  priority: number,
  width: number,
  height: number,
): { x: number; y: number } {
  // Approximate single-point attractor for legacy tests: high priority → center.
  const p = clampPriority(priority);
  const slotIndex = Math.round((1 - p) * 8);
  return prioritySlotForIndex(slotIndex, 9, width, height);
}

/** Pixel radius from priority (and optional child-count bump for groups). */
export function radiusForPriority(
  priority: number,
  opts: { childCount?: number; minPx?: number; maxPx?: number } = {},
): number {
  const minPx = opts.minPx ?? 40;
  const maxPx = opts.maxPx ?? 108;
  const childBump = Math.min(14, (opts.childCount ?? 0) * 2);
  return minPx + clampPriority(priority) * (maxPx - minPx) + childBump;
}
