import { ArrowLeft, Search } from "lucide-react";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import browser from "webextension-polyfill";
import {
  buildBubblesModel,
  resolveBubblesAtPath,
  type IBubblesLiveWeather,
  type IBubblesModelInput,
} from "../../lib/bubbles/bubbles-model";
import { createBubblesCanvas2dRenderer } from "../../lib/bubbles/bubbles-canvas2d-renderer";
import { tryCreateBubblesGlRenderer } from "../../lib/bubbles/bubbles-gl-renderer";

type TBubbleFieldRenderer = {
  resize: (width: number, height: number, dpr: number) => void;
  draw: (bodies: readonly IBubbleBody[], timeSec: number) => void;
  destroy: () => void;
};
import {
  createBubbleWorld,
  isBubbleWorldSettled,
  stepBubblePhysics,
  syncBodyTargets,
  wakeBubbleBody,
} from "../../lib/bubbles/bubbles-physics";
import { nudgeBubbleManualRank } from "../../lib/bubbles/bubbles-preferences";
import {
  buildWeatherDaysDetail,
  buildWeatherPanelDetail,
} from "../../lib/bubbles/bubbles-records-detail";
import { labelMatchesSearch, toggleBubblePin } from "../../lib/bubbles/bubbles-priority";
import {
  BUBBLE_SORT_MODE_LABELS,
  BUBBLE_SORT_MODES,
  type IBubbleBody,
  type IBubbleNode,
  type IBubbleRecordsPanelState,
  type TBubbleSortMode,
} from "../../lib/bubbles/bubbles-types";
import type { TClockHourFormat } from "../../lib/clock-hour-format";
import { getNavigatorFormattingLocale } from "../../lib/locale-units";
import { loadOpenMeteoForecast } from "../../lib/weather/load-open-meteo-forecast";
import type { TWeatherTemperatureUnit } from "../../lib/weather/weather-units";
import { HudTip } from "../hud-tip";
import { BubblesCssFallbackOrb } from "./bubbles-css-fallback-orb";
import { BubblesOrbOverlay } from "./bubbles-orb-overlay";
import { BubblesRecordsPanel } from "./bubbles-records-panel";

export interface IBubblesCanvasProps {
  modelInput: Omit<
    IBubblesModelInput,
    | "bookmarks"
    | "topSites"
    | "searchQuery"
    | "weather"
    | "clockLabel"
    | "tabCount"
    | "bubblePinnedIds"
    | "bubbleSortMode"
    | "bubbleManualRanks"
  >;
  bubblePinnedIds: string[];
  onBubblePinnedIdsChange: (ids: string[]) => void;
  bubbleSortMode: TBubbleSortMode;
  onBubbleSortModeChange: (mode: TBubbleSortMode) => void;
  bubbleManualRanks: Record<string, number>;
  onBubbleManualRanksChange: (ranks: Record<string, number>) => void;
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
    return `${body.surface.temperatureLabel} ${body.surface.summary} — open forecast`;
  }
  if (body.expandable) return `Open ${body.label}`;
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

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

type TZoomPhase = "idle" | "out" | "in";

export function BubblesCanvas({
  modelInput,
  bubblePinnedIds,
  onBubblePinnedIdsChange,
  bubbleSortMode,
  onBubbleSortModeChange,
  bubbleManualRanks,
  onBubbleManualRanksChange,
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
  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fieldRef = useRef<TBubbleFieldRenderer | null>(null);
  const worldRef = useRef(createBubbleWorld([], 1, 1, { reducedMotion: prefersReducedMotion() }));
  const orbElsRef = useRef(new Map<string, HTMLButtonElement>());
  const bodiesRef = useRef<IBubbleBody[]>([]);
  const [bodyIds, setBodyIds] = useState<string[]>([]);
  const [useCssFallback, setUseCssFallback] = useState(false);
  const [cssBodies, setCssBodies] = useState<IBubbleBody[]>([]);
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
  const [zoomPhase, setZoomPhase] = useState<TZoomPhase>("idle");
  const [focusBubbleId, setFocusBubbleId] = useState<string | null>(null);
  const dragRef = useRef<{
    id: string;
    pointerId: number;
    ox: number;
    oy: number;
    moved: boolean;
  } | null>(null);
  const reducedMotionRef = useRef(prefersReducedMotion());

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
        /* optional */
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
        /* optional */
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

  // Lazy field renderer after first paint: WebGL (if alive) → Canvas2D → CSS orbs.
  // Probe WebGL on a throwaway canvas so a dead software GL never locks the display canvas.
  useEffect(() => {
    let cancelled = false;
    const boot = () => {
      if (cancelled) return;
      const canvas = glCanvasRef.current;
      if (!canvas) {
        setUseCssFallback(true);
        return;
      }
      const host = hostRef.current;
      const w = host?.clientWidth || window.innerWidth;
      const h = host?.clientHeight || window.innerHeight;

      let useGl = false;
      const probeCanvas = document.createElement("canvas");
      probeCanvas.width = 8;
      probeCanvas.height = 8;
      const probeRenderer = tryCreateBubblesGlRenderer(probeCanvas);
      if (probeRenderer) {
        probeRenderer.resize(8, 8, 1);
        const gl = probeCanvas.getContext("webgl2");
        if (gl) {
          gl.clearColor(0.25, 0.1, 0.45, 1);
          gl.clear(gl.COLOR_BUFFER_BIT);
          const px = new Uint8Array(4);
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
          useGl = px[0] > 0 || px[1] > 0 || px[2] > 0 || px[3] > 0;
        }
        probeRenderer.destroy();
      }

      let renderer: TBubbleFieldRenderer | null = null;
      if (useGl) {
        renderer = tryCreateBubblesGlRenderer(canvas);
      }
      if (!renderer) {
        try {
          renderer = createBubblesCanvas2dRenderer(canvas);
        } catch {
          renderer = null;
        }
      }
      if (!renderer) {
        setUseCssFallback(true);
        return;
      }
      fieldRef.current = renderer;
      renderer.resize(w, h, window.devicePixelRatio || 1);
    };
    const id = requestAnimationFrame(() => requestAnimationFrame(boot));
    return () => {
      cancelled = true;
      cancelAnimationFrame(id);
      fieldRef.current?.destroy();
      fieldRef.current = null;
    };
  }, []);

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
        bubblePinnedIds,
        bubbleSortMode,
        bubbleManualRanks,
      }),
    [
      modelInput,
      bookmarks,
      topSites,
      searchQuery,
      weather,
      clockLabel,
      tabCount,
      bubblePinnedIds,
      bubbleSortMode,
      bubbleManualRanks,
    ],
  );

  const visibleNodes: IBubbleNode[] = useMemo(
    () => resolveBubblesAtPath(roots, pathIds),
    [roots, pathIds],
  );

  const breadcrumbParts = useMemo(() => {
    const parts: { id: string; label: string }[] = [{ id: "", label: "Everything" }];
    let level = roots;
    for (const id of pathIds) {
      const node = level.find((n) => n.id === id);
      if (!node) break;
      parts.push({ id: node.id, label: node.label });
      level = node.children ?? [];
    }
    return parts;
  }, [pathIds, roots]);

  const rebuildWorld = useCallback(
    (nodes: IBubbleNode[]) => {
      const host = hostRef.current;
      const width = host?.clientWidth || window.innerWidth;
      const height = host?.clientHeight || window.innerHeight;
      worldRef.current = createBubbleWorld(nodes, width, height, {
        searchQuery,
        reducedMotion: reducedMotionRef.current,
      });
      bodiesRef.current = worldRef.current.bodies;
      setBodyIds(worldRef.current.bodies.map((b) => b.id));
      if (useCssFallback) setCssBodies(worldRef.current.bodies.map((b) => ({ ...b })));
    },
    [searchQuery, useCssFallback],
  );

  useEffect(() => {
    const world = worldRef.current;
    const ids = new Set(visibleNodes.map((n) => n.id));
    const sameSet =
      world.bodies.length === visibleNodes.length && world.bodies.every((b) => ids.has(b.id));
    const host = hostRef.current;
    const width = host?.clientWidth || world.width;
    const height = host?.clientHeight || world.height;
    if (!sameSet || world.width !== width || world.height !== height) {
      rebuildWorld(visibleNodes);
    } else {
      syncBodyTargets(world.bodies, visibleNodes, width, height, searchQuery);
      bodiesRef.current = world.bodies;
      for (const b of world.bodies) wakeBubbleBody(b);
    }
  }, [visibleNodes, searchQuery, rebuildWorld]);

  // Physics + render loop (refs, not React state). Pauses when settled or tab hidden.
  useEffect(() => {
    if (recordsPanel) return;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      if (typeof document !== "undefined" && document.hidden) {
        last = now;
        frame = requestAnimationFrame(tick);
        return;
      }
      const frameSec = Math.min(0.05, (now - last) / 1000);
      last = now;
      const world = worldRef.current;
      const host = hostRef.current;
      if (host) {
        world.width = host.clientWidth || world.width;
        world.height = host.clientHeight || world.height;
      }
      const settled = isBubbleWorldSettled(world) && !dragRef.current;
      if (!settled || frameSec > 0.02) {
        stepBubblePhysics(world, frameSec);
      }
      bodiesRef.current = world.bodies;

      for (const body of world.bodies) {
        const el = orbElsRef.current.get(body.id);
        if (el) {
          const appear = body.appear >= 1 ? 1 : 1 - Math.pow(1 - Math.max(0, body.appear), 3);
          const r = body.radius * appear;
          el.style.transform = `translate(${body.x - r}px, ${body.y - r}px)`;
          el.style.width = `${r * 2}px`;
          el.style.height = `${r * 2}px`;
          el.style.opacity = String(Math.min(1, body.appear * 1.5));
        }
      }

      const field = fieldRef.current;
      if (field && host) {
        field.resize(world.width, world.height, window.devicePixelRatio || 1);
        field.draw(world.bodies, now / 1000);
      } else if (useCssFallback) {
        setCssBodies(world.bodies.map((b) => ({ ...b })));
      }

      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [recordsPanel, useCssFallback]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      const world = worldRef.current;
      world.width = host.clientWidth;
      world.height = host.clientHeight;
      fieldRef.current?.resize(world.width, world.height, window.devicePixelRatio || 1);
    });
    ro.observe(host);
    return () => ro.disconnect();
  }, []);

  const openRecordsForBody = useCallback(
    (body: IBubbleBody) => {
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
      const parentLabel =
        breadcrumbParts.length > 1 ? breadcrumbParts[breadcrumbParts.length - 1]?.label : undefined;
      let detail = body.detail;
      if (!detail && body.id.startsWith("weather:") && weather?.forecast) {
        detail =
          body.id.includes("ten-day") || body.id.includes("10day")
            ? buildWeatherDaysDetail(weather.forecast, weather.temperatureUnit, weather.locale)
            : buildWeatherPanelDetail(weather.forecast, weather.temperatureUnit, weather.locale);
      }
      setRecordsPanel({
        nodeId: body.id,
        label: body.label,
        kind: body.kind,
        accentIndex: body.accentIndex,
        records,
        pinned: body.pinned,
        parentLabel,
        hue: body.hue,
        detail,
        origin: {
          x: body.x - body.radius,
          y: body.y - body.radius,
          width: body.radius * 2,
          height: body.radius * 2,
        },
      });
      setStatus(`Records · ${body.label}`);
    },
    [breadcrumbParts, weather],
  );

  const expandInto = useCallback((body: IBubbleBody) => {
    const finish = () => {
      setPathIds((prev) => [...prev, body.id]);
      setZoomPhase("in");
      setFocusBubbleId(null);
      setStatus(`Inside ${body.label}`);
      window.setTimeout(() => setZoomPhase("idle"), reducedMotionRef.current ? 0 : 420);
    };
    if (reducedMotionRef.current) {
      finish();
      return;
    }
    setFocusBubbleId(body.id);
    setZoomPhase("out");
    window.setTimeout(finish, 380);
  }, []);

  const goBack = useCallback(() => {
    setRecordsPanel(null);
    if (reducedMotionRef.current) {
      setPathIds((prev) => prev.slice(0, -1));
      setStatus(null);
      return;
    }
    setZoomPhase("out");
    window.setTimeout(() => {
      setPathIds((prev) => prev.slice(0, -1));
      setZoomPhase("in");
      setStatus(null);
      window.setTimeout(() => setZoomPhase("idle"), 360);
    }, 220);
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (recordsPanel) {
        setRecordsPanel(null);
        return;
      }
      if (pathIds.length > 0) {
        goBack();
        return;
      }
      if (searchDraft || searchQuery) {
        setSearchDraft("");
        setSearchQuery("");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [recordsPanel, pathIds, goBack, searchDraft, searchQuery]);

  const activateBody = useCallback(
    (body: IBubbleBody) => {
      if (body.expandable) {
        expandInto(body);
        return;
      }
      openRecordsForBody(body);
      if (body.action.type === "focusTodo") onFocusTodo?.(body.action.todoId);
      if (body.action.type === "focusNote") onFocusNote?.(body.action.noteId);
    },
    [expandInto, onFocusNote, onFocusTodo, openRecordsForBody],
  );

  const onPointerDownBody = (event: React.PointerEvent, body: IBubbleBody) => {
    if (recordsPanel) return;
    event.preventDefault();
    const host = hostRef.current;
    if (!host) return;
    const rect = host.getBoundingClientRect();
    const live = bodiesRef.current.find((b) => b.id === body.id) ?? body;
    wakeBubbleBody(live);
    dragRef.current = {
      id: body.id,
      pointerId: event.pointerId,
      ox: event.clientX - rect.left - live.x,
      oy: event.clientY - rect.top - live.y,
      moved: false,
    };
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  };

  const onPointerMoveBody = (event: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const host = hostRef.current;
    if (!host) return;
    const rect = host.getBoundingClientRect();
    const body = bodiesRef.current.find((b) => b.id === drag.id);
    if (!body) return;
    const nx = event.clientX - rect.left - drag.ox;
    const ny = event.clientY - rect.top - drag.oy;
    const dx = nx - body.x;
    const dy = ny - body.y;
    if (Math.hypot(dx, dy) > 2) drag.moved = true;
    wakeBubbleBody(body);
    body.vx = dx * 0.55;
    body.vy = dy * 0.55;
    body.x = nx;
    body.y = ny;
  };

  const onPointerUpBody = (event: React.PointerEvent, body: IBubbleBody) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const moved = drag.moved;
    dragRef.current = null;
    const live = bodiesRef.current.find((b) => b.id === body.id) ?? body;
    if (moved) {
      const host = hostRef.current;
      const w = host?.clientWidth || worldRef.current.width;
      const h = host?.clientHeight || worldRef.current.height;
      const pinR = Math.min(w, h) * 0.1;
      if (Math.hypot(live.x - w / 2, live.y - (h / 2 + 10)) < pinR) {
        const next = toggleBubblePin(live.id, bubblePinnedIds);
        onBubblePinnedIdsChange(next);
        setStatus(next.includes(live.id) ? `Pinned ${live.label}` : `Unpinned ${live.label}`);
      }
      return;
    }
    activateBody(live);
  };

  const openBestSearchMatch = useCallback(() => {
    const q = searchDraft.trim();
    if (!q) return;
    setSearchQuery(q);
    const ranked = [...roots].sort((a, b) => b.priority - a.priority);
    for (const r of ranked) {
      const selfHit = labelMatchesSearch(`${r.label} ${r.glance ?? ""}`, q);
      const kid = (r.children ?? []).find((c) =>
        labelMatchesSearch(`${c.label} ${c.glance ?? ""}`, q),
      );
      if (kid) {
        setPathIds([r.id]);
        setStatus(`Opened ${kid.label}`);
        window.setTimeout(
          () => {
            const body = bodiesRef.current.find((b) => b.id === kid.id);
            if (body) activateBody(body);
          },
          reducedMotionRef.current ? 0 : 420,
        );
        return;
      }
      if (selfHit) {
        if (r.children && r.children.length > 0) {
          setPathIds([r.id]);
          setStatus(`Inside ${r.label}`);
        } else {
          const body = bodiesRef.current.find((b) => b.id === r.id);
          if (body) activateBody(body);
        }
        return;
      }
    }
  }, [activateBody, roots, searchDraft]);

  const submitSearch = (event: React.FormEvent) => {
    event.preventDefault();
    openBestSearchMatch();
  };

  // Live search while typing (debounced) — Enter still submits
  useEffect(() => {
    const id = window.setTimeout(() => {
      setSearchQuery(searchDraft.trim());
    }, 160);
    return () => window.clearTimeout(id);
  }, [searchDraft]);

  const closeRecordsPanel = useCallback(() => {
    setRecordsPanel(null);
    setStatus(null);
  }, []);

  const onTogglePin = useCallback(
    (nodeId: string) => {
      const next = toggleBubblePin(nodeId, bubblePinnedIds);
      onBubblePinnedIdsChange(next);
      setRecordsPanel((prev) =>
        prev && prev.nodeId === nodeId ? { ...prev, pinned: next.includes(nodeId) } : prev,
      );
    },
    [bubblePinnedIds, onBubblePinnedIdsChange],
  );

  const nudgeRank = useCallback(
    (nodeId: string, delta: number) => {
      const current = bubbleManualRanks[nodeId] ?? null;
      const nextRank = nudgeBubbleManualRank(current, delta);
      onBubbleManualRanksChange({ ...bubbleManualRanks, [nodeId]: nextRank });
      setStatus(delta > 0 ? "More important" : "Less important");
    },
    [bubbleManualRanks, onBubbleManualRanksChange],
  );

  const bindOrbRef = useCallback((id: string, el: HTMLButtonElement | null) => {
    if (el) orbElsRef.current.set(id, el);
    else orbElsRef.current.delete(id);
  }, []);

  const bodiesForDom = useCssFallback
    ? cssBodies
    : bodyIds
        .map((id) => bodiesRef.current.find((b) => b.id === id))
        .filter((b): b is IBubbleBody => Boolean(b));

  const fieldMotionClass =
    zoomPhase === "out"
      ? "scale-[1.08] opacity-40 blur-[2px] transition-[transform,opacity,filter] duration-300"
      : zoomPhase === "in"
        ? "scale-100 opacity-100 blur-0 transition-[transform,opacity,filter] duration-400"
        : "scale-100 opacity-100 blur-0";

  return (
    <div
      ref={hostRef}
      className={[
        "relative isolate min-h-0 w-full flex-1 overflow-hidden pb-[var(--hud-footer-reserve)] [min-height:100%]",
        // Ambient dark backdrop — soft depth, not flat black / loud neon
        "bg-[radial-gradient(ellipse_90%_70%_at_50%_0%,rgb(18_28_36/0.95),transparent_58%),radial-gradient(ellipse_60%_50%_at_80%_90%,color-mix(in_srgb,var(--color-accent2)_8%,transparent),transparent_55%),radial-gradient(ellipse_50%_40%_at_10%_70%,color-mix(in_srgb,var(--color-accent)_7%,transparent),transparent_50%),linear-gradient(180deg,#05070a_0%,#080b10_45%,#050608_100%)]",
      ].join(" ")}
      data-testid="bubbles-canvas"
      role="application"
      aria-label="Bubbles layout"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget && pathIds.length > 0 && !recordsPanel) goBack();
      }}
    >
      <canvas
        ref={glCanvasRef}
        className="pointer-events-none absolute inset-0 z-0 h-full w-full"
        aria-hidden
      />

      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-wrap items-center justify-between gap-2.5 p-3.5">
        <nav
          className="pointer-events-auto flex flex-wrap items-center gap-1.5 text-sm text-white/85"
          aria-label="Breadcrumb"
        >
          {breadcrumbParts.map((part, i) => (
            <React.Fragment key={`${part.id}-${i}`}>
              {i > 0 ? <span className="text-white/40">›</span> : null}
              <button
                type="button"
                className={[
                  "rounded-full border border-white/20 px-3.5 py-1.5 text-[13px] backdrop-blur-md transition-colors duration-100",
                  i === breadcrumbParts.length - 1
                    ? "bg-white/16 text-white"
                    : "bg-white/8 text-white/85 hover:bg-white/14 active:bg-white/18",
                ].join(" ")}
                disabled={i === breadcrumbParts.length - 1}
                aria-label={i === 0 ? "Back to Everything" : `Go to ${part.label}`}
                onClick={() => {
                  if (i === 0) {
                    setPathIds([]);
                    setRecordsPanel(null);
                    return;
                  }
                  setPathIds(pathIds.slice(0, i));
                  setRecordsPanel(null);
                }}
              >
                {part.label}
              </button>
            </React.Fragment>
          ))}
          {pathIds.length > 0 ? (
            <HudTip tip="Return to Everything">
              <button
                type="button"
                className="btn ghost icon-only sm"
                aria-label="Back"
                onClick={goBack}
              >
                <ArrowLeft size={18} strokeWidth={2} aria-hidden />
              </button>
            </HudTip>
          ) : null}
        </nav>
        <form
          className="pointer-events-auto relative min-w-[180px] max-w-[320px] flex-1"
          onSubmit={submitSearch}
        >
          <Search
            size={16}
            strokeWidth={2}
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-white/70"
            aria-hidden
          />
          <label className="sr-only" htmlFor="bubbles-search-input">
            Search bubbles
          </label>
          <input
            id="bubbles-search-input"
            className="w-full rounded-full border border-white/20 bg-white/8 py-2.5 pl-[38px] pr-4 text-sm text-white outline-none backdrop-blur-[14px] placeholder:text-white/45"
            value={searchDraft}
            onChange={(e) => setSearchDraft(e.target.value)}
            placeholder="Search bubbles… try rain or btc"
            autoComplete="off"
            aria-label="Search bubbles"
          />
        </form>
      </div>

      <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex flex-wrap items-center justify-between gap-2 px-4 text-xs text-white/60">
        <span className="pointer-events-none">
          {pathIds.length > 0
            ? "Tap a bubble for details · Tap outside or Esc to go back"
            : "Drag to throw · Tap to open · Drop on the middle to pin"}
          {status ? ` · ${status}` : ""}
        </span>
        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
          <div
            className="flex flex-wrap gap-1 rounded-full border border-white/20 bg-black/30 p-1 backdrop-blur-md"
            role="group"
            aria-label="Bubble sort"
          >
            {BUBBLE_SORT_MODES.map((mode) => (
              <button
                key={mode}
                type="button"
                className={[
                  "rounded-full px-2.5 py-1 text-[11px] transition-colors duration-100",
                  bubbleSortMode === mode
                    ? "bg-white/20 text-white"
                    : "text-white/70 hover:bg-white/10 hover:text-white active:bg-white/14",
                ].join(" ")}
                aria-pressed={bubbleSortMode === mode}
                onClick={() => onBubbleSortModeChange(mode)}
              >
                {BUBBLE_SORT_MODE_LABELS[mode]}
              </button>
            ))}
          </div>
          <HudTip tip="Open Settings › Appearance to leave Bubbles">
            <button
              type="button"
              className="rounded-full border border-white/25 px-2.5 py-1 text-[11px] text-white/80 transition-colors duration-100 hover:bg-white/10 active:bg-white/14"
              onClick={onOpenSettingsAppearance}
              aria-label="Open Settings Appearance to change new tab layout"
            >
              Layout…
            </button>
          </HudTip>
        </div>
      </div>

      <div
        className={["absolute inset-0 z-[1]", fieldMotionClass].join(" ")}
        data-zoom-phase={zoomPhase}
      >
        {useCssFallback
          ? bodiesForDom.map((body) => (
              <BubblesCssFallbackOrb
                key={`fb-${body.id}`}
                body={body}
                hidden={recordsPanel?.nodeId === body.id || focusBubbleId === body.id}
              />
            ))
          : null}

        {bodiesForDom.map((body) => (
          <BubblesOrbOverlay
            key={body.id}
            body={body}
            ariaLabel={tipForBody(body)}
            hidden={recordsPanel?.nodeId === body.id}
            bindRef={bindOrbRef}
            onPointerDown={onPointerDownBody}
            onPointerMove={onPointerMoveBody}
            onPointerUp={onPointerUpBody}
            onPointerCancel={() => {
              dragRef.current = null;
            }}
            onKeyActivate={activateBody}
          />
        ))}
      </div>

      {recordsPanel ? (
        <BubblesRecordsPanel
          panel={recordsPanel}
          parentLabel={
            breadcrumbParts.length > 1
              ? breadcrumbParts[breadcrumbParts.length - 1]?.label
              : undefined
          }
          onClose={closeRecordsPanel}
          onTogglePin={onTogglePin}
          onMoreImportant={(id) => nudgeRank(id, 0.25)}
          onLessImportant={(id) => nudgeRank(id, -0.25)}
        />
      ) : null}
    </div>
  );
}
