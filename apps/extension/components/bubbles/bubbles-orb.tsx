import React from "react";
import type { IBubbleBody } from "../../lib/bubbles/bubbles-types";
import { WeatherConditionIcon } from "../../lib/weather/weather-condition-icon";

/** Tint recipes for glass orbs — CSS variables keep long gradients readable. */
const ACCENT_VARS: readonly React.CSSProperties[] = [
  {
    ["--bubble-tint" as string]: "var(--color-accent)",
    ["--bubble-tint2" as string]: "var(--color-accent2)",
    ["--bubble-tint3" as string]: "var(--color-accent3)",
  },
  {
    ["--bubble-tint" as string]: "var(--color-accent2)",
    ["--bubble-tint2" as string]: "var(--color-accent)",
    ["--bubble-tint3" as string]: "var(--color-accent3)",
  },
  {
    ["--bubble-tint" as string]:
      "color-mix(in srgb, var(--color-accent) 55%, var(--color-accent2))",
    ["--bubble-tint2" as string]: "var(--color-accent2)",
    ["--bubble-tint3" as string]: "var(--color-accent3)",
  },
  {
    ["--bubble-tint" as string]: "var(--color-accent3)",
    ["--bubble-tint2" as string]: "var(--color-accent)",
    ["--bubble-tint3" as string]: "var(--color-accent2)",
  },
  {
    ["--bubble-tint" as string]: "color-mix(in srgb, var(--color-accent2) 60%, white)",
    ["--bubble-tint2" as string]: "var(--color-accent2)",
    ["--bubble-tint3" as string]: "var(--color-accent)",
  },
];

const ORB_SHELL =
  "absolute left-0 top-0 z-10 isolate flex cursor-grab touch-none flex-col items-center justify-center overflow-hidden rounded-full border-0 px-2 text-center font-display text-[0.68rem] font-bold uppercase leading-tight tracking-wide text-text will-change-transform " +
  "bg-[radial-gradient(ellipse_38%_30%_at_30%_26%,rgb(255_255_255/0.95)_0%,rgb(255_255_255/0.45)_28%,transparent_58%),radial-gradient(ellipse_22%_16%_at_68%_22%,rgb(255_255_255/0.4)_0%,transparent_70%),radial-gradient(circle_at_72%_74%,color-mix(in_srgb,var(--bubble-tint2)_55%,transparent)_0%,transparent_42%),radial-gradient(circle_at_22%_78%,color-mix(in_srgb,var(--bubble-tint)_40%,transparent)_0%,transparent_38%),radial-gradient(circle_at_48%_42%,color-mix(in_srgb,var(--bubble-tint3)_28%,rgb(255_255_255/0.22))_0%,color-mix(in_srgb,var(--bubble-tint)_18%,rgb(255_255_255/0.08))_42%,color-mix(in_srgb,var(--bubble-tint2)_22%,rgb(0_0_0/0.28))_78%,rgb(0_0_0/0.42)_100%)] " +
  "shadow-[0_22px_34px_-10px_rgb(0_0_0/0.62),0_8px_14px_-6px_color-mix(in_srgb,var(--bubble-tint)_35%,transparent),inset_0_0_0_1.5px_rgb(255_255_255/0.42),inset_0_0_0_3px_color-mix(in_srgb,var(--bubble-tint2)_28%,transparent),inset_0_-16px_28px_rgb(0_0_0/0.28),inset_0_14px_22px_rgb(255_255_255/0.18),inset_-10px_-8px_22px_color-mix(in_srgb,var(--bubble-tint)_25%,transparent),inset_12px_-6px_20px_color-mix(in_srgb,var(--bubble-tint2)_18%,transparent)] " +
  "transition-[filter,box-shadow,opacity] duration-100 " +
  "hover:brightness-105 hover:saturate-105 hover:shadow-[0_26px_40px_-10px_rgb(0_0_0/0.68),0_10px_18px_-6px_color-mix(in_srgb,var(--bubble-tint2)_45%,transparent),inset_0_0_0_1.5px_rgb(255_255_255/0.55),inset_0_0_0_3px_color-mix(in_srgb,var(--bubble-tint2)_40%,transparent),inset_0_-16px_28px_rgb(0_0_0/0.28),inset_0_14px_22px_rgb(255_255_255/0.22),inset_-10px_-8px_22px_color-mix(in_srgb,var(--bubble-tint)_30%,transparent),inset_12px_-6px_20px_color-mix(in_srgb,var(--bubble-tint2)_24%,transparent)] " +
  "active:cursor-grabbing active:opacity-95 active:brightness-95";

const ORB_GROUP_RING =
  "shadow-[0_22px_34px_-10px_rgb(0_0_0/0.62),0_8px_14px_-6px_color-mix(in_srgb,var(--bubble-tint)_35%,transparent),inset_0_0_0_2px_rgb(255_255_255/0.55),inset_0_0_0_5px_color-mix(in_srgb,var(--bubble-tint)_32%,transparent),inset_0_-16px_28px_rgb(0_0_0/0.28),inset_0_14px_22px_rgb(255_255_255/0.18),inset_-10px_-8px_22px_color-mix(in_srgb,var(--bubble-tint)_25%,transparent),inset_12px_-6px_20px_color-mix(in_srgb,var(--bubble-tint2)_18%,transparent)]";

export interface IBubblesOrbProps {
  body: IBubbleBody;
  ariaLabel: string;
  hidden?: boolean;
  onPointerDown: (event: React.PointerEvent, body: IBubbleBody) => void;
  onPointerMove: (event: React.PointerEvent) => void;
  onPointerUp: (event: React.PointerEvent, body: IBubbleBody) => void;
  onPointerCancel: () => void;
}

/**
 * Photoreal glass/soap orb — layered Tailwind arbitrary gradients + nested spans
 * (no custom CSS file, no WebGL). Nested spans stand in for ::before/::after.
 */
export function BubblesOrb({
  body,
  ariaLabel,
  hidden,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
}: IBubblesOrbProps) {
  const size = body.radius * 2;
  const tint = ACCENT_VARS[body.accentIndex % ACCENT_VARS.length] ?? ACCENT_VARS[0]!;
  return (
    <button
      type="button"
      data-bubble-id={body.id}
      className={[ORB_SHELL, body.expandable ? ORB_GROUP_RING : "", hidden ? "invisible" : ""]
        .filter(Boolean)
        .join(" ")}
      style={{
        ...tint,
        width: size,
        height: size,
        transform: `translate(${body.x - body.radius}px, ${body.y - body.radius}px)`,
        textShadow: "0 1px 2px rgb(0 0 0 / 0.55), 0 0 12px rgb(0 0 0 / 0.25)",
      }}
      aria-label={ariaLabel}
      title={ariaLabel}
      aria-hidden={hidden || undefined}
      tabIndex={hidden ? -1 : 0}
      onPointerDown={(e) => onPointerDown(e, body)}
      onPointerMove={onPointerMove}
      onPointerUp={(e) => onPointerUp(e, body)}
      onPointerCancel={onPointerCancel}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute inset-[7%] z-0 rounded-full opacity-[0.38] mix-blend-screen [mask-image:radial-gradient(circle,transparent_58%,#000_72%,#000_88%,transparent_100%)] [-webkit-mask-image:radial-gradient(circle,transparent_58%,#000_72%,#000_88%,transparent_100%)] bg-[conic-gradient(from_210deg,color-mix(in_srgb,var(--bubble-tint)_0%,transparent),color-mix(in_srgb,var(--bubble-tint)_45%,transparent),color-mix(in_srgb,var(--bubble-tint2)_50%,transparent),color-mix(in_srgb,cyan_35%,transparent),color-mix(in_srgb,var(--bubble-tint3)_40%,transparent),color-mix(in_srgb,var(--bubble-tint)_0%,transparent))]"
      />
      <span
        aria-hidden
        className="pointer-events-none absolute left-[22%] top-[16%] z-[1] h-[22%] w-[34%] rounded-full bg-[radial-gradient(ellipse_at_center,rgb(255_255_255/0.95)_0%,rgb(255_255_255/0.35)_40%,transparent_72%)] blur-[0.4px]"
      />
      <span className="relative z-[2] flex max-w-full flex-col items-center gap-0.5 px-1">
        {body.surface?.type === "weather" ? (
          <>
            <WeatherConditionIcon
              code={body.surface.code}
              size={Math.max(22, Math.min(44, Math.round(body.radius * 0.55)))}
            />
            <span className="font-display text-[0.95em] font-bold leading-none tracking-wide [color:color-mix(in_srgb,var(--color-text)_96%,white)]">
              {body.surface.temperatureLabel}
            </span>
            <span className="line-clamp-1 max-w-full font-sans text-[0.55rem] font-normal normal-case tracking-normal [color:color-mix(in_srgb,var(--color-muted)_85%,white)]">
              {body.surface.summary}
            </span>
          </>
        ) : body.surface?.type === "text" ? (
          <>
            <span className="line-clamp-2 max-w-full break-words font-display text-[0.95em] font-bold leading-tight tracking-wide [color:color-mix(in_srgb,var(--color-text)_96%,white)]">
              {body.surface.primary}
            </span>
            {body.surface.secondary ? (
              <span className="line-clamp-1 max-w-full font-sans text-[0.55rem] font-normal normal-case tracking-normal [color:color-mix(in_srgb,var(--color-muted)_85%,white)]">
                {body.surface.secondary}
              </span>
            ) : (
              <span className="line-clamp-1 max-w-full font-sans text-[0.55rem] font-normal normal-case tracking-normal [color:color-mix(in_srgb,var(--color-muted)_85%,white)]">
                {body.label}
              </span>
            )}
          </>
        ) : (
          <span className="line-clamp-3 max-w-full break-words [color:color-mix(in_srgb,var(--color-text)_92%,white)]">
            {body.label}
          </span>
        )}
        {body.expandable ? (
          <span className="mt-0.5 font-sans text-[0.55rem] font-normal normal-case tracking-normal [color:color-mix(in_srgb,var(--color-muted)_80%,white)]">
            {body.kind === "group" ? "group" : "more"}
          </span>
        ) : null}
      </span>
    </button>
  );
}
