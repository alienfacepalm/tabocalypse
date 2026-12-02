/**
 * Weighted Bubbles importance scoring (Balanced / Recent / Most used / My ranking).
 *
 * Mirrors the design-reference weights:
 *   score = manual*w_m + frequency*w_f + recency*w_r + pinned*w_p
 * Done items are scaled down; search boost still applied separately.
 */

import { applySearchBoost, clampPriority, isBubblePinned } from "./bubbles-priority";
import type { IBubbleNode, TBubbleSortMode } from "./bubbles-types";

export interface IBubbleScoreWeights {
  manual: number;
  frequency: number;
  recency: number;
  pinned: number;
}

export const BUBBLE_SORT_WEIGHTS: Record<TBubbleSortMode, IBubbleScoreWeights> = {
  balanced: { manual: 0.3, frequency: 0.25, recency: 0.25, pinned: 0.2 },
  recent: { manual: 0.15, frequency: 0.15, recency: 0.55, pinned: 0.15 },
  mostUsed: { manual: 0.15, frequency: 0.55, recency: 0.15, pinned: 0.15 },
  myRanking: { manual: 0.7, frequency: 0.1, recency: 0.1, pinned: 0.1 },
};

interface IEffectiveNode {
  node: IBubbleNode;
  ageDays: number | null;
  opens: number;
  pinned: boolean;
  done: boolean;
  order: number;
}

function effectiveSignals(node: IBubbleNode, order: number): IEffectiveNode {
  const kids = node.children ?? [];
  if (kids.length === 0) {
    return {
      node,
      ageDays: node.ageDays ?? null,
      opens: node.opens ?? 0,
      pinned: Boolean(node.pinned),
      done: Boolean(node.done),
      order,
    };
  }
  const ages = kids
    .map((k) => k.ageDays)
    .filter((a): a is number => typeof a === "number" && Number.isFinite(a));
  return {
    node,
    ageDays: node.ageDays ?? (ages.length > 0 ? Math.min(...ages) : null),
    opens: Math.max(
      node.opens ?? 0,
      kids.reduce((s, k) => s + (k.opens ?? 0), 0),
    ),
    pinned: Boolean(node.pinned) || kids.some((k) => k.pinned),
    done: kids.every((k) => Boolean(k.done)),
    order,
  };
}

function scoreLevel(
  level: IBubbleNode[],
  weights: IBubbleScoreWeights,
  pinnedIds: readonly string[],
  searchQuery: string,
  outScores: Record<string, number>,
): IBubbleNode[] {
  const eff = level.map((n, i) => effectiveSignals(n, i));
  const maxOpens = Math.max(0, ...eff.map((e) => e.opens));

  return level.map((node, index) => {
    const e = eff[index]!;
    const prior = level.length > 1 ? 1 - e.order / level.length : 1;
    const manual =
      typeof node.manualRank === "number" && Number.isFinite(node.manualRank)
        ? node.manualRank
        : prior;
    const freq = Math.max(
      maxOpens > 0 ? Math.log1p(e.opens) / Math.log1p(maxOpens) : 0,
      0.6 * prior,
    );
    const recency = e.ageDays === null ? 0.5 : Math.exp(-e.ageDays / 7);
    const pinned = e.pinned || isBubblePinned(node.id, pinnedIds);
    let p =
      weights.manual * manual +
      weights.frequency * freq +
      weights.recency * recency +
      weights.pinned * (pinned ? 1 : 0);
    if (e.done) p *= 0.35;
    if (node.hero) p = Math.max(p, 0.92);
    p = clampPriority(p);
    p = applySearchBoost(p, `${node.label} ${node.glance ?? ""}`, searchQuery);
    outScores[node.id] = p;

    const children = node.children
      ? scoreLevel(node.children, weights, pinnedIds, searchQuery, outScores)
      : undefined;

    return {
      ...node,
      pinned,
      priority: p,
      children,
    };
  });
}

/** Re-score a bubble tree for the active sort mode. Returns a new tree. */
export function scoreBubbleTree(
  roots: IBubbleNode[],
  mode: TBubbleSortMode,
  pinnedIds: readonly string[] = [],
  searchQuery = "",
): IBubbleNode[] {
  const weights = BUBBLE_SORT_WEIGHTS[mode] ?? BUBBLE_SORT_WEIGHTS.balanced;
  const scores: Record<string, number> = {};
  return scoreLevel(roots, weights, pinnedIds, searchQuery, scores);
}

export function scoreMapForTree(
  roots: IBubbleNode[],
  mode: TBubbleSortMode,
  pinnedIds: readonly string[] = [],
  searchQuery = "",
): Record<string, number> {
  const scored = scoreBubbleTree(roots, mode, pinnedIds, searchQuery);
  const out: Record<string, number> = {};
  const walk = (nodes: IBubbleNode[]) => {
    for (const n of nodes) {
      out[n.id] = n.priority;
      if (n.children) walk(n.children);
    }
  };
  walk(scored);
  return out;
}
