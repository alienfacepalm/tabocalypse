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

export type TBubbleSortMode = "balanced" | "recent" | "mostUsed" | "myRanking";

export const BUBBLE_SORT_MODES = ["balanced", "recent", "mostUsed", "myRanking"] as const;

export const BUBBLE_SORT_MODE_LABELS: Record<TBubbleSortMode, string> = {
  balanced: "Balanced",
  recent: "Recent",
  mostUsed: "Most used",
  myRanking: "My ranking",
};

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

export interface IBubbleWeatherHourlyCell {
  label: string;
  tempLabel: string;
  weatherCode: number;
}

export interface IBubbleWeatherNowDetail {
  kind: "weatherNow";
  tempLabel: string;
  summary: string;
  feelsLabel?: string;
  hiLabel?: string;
  loLabel?: string;
  windLabel?: string;
  humidityLabel?: string;
  weatherCode: number;
  hourly?: IBubbleWeatherHourlyCell[];
}

export interface IBubbleWeatherDaysDetail {
  kind: "weatherDays";
  days: {
    label: string;
    weatherCode: number;
    hi: number;
    lo: number;
    hiLabel: string;
    loLabel: string;
  }[];
}

export type TBubbleRecordDetail =
  | IBubbleWeatherNowDetail
  | IBubbleWeatherDaysDetail
  | { kind: "generic" };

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
  /** Short secondary line under the label (orb face / search). */
  glance?: string;
  /** Soap-film hue in degrees (Canvas2D / GL tint). */
  hue?: number;
  /** Weather (and similar) hero orbs claim the center slot. */
  hero?: boolean;
  /** User “My ranking” override in [0, 1]; null means derive from order. */
  manualRank?: number | null;
  /** Approximate open / use count for frequency scoring. */
  opens?: number;
  /** Days since last use/edit; null when unknown. */
  ageDays?: number | null;
  /** Completed to-dos shrink in importance. */
  done?: boolean;
  /** Rich detail payload for the frosted records card. */
  detail?: TBubbleRecordDetail;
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
  glance?: string;
  hue?: number;
  hero?: boolean;
  detail?: TBubbleRecordDetail;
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
  /** Wobble axis angle (radians). */
  wobbleAngle?: number;
  /** Staggered entrance progress 0–1. */
  appear?: number;
  /** Seconds before appear starts. */
  delay?: number;
  /** Stable per-body phase for idle drift / film rotation. */
  phase?: number;
}

export interface IBubblePhysicsWorld {
  width: number;
  height: number;
  bodies: IBubbleBody[];
  /** Accumulator for fixed timestep (seconds). */
  accumulatorSec: number;
  reducedMotion: boolean;
  /** Sim time used for drift phases. */
  timeSec?: number;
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
  parentLabel?: string;
  hue?: number;
  detail?: TBubbleRecordDetail;
}

export type TNewTabLayout = "hud" | "bubbles";

export const NEW_TAB_LAYOUTS = ["hud", "bubbles"] as const;

export const NEW_TAB_LAYOUT_LABELS: Record<TNewTabLayout, string> = {
  hud: "Classic HUD",
  bubbles: "Bubbles",
};

/** Fixed physics step (seconds). */
export const BUBBLE_PHYSICS_DT_SEC = 1 / 60;
export const BUBBLE_PHYSICS_MAX_SUBSTEPS = 5;

/** Default hue palette aligned with the Bubbles design reference. */
export const BUBBLE_WIDGET_HUES: Record<string, number> = {
  weather: 200,
  search: 215,
  clock: 235,
  notes: 42,
  todo: 145,
  topSites: 265,
  bookmarks: 300,
  crypto: 165,
  balancedNews: 22,
  steamCharts: 210,
  tabGuilt: 335,
  speedTest: 185,
  aiChat: 280,
  humorBanner: 55,
  pluginDeck: 95,
};
