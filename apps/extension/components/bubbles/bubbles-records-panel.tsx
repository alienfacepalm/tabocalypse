import { CheckSquare, ExternalLink, NotebookPen, Pin, Square, X } from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";
import {
  mergeWeatherPanelDetails,
  resolveRecordsPanelDetail,
} from "../../lib/bubbles/bubbles-records-detail";
import type {
  IBubbleRecord,
  IBubbleRecordsPanelState,
  IBubbleWeatherDaysDetail,
  IBubbleWeatherNowDetail,
} from "../../lib/bubbles/bubbles-types";
import { WeatherConditionIcon } from "../../lib/weather/weather-condition-icon";
import { HudTip } from "../hud-tip";

export interface IBubblesRecordsPanelProps {
  panel: IBubbleRecordsPanelState;
  parentLabel?: string;
  onClose: () => void;
  onTogglePin?: (nodeId: string) => void;
  onMoreImportant?: (nodeId: string) => void;
  onLessImportant?: (nodeId: string) => void;
}

function RecordIcon({ record }: { record: IBubbleRecord }) {
  if (record.kind === "weather" && typeof record.weatherCode === "number") {
    return <WeatherConditionIcon code={record.weatherCode} size={22} />;
  }
  if (record.faviconUrl) {
    return (
      <img
        src={record.faviconUrl}
        alt=""
        width={18}
        height={18}
        className="h-[18px] w-[18px] shrink-0 rounded-xl border border-white/20 bg-white/10 object-contain"
      />
    );
  }
  if (record.kind === "todo") {
    return record.done ? (
      <CheckSquare size={18} strokeWidth={2} className="shrink-0 text-emerald-300" aria-hidden />
    ) : (
      <Square size={18} strokeWidth={2} className="shrink-0 text-white/60" aria-hidden />
    );
  }
  if (record.kind === "note") {
    return (
      <NotebookPen size={18} strokeWidth={2} className="shrink-0 text-amber-200" aria-hidden />
    );
  }
  return <ExternalLink size={18} strokeWidth={2} className="shrink-0 text-white/55" aria-hidden />;
}

function WeatherNowBody({ detail }: { detail: IBubbleWeatherNowDetail }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3.5">
        <WeatherConditionIcon code={detail.weatherCode} size={72} />
        <div className="text-[56px] font-semibold leading-[1.05] tracking-[-0.03em] text-white">
          {detail.tempLabel}°
        </div>
        <div className="text-sm leading-relaxed text-white/62">
          {detail.summary}
          {detail.hiLabel || detail.loLabel ? (
            <>
              <br />
              {detail.hiLabel ? `H ${detail.hiLabel}` : null}
              {detail.hiLabel && detail.loLabel ? "  ·  " : null}
              {detail.loLabel ? `L ${detail.loLabel}` : null}
            </>
          ) : null}
        </div>
      </div>
      {detail.hourly && detail.hourly.length > 0 ? (
        <div className="mt-1 flex flex-wrap gap-2">
          {detail.hourly.map((h) => (
            <div
              key={`${h.label}-${h.tempLabel}`}
              className="min-w-[48px] flex-1 rounded-[14px] bg-white/[0.07] px-1 py-2 text-center"
            >
              <div className="text-[11px] text-white/62">{h.label}</div>
              <div className="flex justify-center py-0.5">
                <WeatherConditionIcon code={h.weatherCode} size={28} />
              </div>
              <div className="text-sm font-semibold text-white">{h.tempLabel}°</div>
            </div>
          ))}
        </div>
      ) : null}
      <div className="mt-1 flex flex-col">
        {detail.feelsLabel ? (
          <div className="flex items-center justify-between gap-3 border-t border-white/12 py-2.5 text-sm text-white">
            <span className="text-white/62">Feels like</span>
            <span>{detail.feelsLabel}</span>
          </div>
        ) : null}
        {detail.windLabel ? (
          <div className="flex items-center justify-between gap-3 border-t border-white/12 py-2.5 text-sm text-white">
            <span className="text-white/62">Wind</span>
            <span>{detail.windLabel}</span>
          </div>
        ) : null}
        {detail.humidityLabel ? (
          <div className="flex items-center justify-between gap-3 border-t border-white/12 py-2.5 text-sm text-white">
            <span className="text-white/62">Humidity</span>
            <span>{detail.humidityLabel}</span>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function WeatherDaysBody({ detail }: { detail: IBubbleWeatherDaysDetail }) {
  const lo = Math.min(...detail.days.map((d) => d.lo));
  const hi = Math.max(...detail.days.map((d) => d.hi));
  const span = Math.max(1e-6, hi - lo);
  return (
    <div className="flex flex-col">
      {detail.days.map((d, i) => {
        const left = ((d.lo - lo) / span) * 100;
        const right = (1 - (d.hi - lo) / span) * 100;
        return (
          <div
            key={`${d.label}-${i}`}
            className="flex items-center gap-2 border-t border-white/12 py-1.5 text-sm text-white"
          >
            <span className={`w-12 shrink-0 ${i === 0 ? "text-white" : "text-white/62"}`}>
              {d.label}
            </span>
            <WeatherConditionIcon code={d.weatherCode} size={24} />
            <span className="w-[30px] shrink-0 text-right text-white/62">{d.loLabel}°</span>
            <span className="relative h-1.5 min-w-0 flex-1 rounded-sm bg-white/10">
              <span
                className="absolute inset-y-0 rounded-sm bg-gradient-to-r from-sky-300 to-amber-300"
                style={{ left: `${left}%`, right: `${right}%` }}
              />
            </span>
            <span className="w-[30px] shrink-0">{d.hiLabel}°</span>
          </div>
        );
      })}
    </div>
  );
}

function GenericRecords({ records }: { records: IBubbleRecord[] }) {
  if (records.length === 0) {
    return (
      <p className="m-0 rounded-2xl border border-white/15 bg-white/[0.06] px-3 py-4 text-sm text-white/65">
        No records in this bubble yet.
      </p>
    );
  }
  return (
    <ul className="m-0 flex list-none flex-col gap-2 p-0">
      {records.map((record) => {
        const rowClass =
          "flex w-full items-start gap-3 rounded-2xl border border-white/15 bg-white/[0.06] px-3 py-2.5 text-left text-white transition-colors duration-100 hover:border-white/35 hover:bg-white/[0.1] active:bg-white/[0.14]";
        const inner = (
          <>
            <RecordIcon record={record} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[0.95rem] font-semibold tracking-tight">
                {record.title}
              </span>
              {record.subtitle ? (
                <span className="mt-0.5 block truncate text-[0.78rem] text-white/62">
                  {record.subtitle}
                </span>
              ) : null}
              {record.body && record.kind === "note" ? (
                <span className="mt-2 block whitespace-pre-wrap text-[0.85rem] leading-snug text-white/90">
                  {record.body}
                </span>
              ) : null}
            </span>
            {record.url ? (
              <ExternalLink
                size={16}
                strokeWidth={2}
                className="mt-0.5 shrink-0 text-white/70"
                aria-hidden
              />
            ) : null}
          </>
        );
        return (
          <li key={record.id}>
            {record.url ? (
              <a className={rowClass} href={record.url} target="_blank" rel="noreferrer noopener">
                {inner}
              </a>
            ) : (
              <div className={rowClass}>{inner}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Frosted-glass records sheet that morphs from a leaf orb.
 * Bubbles mode uses soft rounded chrome (matches design reference).
 */
export function BubblesRecordsPanel({
  panel,
  parentLabel,
  onClose,
  onTogglePin,
  onMoreImportant,
  onLessImportant,
}: IBubblesRecordsPanelProps) {
  const [open, setOpen] = useState(false);
  const resolvedParent = parentLabel ?? panel.parentLabel;
  const hue = panel.hue ?? panel.accentIndex * 17 + 200;

  const detail = useMemo(() => resolveRecordsPanelDetail(panel), [panel]);
  const weatherBundle = useMemo(() => mergeWeatherPanelDetails(panel), [panel]);

  useEffect(() => {
    setOpen(false);
    const id = requestAnimationFrame(() => {
      requestAnimationFrame(() => setOpen(true));
    });
    return () => cancelAnimationFrame(id);
  }, [panel.nodeId]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const origin = panel.origin;
  const clipClosed = `circle(${Math.max(12, origin.width / 2)}px at ${origin.x + origin.width / 2}px ${origin.y + origin.height / 2}px)`;
  const clipOpen = `circle(150% at ${origin.x + origin.width / 2}px ${origin.y + origin.height / 2}px)`;

  let body: React.ReactNode = <GenericRecords records={panel.records} />;
  if (detail?.kind === "weatherNow") {
    body = <WeatherNowBody detail={detail} />;
  } else if (detail?.kind === "weatherDays") {
    body = <WeatherDaysBody detail={detail} />;
  } else if (
    weatherBundle.now &&
    panel.nodeId.includes("weather") &&
    !panel.nodeId.includes("ten")
  ) {
    body = <WeatherNowBody detail={weatherBundle.now} />;
  } else if (weatherBundle.days && panel.nodeId.includes("ten")) {
    body = <WeatherDaysBody detail={weatherBundle.days} />;
  }

  const pill =
    "appearance-none rounded-full border border-white/22 bg-white/10 px-3.5 py-2 text-[13px] text-white transition-colors duration-100 hover:border-white/40 hover:bg-white/[0.16] active:bg-white/20";

  return (
    <div
      className="absolute inset-0 z-30 flex items-center justify-center p-5"
      role="dialog"
      aria-modal="true"
      aria-label={`${panel.label} records`}
      data-testid="bubbles-records-panel"
      style={{
        background: "rgba(3,5,14,0.42)",
        backdropFilter: "blur(6px)",
        WebkitBackdropFilter: "blur(6px)",
        clipPath: open ? clipOpen : clipClosed,
        transition: "clip-path 560ms cubic-bezier(.2,.8,.2,1)",
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="hud-scrollbar max-h-full w-[min(470px,100%)] overflow-y-auto border border-white/25 p-[26px] text-white shadow-[0_40px_90px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.4)]"
        style={{
          borderRadius: 28,
          background: `linear-gradient(155deg, hsla(${hue},70%,62%,0.28), rgba(255,255,255,0.08) 42%, rgba(255,255,255,0.04))`,
          backdropFilter: "blur(28px) saturate(170%)",
          WebkitBackdropFilter: "blur(28px) saturate(170%)",
          boxShadow: `0 40px 90px rgba(0,0,0,0.55), inset 0 1px 0 rgba(255,255,255,0.4), inset 0 0 40px hsla(${hue},80%,70%,0.08)`,
          transform: open ? "scale(1)" : "scale(0.92)",
          opacity: open ? 1 : 0,
          transition: "transform 520ms cubic-bezier(.2,.8,.2,1), opacity 300ms ease",
        }}
      >
        <div className="mb-1.5 flex items-center justify-between gap-3">
          <span className="text-[11px] uppercase tracking-[0.1em] text-white/62">
            {(resolvedParent ? `${resolvedParent} · ` : "") + panel.label}
          </span>
          <HudTip tip="Close records">
            <button
              type="button"
              className={`${pill} px-2.5 py-1 text-base`}
              aria-label="Close records and return to bubble"
              onClick={onClose}
            >
              <X size={16} strokeWidth={2} aria-hidden />
            </button>
          </HudTip>
        </div>
        <h2 className="m-0 mb-3.5 text-[28px] font-semibold tracking-[-0.01em] text-white">
          {panel.label}
        </h2>
        {body}
        <div className="mt-[18px] flex flex-wrap gap-2">
          {onTogglePin ? (
            <button type="button" className={pill} onClick={() => onTogglePin(panel.nodeId)}>
              {panel.pinned ? "Unpin" : "Pin"}
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-white/50">
              <Pin size={14} aria-hidden />
            </span>
          )}
          {onMoreImportant ? (
            <button type="button" className={pill} onClick={() => onMoreImportant(panel.nodeId)}>
              More important
            </button>
          ) : null}
          {onLessImportant ? (
            <button type="button" className={pill} onClick={() => onLessImportant(panel.nodeId)}>
              Less important
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
