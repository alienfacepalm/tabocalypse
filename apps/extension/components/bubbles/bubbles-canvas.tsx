import { ArrowLeft, CircleDot, Search } from "lucide-react";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import browser from "webextension-polyfill";
import {
  buildBubblesModel,
  resolveBubblesAtPath,
  type IBubblesLiveWeather,
  type IBubblesModelInput,
} from "../../lib/bubbles/bubbles-model";
import {
  createBubbleWorld,
  stepBubblePhysics,
  syncBodyTargets,
} from "../../lib/bubbles/bubbles-physics";
import type {
  IBubbleBody,
  IBubbleNode,
  IBubbleRecordsPanelState,
} from "../../lib/bubbles/bubbles-types";
import type { TClockHourFormat } from "../../lib/clock-hour-format";
import { getNavigatorFormattingLocale } from "../../lib/locale-units";
import { loadOpenMeteoForecast } from "../../lib/weather/load-open-meteo-forecast";
import type { TWeatherTemperatureUnit } from "../../lib/weather/weather-units";
import { HudTip } from "../hud-tip";
import { BubblesOrb } from "./bubbles-orb";
import { BubblesRecordsPanel } from "./bubbles-records-panel";

export interface IBubblesCanvasProps {
  /** Settings-derived fields. Browser APIs + weather fetch load inside this panel. */
  modelInput: Omit<
    IBubblesModelInput,
    "bookmarks" | "topSites" | "searchQuery" | "weather" | "clockLabel" | "tabCount"
  >;
  permissionsEpoch: number;
  lat: number;
  lon: number;
  temperatureUnit: TWeatherTemperatureUnit;
  hourFormat: TClockHourFormat;
  onOpenSettingsAppearance: () => void;
  onFocusTodo?: (todoId: string) => void;
  onFocusNote?: (noteId: string) => void;
}

function tipForBody(body: IBubbleBody): string {
  if (body.surface?.type === "weather") {
    return `${body.surface.temperatureLabel} ${body.surface.summary} — open forecast records`;
  }
  if (body.expandable) return `Expand ${body.label}`;
  if (body.records.length > 0) return `Open records for ${body.label}`;
  return body.label;
}

function formatClockLabel(hourFormat: TClockHourFormat): string {
  const locale = getNavigatorFormattingLocale();
  return new Date().toLocaleTimeString(locale, {
    hour: "numeric",
    minute: "2-digit",
    hour12: hourFormat === "12h",
  });
}

export function BubblesCanvas({
  modelInput,
  permissionsEpoch,
  lat,
  lon,
  temperatureUnit,
  hourFormat,
  onOpenSettingsAppearance,
  onFocusTodo,
  onFocusNote,
}: IBubblesCanvasProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const worldRef = useRef(createBubbleWorld([], 1, 1));
  const [bodies, setBodies] = useState<IBubbleBody[]>([]);
  const [pathIds, setPathIds] = useState<string[]>([]);
  const [searchDraft, setSearchDraft] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [bookmarks, setBookmarks] = useState<IBubblesModelInput["bookmarks"]>([]);
  const [topSites, setTopSites] = useState<IBubblesModelInput["topSites"]>([]);
  const [weather, setWeather] = useState<IBubblesLiveWeather | null>(null);
  const [clockLabel, setClockLabel] = useState(() => formatClockLabel(hourFormat));
  const [tabCount, setTabCount] = useState<number | null>(null);
  const [recordsPanel, setRecordsPanel] = useState<IBubbleRecordsPanelState | null>(null);
  const dragRef = useRef<{ id: string; pointerId: number; ox: number; oy: number } | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const nextBookmarks: NonNullable<IBubblesModelInput["bookmarks"]> = [];
      const nextSites: NonNullable<IBubblesModelInput["topSites"]> = [];
      try {
        const bm = browser.bookmarks;
        if (bm?.getRecent) {
          const recent = await bm.getRecent(24);
          for (const node of recent) {
            if (node.url) {
              nextBookmarks.push({ id: node.id, title: node.title, url: node.url });
            }
          }
        }
      } catch {
        // Optional permission — mock data fills the gap.
      }
      try {
        const api = browser.topSites;
        if (api?.get) {
          const sites = await api.get();
          for (const site of sites.slice(0, 12)) {
            nextSites.push({ title: site.title, url: site.url });
          }
        }
      } catch {
        // Optional permission — mock data fills the gap.
      }
      let nextTabs: number | null = null;
      try {
        if (browser.tabs?.query) {
          const tabs = await browser.tabs.query({ currentWindow: true });
          nextTabs = tabs.length;
        }
      } catch {
        nextTabs = null;
      }
      if (!cancelled) {
        setBookmarks(nextBookmarks);
        setTopSites(nextSites);
        setTabCount(nextTabs);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [permissionsEpoch]);

  useEffect(() => {
    if (!modelInput.widgets.weather) {
      setWeather(null);
      return;
    }
    let cancelled = false;
    void loadOpenMeteoForecast(lat, lon, temperatureUnit)
      .then((result) => {
        if (cancelled) return;
        setWeather({
          forecast: result.forecast,
          temperatureUnit,
          locale: getNavigatorFormattingLocale(),
          stale: result.stale,
        });
      })
      .catch(() => {
        if (!cancelled) setWeather(null);
      });
    return () => {
      cancelled = true;
    };
  }, [modelInput.widgets.weather, lat, lon, temperatureUnit]);

  useEffect(() => {
    setClockLabel(formatClockLabel(hourFormat));
    const id = window.setInterval(() => {
      setClockLabel(formatClockLabel(hourFormat));
    }, 15_000);
    return () => window.clearInterval(id);
  }, [hourFormat]);

  const roots = useMemo(
    () =>
      buildBubblesModel({
        ...modelInput,
        bookmarks,
        topSites,
        searchQuery,
        weather,
        clockLabel,
        tabCount,
      }),
    [modelInput, bookmarks, topSites, searchQuery, weather, clockLabel, tabCount],
  );

  const visibleNodes: IBubbleNode[] = useMemo(
    () => resolveBubblesAtPath(roots, pathIds),
    [roots, pathIds],
  );

  const breadcrumbLabel = useMemo(() => {
    if (pathIds.length === 0) return "All bubbles";
    let level = roots;
    const labels: string[] = [];
    for (const id of pathIds) {
      const node = level.find((n) => n.id === id);
      if (!node) break;
      labels.push(node.label);
      level = node.children ?? [];
    }
    return labels.join(" / ");
  }, [pathIds, roots]);

  useEffect(() => {
    const host = hostRef.current;
    const width = host?.clientWidth || window.innerWidth;
    const height = host?.clientHeight || window.innerHeight;
    const world = worldRef.current;
    const ids = new Set(visibleNodes.map((n) => n.id));
    const sameSet =
      world.bodies.length === visibleNodes.length && world.bodies.every((b) => ids.has(b.id));
    if (!sameSet || world.width !== width || world.height !== height) {
      worldRef.current = createBubbleWorld(visibleNodes, width, height);
    } else {
      syncBodyTargets(world.bodies, visibleNodes, width, height);
    }
    setBodies(worldRef.current.bodies.map((b) => ({ ...b })));
  }, [visibleNodes]);

  useEffect(() => {
    if (recordsPanel) return;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(2.2, (now - last) / 16.67);
      last = now;
      const world = worldRef.current;
      const host = hostRef.current;
      if (host) {
        world.width = host.clientWidth || world.width;
        world.height = host.clientHeight || world.height;
      }
      stepBubblePhysics(world, dt);
      setBodies(world.bodies.map((b) => ({ ...b })));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [recordsPanel]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      const world = worldRef.current;
      world.width = host.clientWidth;
      world.height = host.clientHeight;
    });
    ro.observe(host);
    return () => ro.disconnect();
  }, []);

  const openRecordsForBody = useCallback((body: IBubbleBody) => {
    const records =
      body.records.length > 0
        ? body.records
        : [
            {
              id: body.id,
              kind: body.kind === "group" ? ("widget" as const) : body.kind,
              title: body.label,
            },
          ];
    setRecordsPanel({
      nodeId: body.id,
      label: body.label,
      kind: body.kind,
      accentIndex: body.accentIndex,
      records,
      origin: {
        x: body.x - body.radius,
        y: body.y - body.radius,
        width: body.radius * 2,
        height: body.radius * 2,
      },
    });
    setStatus(`Records: ${body.label}`);
  }, []);

  const activateBody = useCallback(
    (body: IBubbleBody) => {
      if (body.expandable) {
        setPathIds((prev) => [...prev, body.id]);
        setStatus(`Expanded ${body.label}`);
        return;
      }
      if (body.records.length > 0 || body.action.type === "openRecords") {
        openRecordsForBody(body);
        return;
      }
      if (body.action.type === "openUrl") {
        openRecordsForBody(body);
        return;
      }
      if (body.action.type === "focusTodo") {
        openRecordsForBody(body);
        onFocusTodo?.(body.action.todoId);
        return;
      }
      if (body.action.type === "focusNote") {
        openRecordsForBody(body);
        onFocusNote?.(body.action.noteId);
        return;
      }
      openRecordsForBody(body);
    },
    [onFocusNote, onFocusTodo, openRecordsForBody],
  );

  const onPointerDownBody = (event: React.PointerEvent, body: IBubbleBody) => {
    if (recordsPanel) return;
    event.preventDefault();
    const host = hostRef.current;
    if (!host) return;
    const rect = host.getBoundingClientRect();
    dragRef.current = {
      id: body.id,
      pointerId: event.pointerId,
      ox: event.clientX - rect.left - body.x,
      oy: event.clientY - rect.top - body.y,
    };
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  };

  const onPointerMoveBody = (event: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const host = hostRef.current;
    if (!host) return;
    const rect = host.getBoundingClientRect();
    const body = worldRef.current.bodies.find((b) => b.id === drag.id);
    if (!body) return;
    const nx = event.clientX - rect.left - drag.ox;
    const ny = event.clientY - rect.top - drag.oy;
    body.vx = (nx - body.x) * 0.35;
    body.vy = (ny - body.y) * 0.35;
    body.x = nx;
    body.y = ny;
  };

  const onPointerUpBody = (event: React.PointerEvent, body: IBubbleBody) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    const moved = Math.hypot(body.vx, body.vy);
    if (moved < 1.2) activateBody(body);
  };

  const submitSearch = (event: React.FormEvent) => {
    event.preventDefault();
    setSearchQuery(searchDraft.trim());
  };

  const closeRecordsPanel = useCallback(() => {
    setRecordsPanel(null);
    setStatus(null);
  }, []);

  return (
    <div
      ref={hostRef}
      className="relative isolate min-h-0 w-full flex-1 overflow-hidden bg-[radial-gradient(ellipse_80%_60%_at_50%_35%,color-mix(in_srgb,var(--color-accent)_14%,transparent),transparent_70%),radial-gradient(ellipse_50%_40%_at_20%_80%,color-mix(in_srgb,var(--color-accent2)_10%,transparent),transparent_65%)] pb-[var(--hud-footer-reserve)] [min-height:100%]"
      data-testid="bubbles-canvas"
      role="application"
      aria-label="Bubbles layout prototype"
    >
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-col gap-2 p-3">
        <div className="pointer-events-auto flex flex-wrap items-center gap-2">
          {pathIds.length > 0 ? (
            <HudTip tip="Return to the parent bubble group">
              <button
                type="button"
                className="btn ghost sm has-icon"
                aria-label="Back to parent bubbles"
                onClick={() => setPathIds((prev) => prev.slice(0, -1))}
              >
                <ArrowLeft size={18} strokeWidth={2} aria-hidden />
                <span>Back</span>
              </button>
            </HudTip>
          ) : (
            <span className="inline-flex items-center gap-1.5 border-2 border-accent bg-surface px-2 py-1 font-display text-[0.65rem] font-bold uppercase tracking-widest text-accent shadow-[3px_3px_0_0_var(--color-shadow-hard)]">
              <CircleDot size={16} strokeWidth={2} aria-hidden />
              Bubbles prototype
            </span>
          )}
          <p className="m-0 min-w-0 flex-1 truncate text-sm text-muted" title={breadcrumbLabel}>
            {breadcrumbLabel}
          </p>
          <HudTip tip="Open Settings and jump to Appearance to leave Bubbles">
            <button
              type="button"
              className="btn ghost sm"
              onClick={onOpenSettingsAppearance}
              aria-label="Open Settings Appearance to change new tab layout"
            >
              Layout…
            </button>
          </HudTip>
        </div>
        <form
          className="pointer-events-auto flex max-w-md items-center gap-2"
          onSubmit={submitSearch}
        >
          <label className="sr-only" htmlFor="bubbles-search-input">
            Filter bubbles
          </label>
          <input
            id="bubbles-search-input"
            className="input min-w-0 flex-1"
            value={searchDraft}
            onChange={(e) => setSearchDraft(e.target.value)}
            placeholder="Filter bubbles…"
            autoComplete="off"
          />
          <HudTip tip="Boost matching bubbles toward the center">
            <button
              type="submit"
              className="btn primary icon-only sm"
              aria-label="Apply bubble filter"
            >
              <Search size={18} strokeWidth={2} aria-hidden />
            </button>
          </HudTip>
        </form>
        {status ? (
          <p className="pointer-events-auto m-0 max-w-2xl text-sm text-muted" role="status">
            {status}
          </p>
        ) : (
          <p className="pointer-events-auto m-0 max-w-2xl text-sm text-muted">
            Drag to nudge · click a group to expand · click a leaf for frosted records
          </p>
        )}
      </div>

      {bodies.map((body) => (
        <BubblesOrb
          key={body.id}
          body={body}
          ariaLabel={tipForBody(body)}
          hidden={recordsPanel?.nodeId === body.id}
          onPointerDown={onPointerDownBody}
          onPointerMove={onPointerMoveBody}
          onPointerUp={onPointerUpBody}
          onPointerCancel={() => {
            dragRef.current = null;
          }}
        />
      ))}

      {recordsPanel ? (
        <BubblesRecordsPanel panel={recordsPanel} onClose={closeRecordsPanel} />
      ) : null}
    </div>
  );
}
