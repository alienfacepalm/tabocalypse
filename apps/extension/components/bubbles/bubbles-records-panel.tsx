import { CheckSquare, ExternalLink, NotebookPen, Square, X } from "lucide-react";
import React, { useEffect, useState } from "react";
import type { IBubbleRecord, IBubbleRecordsPanelState } from "../../lib/bubbles/bubbles-types";
import { WeatherConditionIcon } from "../../lib/weather/weather-condition-icon";
import { HudTip } from "../hud-tip";

export interface IBubblesRecordsPanelProps {
  panel: IBubbleRecordsPanelState;
  onClose: () => void;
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
        className="h-[18px] w-[18px] shrink-0 border border-border bg-surface2 object-contain"
      />
    );
  }
  if (record.kind === "todo") {
    return record.done ? (
      <CheckSquare size={18} strokeWidth={2} className="shrink-0 text-accent" aria-hidden />
    ) : (
      <Square size={18} strokeWidth={2} className="shrink-0 text-muted" aria-hidden />
    );
  }
  if (record.kind === "note") {
    return <NotebookPen size={18} strokeWidth={2} className="shrink-0 text-accent2" aria-hidden />;
  }
  return <ExternalLink size={18} strokeWidth={2} className="shrink-0 text-muted" aria-hidden />;
}

/**
 * Frosted-glass records sheet that morphs from a leaf orb.
 * All styling is Tailwind utilities (backdrop-blur for frost — no custom CSS file).
 */
export function BubblesRecordsPanel({ panel, onClose }: IBubblesRecordsPanelProps) {
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    const id = requestAnimationFrame(() => setExpanded(true));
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
  const shellStyle: React.CSSProperties = expanded
    ? {
        left: "50%",
        top: "50%",
        width: "min(420px, calc(100% - 2rem))",
        height: "min(520px, calc(100% - 6rem))",
        transform: "translate(-50%, -50%)",
        borderRadius: "0px",
      }
    : {
        left: origin.x,
        top: origin.y,
        width: origin.width,
        height: origin.height,
        transform: "translate(0, 0)",
        borderRadius: "9999px",
      };

  return (
    <div
      className="absolute inset-0 z-30"
      role="dialog"
      aria-modal="true"
      aria-label={`${panel.label} records`}
      data-testid="bubbles-records-panel"
    >
      <button
        type="button"
        className={[
          "absolute inset-0 border-0 bg-black/45 transition-opacity duration-300",
          expanded ? "opacity-100" : "opacity-0",
        ].join(" ")}
        aria-label="Close records panel"
        onClick={onClose}
      />
      <div
        className={[
          "absolute flex flex-col overflow-hidden border-2 border-accent",
          "bg-[linear-gradient(168deg,rgb(255_255_255/0.14)_0%,rgb(255_255_255/0.04)_40%,rgb(0_0_0/0.35)_100%),rgb(5_5_5/0.55)]",
          "shadow-[0_28px_48px_-12px_rgb(0_0_0/0.75),inset_0_1px_0_rgb(255_255_255/0.22)]",
          "backdrop-blur-xl backdrop-saturate-150",
          "transition-[left,top,width,height,transform,border-radius] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]",
        ].join(" ")}
        style={shellStyle}
      >
        <header
          className={[
            "flex items-center justify-between gap-2 border-b-2 border-accent/70 px-4 py-3",
            "transition-opacity duration-300",
            expanded ? "opacity-100" : "opacity-0",
          ].join(" ")}
        >
          <div className="min-w-0">
            <p className="m-0 font-display text-[0.65rem] font-bold uppercase tracking-widest text-accent">
              Records
            </p>
            <h2 className="m-0 truncate font-display text-lg font-bold text-text">{panel.label}</h2>
          </div>
          <HudTip tip="Collapse back into the bubble">
            <button
              type="button"
              className="btn ghost icon-only sm"
              aria-label="Close records and return to bubble"
              onClick={onClose}
            >
              <X size={18} strokeWidth={2} aria-hidden />
            </button>
          </HudTip>
        </header>

        <ul
          className={[
            "hud-scrollbar m-0 flex min-h-0 list-none flex-col gap-2 overflow-y-auto px-3 py-3",
            "transition-opacity duration-300 delay-100",
            expanded ? "opacity-100" : "opacity-0",
          ].join(" ")}
        >
          {panel.records.length === 0 ? (
            <li className="border border-border bg-surface/40 px-3 py-4 text-sm text-muted">
              No records in this bubble yet.
            </li>
          ) : (
            panel.records.map((record) => {
              const rowClass =
                "flex w-full items-start gap-3 border border-border bg-surface/50 px-3 py-2.5 text-left transition-colors duration-100 hover:border-accent hover:bg-surface2/70 active:bg-surface2";
              const inner = (
                <>
                  <RecordIcon record={record} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-display text-[0.78rem] font-bold uppercase tracking-wide text-text">
                      {record.title}
                    </span>
                    {record.subtitle ? (
                      <span className="mt-0.5 block truncate font-sans text-[0.72rem] normal-case tracking-normal text-muted">
                        {record.subtitle}
                      </span>
                    ) : null}
                    {record.body && record.kind === "note" ? (
                      <span className="mt-2 block whitespace-pre-wrap font-sans text-[0.78rem] font-normal normal-case leading-snug tracking-normal text-text/90">
                        {record.body}
                      </span>
                    ) : null}
                  </span>
                  {record.url ? (
                    <ExternalLink
                      size={16}
                      strokeWidth={2}
                      className="mt-0.5 shrink-0 text-accent"
                      aria-hidden
                    />
                  ) : null}
                </>
              );
              return (
                <li key={record.id}>
                  {record.url ? (
                    <a
                      className={rowClass}
                      href={record.url}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`Open ${record.title}`}
                    >
                      {inner}
                    </a>
                  ) : (
                    <div className={rowClass}>{inner}</div>
                  )}
                </li>
              );
            })
          )}
        </ul>
      </div>
    </div>
  );
}
