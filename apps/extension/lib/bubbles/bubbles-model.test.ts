import { describe, expect, it, vi } from "vitest";

vi.mock("webextension-polyfill", () => ({
  default: {
    storage: {
      sync: { get: vi.fn(), set: vi.fn(), remove: vi.fn() },
      local: { get: vi.fn(), set: vi.fn() },
    },
  },
}));

const { DEFAULT_WIDGETS } = await import("../settings");
const { buildBubblesModel, resolveBubblesAtPath } = await import("./bubbles-model");

const todos = [
  { id: "t1", text: "Ship Bubbles prototype", done: false },
  { id: "t2", text: "Done already", done: true },
];

const notes = [
  {
    id: "n1",
    name: "",
    tags: [] as string[],
    text: "Pinned idea about float physics",
    locked: false,
    createdAt: 1,
    updatedAt: 100,
  },
];

describe("bubbles-model", () => {
  it("builds a bubble for every enabled widget and puts Weather first with surface data", () => {
    const roots = buildBubblesModel({
      widgets: { ...DEFAULT_WIDGETS },
      todos,
      notes,
      notePanels: [
        {
          noteId: "n1",
          position: { xPx: 40, yPx: 40, widthPx: 260, heightPx: 220 },
          pinned: true,
        },
      ],
      cryptoWatchlist: [{ coinId: "bitcoin", symbol: "BTC" }],
      weather: {
        forecast: {
          current: {
            temperature: 18,
            temperatureUnit: "celsius",
            code: 2,
            summary: "Partly cloudy",
            feelsLike: 17,
            windSpeed: 8,
            windDirectionDegrees: 180,
            relativeHumidityPercent: 60,
            precipitation: 0,
          },
          daily: [
            {
              date: "2026-03-02",
              code: 2,
              summary: "Partly cloudy",
              high: 20,
              low: 12,
              precipChancePercent: 10,
              precipSum: 0,
              windSpeedMax: 12,
              windDirectionDegrees: 200,
              uvIndexMax: 4,
              sunrise: null,
              sunset: null,
              feelsLikeHigh: null,
              feelsLikeLow: null,
            },
          ],
          hourly: [
            { time: "2026-03-02T12:00", temperature: 18, code: 2, summary: "Partly cloudy" },
            { time: "2026-03-02T13:00", temperature: 19, code: 2, summary: "Partly cloudy" },
          ],
        },
        temperatureUnit: "celsius",
        locale: "en-US",
      },
      nowMs: 200,
    });
    expect(roots[0]?.id).toBe("group:weather");
    expect(roots[0]?.hero).toBe(true);
    expect(roots[0]?.hue).toBe(200);
    expect(roots[0]?.glance).toBe("Partly cloudy");
    expect(roots[0]?.surface?.type).toBe("weather");
    if (roots[0]?.surface?.type === "weather") {
      expect(roots[0].surface.temperatureLabel).toContain("18");
      expect(roots[0].surface.code).toBe(2);
    }
    const rightNow = roots[0]?.children?.find((c) => c.id === "weather:right-now");
    expect(rightNow?.label).toBe("Right now");
    expect(rightNow?.surface?.type).toBe("weather");
    const tenDay = roots[0]?.children?.find((c) => c.id === "weather:ten-day");
    expect(tenDay?.label).toBe("10 Day");
    expect(tenDay?.records?.some((r) => r.id.startsWith("weather:day:"))).toBe(true);
    const weatherPriority = roots.find((r) => r.id === "group:weather")?.priority ?? 0;
    const todoPriority = roots.find((r) => r.id === "group:todo")?.priority ?? 0;
    expect(weatherPriority).toBeGreaterThanOrEqual(todoPriority);
    const ids = roots.map((r) => r.id);
    expect(ids).toContain("group:todo");
    expect(ids).toContain("group:notes");
    expect(ids).toContain("widget:clock");
    expect(ids).toContain("widget:crypto");
    expect(ids).toContain("widget:search");
    expect(ids).toContain("widget:steamCharts");
    expect(ids).toContain("widget:humorBanner");
    expect(ids).not.toContain("group:bookmarks");
    expect(ids).not.toContain("group:topsites");
  });

  it("applies manual pin boost to a bubble id", () => {
    const base = buildBubblesModel({
      widgets: { ...DEFAULT_WIDGETS, weather: true, todo: true },
      todos,
      notes: [],
      notePanels: [],
      preferEmptyOverMock: true,
    });
    const pinnedRoots = buildBubblesModel({
      widgets: { ...DEFAULT_WIDGETS, weather: true, todo: true },
      todos,
      notes: [],
      notePanels: [],
      bubblePinnedIds: ["group:todo"],
      preferEmptyOverMock: true,
    });
    const todo = pinnedRoots.find((r) => r.id === "group:todo");
    const baseTodo = base.find((r) => r.id === "group:todo");
    expect(todo?.pinned).toBe(true);
    expect(todo?.priority ?? 0).toBeGreaterThan(baseTodo?.priority ?? 0);
  });

  it("uses mock bookmarks when the strip is on but APIs are empty", () => {
    const roots = buildBubblesModel({
      widgets: { ...DEFAULT_WIDGETS, bookmarksStrip: true, topSites: true },
      todos: [],
      notes: [],
      notePanels: [],
    });
    const bookmarks = roots.find((r) => r.id === "group:bookmarks");
    expect(bookmarks?.label).toMatch(/demo/i);
    expect(bookmarks?.children?.[0]?.records?.[0]?.faviconUrl).toBeTruthy();
    expect(bookmarks?.children?.[0]?.action.type).toBe("openRecords");
  });

  it("prefers real bookmarks over mocks and resolves expand paths", () => {
    const roots = buildBubblesModel({
      widgets: { ...DEFAULT_WIDGETS, bookmarksStrip: true, topSites: false, todo: true },
      todos,
      notes: [],
      notePanels: [],
      bookmarks: [{ id: "b1", title: "Real bookmark", url: "https://example.com" }],
      preferEmptyOverMock: true,
      searchQuery: "Ship",
    });
    const bookmarks = roots.find((r) => r.id === "group:bookmarks");
    expect(bookmarks?.label).not.toMatch(/demo/i);
    expect(bookmarks?.children?.[0]?.label).toBe("Real bookmark");
    const todo = roots.find((r) => r.id === "group:todo");
    expect(todo).toBeTruthy();
    const children = resolveBubblesAtPath(roots, ["group:todo"]);
    const ship = children.find((c) => c.label.includes("Ship"));
    expect(ship).toBeTruthy();
    // Search "Ship" boosts the matching child even when the group label misses.
    expect(ship!.priority).toBeGreaterThan(0.7);
  });

  it("applies myRanking sort when manual ranks favor a smaller widget", () => {
    const balanced = buildBubblesModel({
      widgets: { ...DEFAULT_WIDGETS, weather: true, todo: true, clock: true },
      todos,
      notes: [],
      notePanels: [],
      bubbleSortMode: "balanced",
      preferEmptyOverMock: true,
    });
    const ranked = buildBubblesModel({
      widgets: { ...DEFAULT_WIDGETS, weather: true, todo: true, clock: true },
      todos,
      notes: [],
      notePanels: [],
      bubbleSortMode: "myRanking",
      bubbleManualRanks: { "group:todo": 0.99, "group:weather": 0.05 },
      preferEmptyOverMock: true,
    });
    const todoBalanced = balanced.find((r) => r.id === "group:todo")?.priority ?? 0;
    const todoRanked = ranked.find((r) => r.id === "group:todo")?.priority ?? 0;
    expect(todoRanked).toBeGreaterThan(todoBalanced);
  });
});
