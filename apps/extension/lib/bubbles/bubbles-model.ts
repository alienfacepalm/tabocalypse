/**
 * Build the Bubbles content tree from Tabocalypse settings, live widget data,
 * and optional browser APIs. Every enabled widget becomes a bubble.
 */

import { faviconUrl } from "../favicon-url";
import type { IImportedPlugin } from "@tabocalypse/plugin-sdk";
import type { ICryptoWatchlistEntry } from "../crypto/crypto-watchlist";
import {
  WIDGET_LABELS,
  type INote,
  type INotePanel,
  type ITodoItem,
  type TWidgetKey,
} from "../settings";
import { formatTemperatureValue } from "../weather/format-weather-temperature";
import type { IWeatherForecast } from "../weather/fetch-weather";
import type { TWeatherTemperatureUnit } from "../weather/weather-units";
import {
  applySearchBoost,
  isBubblePinned,
  PIN_BOOST,
  priorityForGroup,
  priorityForNote,
  priorityForTodo,
  priorityFromListIndex,
} from "./bubbles-priority";
import {
  buildWeatherDaysDetail,
  buildWeatherNowDetail,
} from "./bubbles-records-detail";
import { scoreBubbleTree } from "./bubbles-score";
import {
  BUBBLE_WIDGET_HUES,
  type IBubbleNode,
  type IBubbleRecord,
  type TBubbleSortMode,
} from "./bubbles-types";

export interface IBubblesLiveWeather {
  forecast: IWeatherForecast;
  temperatureUnit: TWeatherTemperatureUnit;
  locale?: string;
  stale?: boolean;
}

export interface IBubblesModelInput {
  widgets: Record<TWidgetKey, boolean>;
  todos: ITodoItem[];
  notes: INote[];
  notePanels: INotePanel[];
  bookmarks?: { id: string; title?: string; url?: string }[];
  topSites?: { title?: string; url?: string }[];
  cryptoWatchlist?: ICryptoWatchlistEntry[];
  searchEngine?: string;
  steamChartsBoardMode?: string;
  balancedNewsCategory?: string;
  humorEnabled?: boolean;
  humorIntensity?: string;
  importedPlugins?: IImportedPlugin[];
  tabCount?: number | null;
  clockLabel?: string;
  weather?: IBubblesLiveWeather | null;
  /** Manual pin ids from settings (`bubblePinnedIds`). */
  bubblePinnedIds?: string[];
  bubbleSortMode?: TBubbleSortMode;
  bubbleManualRanks?: Record<string, number>;
  /** When true, omit mock bookmark/top-site children even if APIs are empty. */
  preferEmptyOverMock?: boolean;
  searchQuery?: string;
  nowMs?: number;
}

const MOCK_BOOKMARKS: { id: string; title: string; url: string }[] = [
  { id: "mock-bm-1", title: "AlienFacepalm", url: "https://alienfacepalm.com" },
  { id: "mock-bm-2", title: "MDN Web Docs", url: "https://developer.mozilla.org" },
  { id: "mock-bm-3", title: "GitHub", url: "https://github.com" },
  { id: "mock-bm-4", title: "Wikipedia", url: "https://wikipedia.org" },
];

const MOCK_TOP_SITES: { title: string; url: string }[] = [
  { title: "DuckDuckGo", url: "https://duckduckgo.com" },
  { title: "Hacker News", url: "https://news.ycombinator.com" },
  { title: "Reddit", url: "https://www.reddit.com" },
];

const ALL_WIDGET_KEYS = Object.keys(WIDGET_LABELS) as TWidgetKey[];

const DAY_MS = 86_400_000;

function widgetHue(storageKey: string, fallback: number): number {
  return BUBBLE_WIDGET_HUES[storageKey] ?? fallback;
}

function applyManualRanks(nodes: IBubbleNode[], ranks: Record<string, number> | undefined): IBubbleNode[] {
  if (!ranks || Object.keys(ranks).length === 0) {
    return nodes.map((n) => ({
      ...n,
      children: n.children ? applyManualRanks(n.children, ranks) : undefined,
    }));
  }
  return nodes.map((node) => {
    const manual = ranks[node.id];
    return {
      ...node,
      manualRank: manual != null ? manual : node.manualRank,
      children: node.children ? applyManualRanks(node.children, ranks) : undefined,
    };
  });
}

function pinnedNoteIds(notePanels: INotePanel[]): Set<string> {
  const out = new Set<string>();
  for (const panel of notePanels) {
    if (panel.pinned) out.add(panel.noteId);
  }
  return out;
}

function linkRecord(input: {
  id: string;
  title?: string;
  url?: string;
  mock?: boolean;
}): IBubbleRecord {
  const title = (input.title || input.url || "Link").trim();
  return {
    id: input.id,
    kind: input.mock ? "mock" : "link",
    title,
    subtitle: input.url,
    url: input.url,
    faviconUrl: input.url ? faviconUrl(input.url) : undefined,
  };
}

function boostTree(nodes: IBubbleNode[], query: string): IBubbleNode[] {
  return nodes.map((node) => {
    const children = node.children ? boostTree(node.children, query) : undefined;
    const childBoost =
      children && children.length > 0 ? Math.max(...children.map((c) => c.priority)) * 0.15 : 0;
    return {
      ...node,
      priority: applySearchBoost(node.priority + childBoost, node.label, query),
      children,
    };
  });
}

function buildTodoBubble(todos: ITodoItem[], accentIndex: number): IBubbleNode {
  const hue = widgetHue("todo", accentIndex * 17);
  const children: IBubbleNode[] = todos.slice(0, 12).map((todo, index) => {
    const title = todo.text.trim() || "Untitled to-do";
    const record: IBubbleRecord = {
      id: todo.id,
      kind: "todo",
      title,
      subtitle: todo.done ? "Completed" : "Open",
      done: todo.done,
    };
    return {
      id: `todo:${todo.id}`,
      label: title,
      kind: "todo" as const,
      priority: priorityForTodo(todo.done) * (1 - index * 0.02),
      action: { type: "openRecords" as const },
      accentIndex,
      hue,
      opens: todo.done ? 0 : Math.max(1, 6 - index),
      done: todo.done,
      glance: todo.done ? "Done" : "Open",
      records: [record],
    };
  });
  const openCount = todos.filter((t) => !t.done).length;
  const nextOpen = todos.find((t) => !t.done);
  const nextLabel = nextOpen?.text.trim().slice(0, 22) || null;
  return {
    id: "group:todo",
    label: WIDGET_LABELS.todo,
    kind: "group",
    priority: priorityForGroup("todo"),
    action: { type: "expand" },
    accentIndex,
    hue,
    glance: `${openCount} open`,
    children,
    records: children.flatMap((c) => c.records ?? []),
    surface: {
      type: "text",
      primary: nextLabel || String(openCount),
      secondary: nextLabel ? `${openCount} open` : openCount === 1 ? "open" : "open",
    },
  };
}

function buildNotesBubble(
  notes: INote[],
  notePanels: INotePanel[],
  nowMs: number,
  accentIndex: number,
): IBubbleNode {
  const pinned = pinnedNoteIds(notePanels);
  const hue = widgetHue("notes", accentIndex * 17);
  const sorted = [...notes].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 12);
  const children: IBubbleNode[] = sorted.map((note) => {
    const title = note.text.trim().split(/\s+/).slice(0, 6).join(" ") || "Empty note";
    const ageDays = Math.max(0, (nowMs - note.updatedAt) / DAY_MS);
    const record: IBubbleRecord = {
      id: note.id,
      kind: "note",
      title,
      subtitle: pinned.has(note.id) ? "Pinned sticky" : "Note",
      body: note.text,
    };
    return {
      id: `note:${note.id}`,
      label: title,
      kind: "note" as const,
      priority: priorityForNote({
        pinned: pinned.has(note.id),
        updatedAt: note.updatedAt,
        nowMs,
      }),
      action: { type: "openRecords" as const },
      accentIndex,
      hue,
      ageDays,
      opens: pinned.has(note.id) ? 8 : Math.max(1, Math.round(14 - ageDays)),
      pinned: pinned.has(note.id),
      records: [record],
    };
  });
  return {
    id: "group:notes",
    label: WIDGET_LABELS.notes,
    kind: "group",
    priority: priorityForGroup("notes"),
    action: { type: "expand" },
    accentIndex,
    hue,
    glance: notes.length === 1 ? "1 note" : `${notes.length} notes`,
    children,
    records: children.flatMap((c) => c.records ?? []),
    surface: {
      type: "text",
      primary: String(notes.length),
      secondary: notes.length === 1 ? "note" : "notes",
    },
  };
}

function buildLinkGroup(input: {
  id: string;
  label: string;
  groupKind: string;
  items: { id: string; title?: string; url?: string }[];
  mock: boolean;
  accentIndex: number;
  hue: number;
  topSites?: boolean;
}): IBubbleNode {
  const children: IBubbleNode[] = input.items.slice(0, 14).map((item, index) => {
    const record = linkRecord({ ...item, mock: input.mock });
    const opens = input.topSites
      ? Math.max(1, input.items.length - index)
      : Math.max(1, Math.round((index + 1) * 2));
    return {
      id: `${input.id}:${item.id}`,
      label: record.title,
      kind: (input.mock ? "mock" : "link") as IBubbleNode["kind"],
      priority: priorityFromListIndex(index, input.items.length),
      action: { type: "openRecords" as const },
      accentIndex: input.accentIndex,
      hue: input.hue,
      opens,
      ageDays: input.topSites ? null : index * 3 + 2,
      glance: input.topSites ? `#${index + 1}` : undefined,
      records: [record],
    };
  });
  return {
    id: input.id,
    label: input.label + (input.mock ? " (demo)" : ""),
    kind: "group",
    priority: priorityForGroup(input.groupKind),
    action: { type: "expand" },
    accentIndex: input.accentIndex,
    hue: input.hue,
    glance: input.topSites
      ? `${children.length} sites`
      : `${children.length} saved`,
    children,
    records: children.flatMap((c) => c.records ?? []),
    surface: {
      type: "text",
      primary: String(children.length),
      secondary: "links",
    },
  };
}

function buildWeatherBubble(
  weather: IBubblesLiveWeather | null | undefined,
  accentIndex: number,
): IBubbleNode {
  const hue = widgetHue("weather", accentIndex * 17);
  let parentSurface: IBubbleNode["surface"] = {
    type: "text",
    primary: "…",
    secondary: "loading",
  };
  let glance = "Loading";

  const nowRecords: IBubbleRecord[] = [];
  const dayRecords: IBubbleRecord[] = [];

  if (weather?.forecast) {
    const { forecast, temperatureUnit, locale, stale } = weather;
    const temp = formatTemperatureValue(forecast.current.temperature, temperatureUnit, locale);
    glance = forecast.current.summary;
    parentSurface = {
      type: "weather",
      code: forecast.current.code,
      temperatureLabel: temp,
      summary: forecast.current.summary,
    };
    nowRecords.push({
      id: "weather:now",
      kind: "weather",
      title: "Right now",
      subtitle: [
        `${temp} · ${forecast.current.summary}`,
        forecast.current.feelsLike != null
          ? `Feels ${formatTemperatureValue(forecast.current.feelsLike, temperatureUnit, locale)}`
          : null,
        forecast.current.relativeHumidityPercent != null
          ? `${Math.round(forecast.current.relativeHumidityPercent)}% humidity`
          : null,
        forecast.current.windSpeed != null
          ? `Wind ${Math.round(forecast.current.windSpeed)}`
          : null,
        stale ? "Saved / not live" : null,
      ]
        .filter(Boolean)
        .join(" · "),
      weatherCode: forecast.current.code,
    });
    for (const day of forecast.daily.slice(0, 10)) {
      const high = formatTemperatureValue(day.high, temperatureUnit, locale);
      const low = formatTemperatureValue(day.low, temperatureUnit, locale);
      dayRecords.push({
        id: `weather:day:${day.date}`,
        kind: "weather",
        title: `${day.date} · ${day.summary}`,
        subtitle: [
          `High ${high} · Low ${low}`,
          day.precipChancePercent != null ? `${day.precipChancePercent}% precip` : null,
          day.uvIndexMax != null ? `UV ${day.uvIndexMax}` : null,
        ]
          .filter(Boolean)
          .join(" · "),
        weatherCode: day.code,
      });
    }
  } else {
    nowRecords.push({
      id: "weather:pending",
      kind: "weather",
      title: "Right now",
      subtitle: "Loading forecast from Open-Meteo…",
    });
  }

  const nowDetail =
    weather?.forecast != null
      ? buildWeatherNowDetail(weather.forecast, weather.temperatureUnit, weather.locale)
      : undefined;
  const daysDetail =
    weather?.forecast != null
      ? buildWeatherDaysDetail(weather.forecast, weather.temperatureUnit, weather.locale)
      : undefined;

  const nowChild: IBubbleNode = {
    id: "weather:right-now",
    label: "Right now",
    kind: "widget",
    priority: priorityForGroup("weather"),
    action: { type: "openRecords" },
    accentIndex,
    hue,
    opens: 22,
    ageDays: 0,
    glance: parentSurface.type === "weather" ? parentSurface.summary : glance,
    records: nowRecords,
    detail: nowDetail,
    surface:
      parentSurface.type === "weather"
        ? parentSurface
        : { type: "text", primary: "…", secondary: "loading" },
  };

  const children: IBubbleNode[] = [nowChild];
  if (dayRecords.length > 0) {
    const nextRain = dayRecords.find((d) => /rain|storm|snow/i.test(d.title));
    children.push({
      id: "weather:ten-day",
      label: "10 Day",
      kind: "widget",
      priority: priorityForGroup("weather") * 0.92,
      action: { type: "openRecords" },
      accentIndex,
      hue,
      opens: 12,
      ageDays: 1,
      glance: nextRain ? "Rain ahead" : `${dayRecords.length} days`,
      records: dayRecords,
      detail: daysDetail,
      surface: {
        type: "text",
        primary: String(dayRecords.length),
        secondary: "days",
      },
    });
  }

  return {
    id: "group:weather",
    label: WIDGET_LABELS.weather,
    kind: "group",
    priority: priorityForGroup("weather"),
    action: { type: "expand" },
    accentIndex,
    hue,
    hero: true,
    opens: 48,
    ageDays: 0,
    glance,
    children,
    records: [...nowRecords, ...dayRecords],
    surface: parentSurface,
    detail: nowDetail,
  };
}

function buildClockBubble(clockLabel: string | undefined, accentIndex: number): IBubbleNode {
  const hue = widgetHue("clock", accentIndex * 17);
  return {
    id: "widget:clock",
    label: WIDGET_LABELS.clock,
    kind: "widget",
    priority: priorityForGroup("clock"),
    action: { type: "openRecords" },
    accentIndex,
    hue,
    opens: 22,
    ageDays: 0,
    glance: clockLabel ? "Right now" : "Local",
    surface: {
      type: "text",
      primary: clockLabel || "––:––",
      secondary: "local",
    },
    records: [
      {
        id: "clock:now",
        kind: "widget",
        title: clockLabel || "Local time",
        subtitle: "Honors Settings › Clock 12h / 24h · alarms run in the background",
      },
      {
        id: "clock:alarms",
        kind: "widget",
        title: "Alarms",
        subtitle: "Manage reminders from the Clock panel in Classic HUD",
      },
    ],
  };
}

function buildCryptoBubble(
  watchlist: ICryptoWatchlistEntry[] | undefined,
  accentIndex: number,
): IBubbleNode {
  const list = watchlist ?? [];
  const records: IBubbleRecord[] = list.map((coin) => ({
    id: `crypto:${coin.coinId}`,
    kind: "widget",
    title: coin.symbol.toUpperCase(),
    subtitle: coin.coinId,
    faviconUrl: coin.iconUrl,
  }));
  if (records.length === 0) {
    records.push({
      id: "crypto:empty",
      kind: "widget",
      title: "Watchlist empty",
      subtitle: "Add coins under the Crypto panel in Classic HUD",
    });
  }
  const hue = widgetHue("crypto", accentIndex * 17);
  return {
    id: "widget:crypto",
    label: WIDGET_LABELS.crypto,
    kind: "widget",
    priority: priorityForGroup("crypto"),
    action: { type: "openRecords" },
    accentIndex,
    hue,
    opens: Math.max(3, list.length),
    glance: list.length > 0 ? "Markets" : "Watchlist",
    records,
    surface: {
      type: "text",
      primary: list[0]?.symbol.toUpperCase() ?? "—",
      secondary: list.length > 1 ? `+${list.length - 1}` : "watch",
    },
  };
}

function buildSimpleWidgetBubble(input: {
  key: TWidgetKey;
  accentIndex: number;
  surfacePrimary: string;
  surfaceSecondary?: string;
  records: IBubbleRecord[];
  hue?: number;
}): IBubbleNode {
  const hue = input.hue ?? widgetHue(input.key, input.accentIndex * 17);
  return {
    id: `widget:${input.key}`,
    label: WIDGET_LABELS[input.key],
    kind: "widget",
    priority: priorityForGroup(input.key),
    action: { type: "openRecords" },
    accentIndex: input.accentIndex,
    hue,
    opens: 3,
    records: input.records,
    glance: input.surfaceSecondary,
    surface: {
      type: "text",
      primary: input.surfacePrimary,
      secondary: input.surfaceSecondary,
    },
  };
}

function buildPluginDeckBubble(
  plugins: IImportedPlugin[] | undefined,
  accentIndex: number,
): IBubbleNode | null {
  const enabled = (plugins ?? []).filter((p) => p.enabled);
  if (enabled.length === 0) return null;
  const hue = widgetHue("pluginDeck", accentIndex * 17);
  return {
    id: "widget:pluginDeck",
    label: "Plugin deck",
    kind: "widget",
    priority: priorityForGroup("pluginDeck"),
    action: { type: "openRecords" },
    accentIndex,
    hue,
    opens: enabled.length,
    glance: enabled.length === 1 ? "1 pack" : `${enabled.length} plugins`,
    surface: {
      type: "text",
      primary: String(enabled.length),
      secondary: enabled.length === 1 ? "plugin" : "plugins",
    },
    records: enabled.map((p) => ({
      id: `plugin:${p.id}`,
      kind: "widget" as const,
      title: p.name,
      subtitle: `v${p.version} · ${p.widgets.length} widget${p.widgets.length === 1 ? "" : "s"}`,
    })),
  };
}

/** Build the root-level bubble list for the current new-tab surface. */
export function buildBubblesModel(input: IBubblesModelInput): IBubbleNode[] {
  const nowMs = input.nowMs ?? Date.now();
  const query = input.searchQuery ?? "";
  const roots: IBubbleNode[] = [];
  let accent = 0;

  // Weather first so it wins accent 0 and reads as the hero bubble.
  if (input.widgets.weather) {
    roots.push(buildWeatherBubble(input.weather, accent++));
  }

  for (const key of ALL_WIDGET_KEYS) {
    if (!input.widgets[key]) continue;
    if (key === "weather") continue;

    if (key === "todo") {
      roots.push(buildTodoBubble(input.todos, accent++));
      continue;
    }
    if (key === "notes") {
      roots.push(buildNotesBubble(input.notes, input.notePanels, nowMs, accent++));
      continue;
    }
    if (key === "clock") {
      roots.push(buildClockBubble(input.clockLabel, accent++));
      continue;
    }
    if (key === "crypto") {
      roots.push(buildCryptoBubble(input.cryptoWatchlist, accent++));
      continue;
    }
    if (key === "bookmarksStrip") {
      const real = input.bookmarks ?? [];
      const useMock = real.length === 0 && !input.preferEmptyOverMock;
      const items = useMock
        ? MOCK_BOOKMARKS
        : real.map((b) => ({ id: b.id, title: b.title, url: b.url }));
      if (items.length > 0) {
        roots.push(
          buildLinkGroup({
            id: "group:bookmarks",
            label: WIDGET_LABELS.bookmarksStrip,
            groupKind: "bookmarks",
            items,
            mock: useMock,
            accentIndex: accent++,
            hue: widgetHue("bookmarks", accent * 17),
          }),
        );
      }
      continue;
    }
    if (key === "topSites") {
      const real = input.topSites ?? [];
      const useMock = real.length === 0 && !input.preferEmptyOverMock;
      const items = (useMock ? MOCK_TOP_SITES : real).map((s, i) => ({
        id: `site-${i}`,
        title: s.title,
        url: s.url,
      }));
      if (items.length > 0) {
        roots.push(
          buildLinkGroup({
            id: "group:topsites",
            label: WIDGET_LABELS.topSites,
            groupKind: "topSites",
            items,
            mock: useMock,
            accentIndex: accent++,
            hue: widgetHue("topSites", accent * 17),
            topSites: true,
          }),
        );
      }
      continue;
    }
    if (key === "search") {
      roots.push(
        buildSimpleWidgetBubble({
          key,
          accentIndex: accent++,
          surfacePrimary: (input.searchEngine || "ddg").toUpperCase(),
          surfaceSecondary: "search",
          records: [
            {
              id: "search:engine",
              kind: "widget",
              title: `Engine: ${input.searchEngine || "ddg"}`,
              subtitle: "Header search · Settings › Search engine",
            },
            {
              id: "search:assist",
              kind: "widget",
              title: "Assist",
              subtitle: "Opens a third-party AI/search tab (no publisher API keys)",
            },
          ],
        }),
      );
      continue;
    }
    if (key === "steamCharts") {
      roots.push(
        buildSimpleWidgetBubble({
          key,
          accentIndex: accent++,
          surfacePrimary: "Steam",
          surfaceSecondary: input.steamChartsBoardMode === "recent" ? "recent" : "top",
          records: [
            {
              id: "steam:board",
              kind: "widget",
              title: input.steamChartsBoardMode === "recent" ? "Recently played" : "Top players",
              subtitle: "Open Classic HUD for the full leaderboard",
            },
          ],
        }),
      );
      continue;
    }
    if (key === "balancedNews") {
      roots.push(
        buildSimpleWidgetBubble({
          key,
          accentIndex: accent++,
          surfacePrimary: "News",
          surfaceSecondary: input.balancedNewsCategory || "mix",
          records: [
            {
              id: "news:category",
              kind: "widget",
              title: `Category: ${input.balancedNewsCategory || "general"}`,
              subtitle: "Perspective-balanced roundups in Classic HUD",
            },
          ],
        }),
      );
      continue;
    }
    if (key === "tabGuilt") {
      const n = input.tabCount;
      roots.push({
        ...buildSimpleWidgetBubble({
          key,
          accentIndex: accent++,
          surfacePrimary: n == null ? "?" : String(n),
          surfaceSecondary: "tabs",
          records: [
            {
              id: "tabs:count",
              kind: "widget",
              title: n == null ? "Tab count unavailable" : `${n} tabs in this window`,
              subtitle:
                n == null
                  ? "Enable Tabs under Settings › Optional permissions"
                  : "Live from browser.tabs",
            },
          ],
        }),
        opens: n ?? 1,
        glance: n == null ? "Tabs" : `${n} open`,
      });
      continue;
    }
    if (key === "humorBanner") {
      roots.push(
        buildSimpleWidgetBubble({
          key,
          accentIndex: accent++,
          surfacePrimary: input.humorEnabled === false ? "Off" : "LOL",
          surfaceSecondary: input.humorIntensity || "spicy",
          records: [
            {
              id: "humor:state",
              kind: "widget",
              title: input.humorEnabled === false ? "Humor off" : "Humor on",
              subtitle: `Intensity: ${input.humorIntensity || "spicy"} · Settings › Chaos`,
            },
          ],
        }),
      );
      continue;
    }
    if (key === "aiChat") {
      roots.push(
        buildSimpleWidgetBubble({
          key,
          accentIndex: accent++,
          surfacePrimary: "AI",
          surfaceSecondary: "BYO",
          records: [
            {
              id: "ai:byo",
              kind: "widget",
              title: "Bring-your-own AI",
              subtitle: "User API key only · Settings › BYO AI",
            },
          ],
        }),
      );
      continue;
    }
    if (key === "speedTest") {
      roots.push(
        buildSimpleWidgetBubble({
          key,
          accentIndex: accent++,
          surfacePrimary: "Mbps",
          surfaceSecondary: "test",
          records: [
            {
              id: "speed:run",
              kind: "widget",
              title: "Cloudflare speed test",
              subtitle: "Run from the Speed test panel in Classic HUD",
            },
          ],
        }),
      );
      continue;
    }
  }

  // Demo bookmarks / top sites when those widgets are off but we still want link demos?
  // Owner asked for every provided widget — only show when enabled.
  // If bookmarks/topSites off, skip mocks unless we want always-demo — skip.

  const pluginBubble = buildPluginDeckBubble(input.importedPlugins, accent++);
  if (pluginBubble) roots.push(pluginBubble);

  if (roots.length === 0) {
    roots.push({
      id: "group:empty",
      label: "Enable widgets",
      kind: "widget",
      priority: 0.5,
      action: { type: "openRecords" },
      accentIndex: 0,
      records: [
        {
          id: "empty",
          kind: "widget",
          title: "No widgets enabled",
          subtitle: "Turn widgets on under Settings › Widgets",
        },
      ],
    });
  }

  const pinnedIds = input.bubblePinnedIds ?? [];
  const sortMode = input.bubbleSortMode ?? "balanced";
  const withRanks = applyManualRanks(roots, input.bubbleManualRanks);
  const withPins = applyPinBoosts(withRanks, pinnedIds);
  // scoreBubbleTree applies search boosts; skip legacy boostTree to avoid double-scaling.
  return scoreBubbleTree(withPins, sortMode, pinnedIds, query);
}

function applyPinBoosts(nodes: IBubbleNode[], pinnedIds: readonly string[]): IBubbleNode[] {
  if (pinnedIds.length === 0) {
    return nodes.map((n) => ({
      ...n,
      pinned: false,
      children: n.children ? applyPinBoosts(n.children, pinnedIds) : undefined,
    }));
  }
  return nodes.map((node) => {
    const pinned = isBubblePinned(node.id, pinnedIds);
    return {
      ...node,
      pinned,
      priority: pinned ? Math.min(1, node.priority + PIN_BOOST) : node.priority,
      children: node.children ? applyPinBoosts(node.children, pinnedIds) : undefined,
    };
  });
}

/** Resolve the visible node list for a navigation path (root or expanded group). */
export function resolveBubblesAtPath(roots: IBubbleNode[], pathIds: string[]): IBubbleNode[] {
  if (pathIds.length === 0) return roots;
  let level = roots;
  let current: IBubbleNode | undefined;
  for (const id of pathIds) {
    current = level.find((n) => n.id === id);
    if (!current?.children) return current ? [current] : [];
    level = current.children;
  }
  return level;
}
