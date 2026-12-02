/** Bubbles layout — declarative bubble tree and runtime body state. */

export type TBubbleKind = "group" | "link" | "todo" | "note" | "widget" | "mock";

export type TBubbleRecordKind = "link" | "todo" | "note" | "widget" | "mock" | "weather";

export type TBubbleAction =
  | { type: "none" }
  | { type: "openUrl"; url: string }
  | { type: "expand" }
  | { type: "focusTodo"; todoId: string }
  | { type: "focusNote"; noteId: string }
  | { type: "openRecords" };

/** One row inside a leaf bubble’s frosted records panel. */
export interface IBubbleRecord {
  id: string;
  kind: TBubbleRecordKind;
  title: string;
  /** Secondary line (URL host, note excerpt, forecast high/low, …). */
  subtitle?: string;
  url?: string;
  faviconUrl?: string;
  done?: boolean;
  body?: string;
  /** Open-Meteo weather code for weather rows / orb surface. */
  weatherCode?: number;
}

/** Glanceable content painted on the orb face (Weather, Clock, …). */
export type TBubbleSurface =
  | {
      type: "weather";
      code: number;
      temperatureLabel: string;
      summary: string;
    }
  | {
      type: "text";
      primary: string;
      secondary?: string;
    };

/** Static node in the Bubbles content tree (built from settings + browser APIs). */
export interface IBubbleNode {
  id: string;
  label: string;
  kind: TBubbleKind;
  /** 0–1 importance before search boosts; higher → larger + closer to center. */
  priority: number;
  action: TBubbleAction;
  children?: IBubbleNode[];
  /** Accent hint index for styling (modulo palette). */
  accentIndex: number;
  /** Leaf detail rows shown when the orb morphs into the records panel. */
  records?: IBubbleRecord[];
  /** Optional on-orb glanceable content. */
  surface?: TBubbleSurface;
  /** Manual pin from settings (`bubblePinnedIds`). */
  pinned?: boolean;
}

/** Physics body synced to a visible bubble. */
export interface IBubbleBody {
  id: string;
  label: string;
  kind: TBubbleKind;
  priority: number;
  action: TBubbleAction;
  accentIndex: number;
  /** True when this body has expandable children. */
  expandable: boolean;
  records: IBubbleRecord[];
  surface?: TBubbleSurface;
  pinned: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  targetRadius: number;
  /** Priority slot home (center = highest priority). */
  slotX: number;
  slotY: number;
  /** Resting — skip heavy forces until disturbed. */
  asleep: boolean;
  /** Search match highlight. */
  matched: boolean;
  /** Non-match dim for search. */
  dimmed: boolean;
  /** Collision wobble amplitude for the GL shader (decays). */
  wobble: number;
}

export interface IBubblePhysicsWorld {
  width: number;
  height: number;
  bodies: IBubbleBody[];
  /** Accumulator for fixed timestep (seconds). */
  accumulatorSec: number;
  reducedMotion: boolean;
}

/** Origin rect for the orb → panel morph animation (canvas-local px). */
export interface IBubbleMorphOrigin {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface IBubbleRecordsPanelState {
  nodeId: string;
  label: string;
  kind: TBubbleKind;
  accentIndex: number;
  records: IBubbleRecord[];
  origin: IBubbleMorphOrigin;
  pinned: boolean;
}

export type TNewTabLayout = "hud" | "bubbles";

export const NEW_TAB_LAYOUTS = ["hud", "bubbles"] as const;

export const NEW_TAB_LAYOUT_LABELS: Record<TNewTabLayout, string> = {
  hud: "Classic HUD",
  bubbles: "Bubbles (prototype)",
};

/** Fixed physics step (seconds). */
export const BUBBLE_PHYSICS_DT_SEC = 1 / 60;
export const BUBBLE_PHYSICS_MAX_SUBSTEPS = 5;
