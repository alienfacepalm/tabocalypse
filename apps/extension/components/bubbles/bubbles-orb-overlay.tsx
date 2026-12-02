import { Pin } from "lucide-react";
import React from "react";
import type { IBubbleBody } from "../../lib/bubbles/bubbles-types";
import { WeatherConditionIcon } from "../../lib/weather/weather-condition-icon";

export interface IBubblesOrbOverlayProps {
  body: IBubbleBody;
  ariaLabel: string;
  hidden?: boolean;
  onPointerDown: (event: React.PointerEvent, body: IBubbleBody) => void;
  onPointerMove: (event: React.PointerEvent) => void;
  onPointerUp: (event: React.PointerEvent, body: IBubbleBody) => void;
  onPointerCancel: () => void;
  onKeyActivate: (body: IBubbleBody) => void;
  /** Ref callback so the canvas can write transforms without React state. */
  bindRef?: (id: string, el: HTMLButtonElement | null) => void;
}

/**
 * Crisp DOM label chip sitting on top of the WebGL (or CSS fallback) orb.
 * Hit target for drag / click / keyboard.
 */
export function BubblesOrbOverlay({
  body,
  ariaLabel,
  hidden,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  onKeyActivate,
  bindRef,
}: IBubblesOrbOverlayProps) {
  const size = body.radius * 2;
  return (
    <button
      type="button"
      ref={(el) => bindRef?.(body.id, el)}
      data-bubble-id={body.id}
      className={[
        "absolute left-0 top-0 z-10 flex cursor-grab touch-none flex-col items-center justify-center",
        "rounded-full border-0 bg-transparent px-2 text-center outline-none",
        "font-display text-[0.68rem] font-bold uppercase leading-tight tracking-wide text-text",
        "transition-[filter,opacity] duration-150",
        "hover:brightness-110 active:cursor-grabbing active:brightness-95",
        "focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-transparent",
        hidden ? "invisible pointer-events-none" : "",
        body.dimmed ? "opacity-45" : "",
        body.matched
          ? "drop-shadow-[0_0_12px_color-mix(in_srgb,var(--color-accent)_70%,transparent)]"
          : "",
      ]
        .filter(Boolean)
        .join(" ")}
      style={{
        width: size,
        height: size,
        transform: `translate(${body.x - body.radius}px, ${body.y - body.radius}px)`,
        textShadow: "0 1px 3px rgb(0 0 0 / 0.75), 0 0 14px rgb(0 0 0 / 0.35)",
      }}
      aria-label={ariaLabel}
      aria-pressed={body.expandable ? undefined : undefined}
      tabIndex={hidden ? -1 : 0}
      onPointerDown={(e) => onPointerDown(e, body)}
      onPointerMove={onPointerMove}
      onPointerUp={(e) => onPointerUp(e, body)}
      onPointerCancel={onPointerCancel}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onKeyActivate(body);
        }
      }}
    >
      {body.pinned ? (
        <Pin
          size={12}
          strokeWidth={2.5}
          className="absolute right-[18%] top-[16%] text-accent drop-shadow"
          aria-hidden
        />
      ) : null}
      <span className="relative z-[2] flex max-w-full flex-col items-center gap-0.5 px-1">
        {body.surface?.type === "weather" ? (
          <>
            <WeatherConditionIcon
              code={body.surface.code}
              size={Math.max(22, Math.min(44, Math.round(body.radius * 0.5)))}
            />
            <span className="font-display text-[1.05em] font-bold leading-none tracking-wide normal-case">
              {body.surface.temperatureLabel}
            </span>
            <span className="line-clamp-1 max-w-full font-sans text-[0.55rem] font-normal normal-case tracking-normal text-white/75">
              {body.hero || body.expandable
                ? `${body.label} · ${body.surface.summary}`
                : body.glance || body.surface.summary}
            </span>
          </>
        ) : body.surface?.type === "text" ? (
          <>
            <span className="line-clamp-2 max-w-full break-words text-[0.95em] leading-tight">
              {body.label}
            </span>
            <span className="line-clamp-1 max-w-full font-sans text-[0.55rem] font-normal normal-case tracking-normal text-white/75">
              {body.glance || body.surface.primary}
              {body.surface.secondary ? ` · ${body.surface.secondary}` : ""}
            </span>
          </>
        ) : (
          <>
            <span className="line-clamp-2 max-w-full break-words">{body.label}</span>
            {body.glance ? (
              <span className="line-clamp-1 max-w-full font-sans text-[0.55rem] font-normal normal-case tracking-normal text-white/75">
                {body.glance}
              </span>
            ) : null}
          </>
        )}
      </span>
    </button>
  );
}
