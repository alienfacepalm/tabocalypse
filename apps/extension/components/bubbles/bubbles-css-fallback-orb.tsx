import React from "react";
import type { IBubbleBody } from "../../lib/bubbles/bubbles-types";

/**
 * CSS orb used only when WebGL is unavailable. Still layered glass, but not the
 * photoreal path — labels render in the shared overlay.
 */
export function BubblesCssFallbackOrb({ body, hidden }: { body: IBubbleBody; hidden?: boolean }) {
  if (hidden) return null;
  const size = body.radius * 2;
  return (
    <div
      aria-hidden
      className={[
        "pointer-events-none absolute left-0 top-0 -z-0 rounded-full",
        "bg-[radial-gradient(ellipse_40%_32%_at_30%_28%,rgb(255_255_255/0.85),transparent_55%),radial-gradient(circle_at_70%_70%,color-mix(in_srgb,var(--color-accent2)_40%,transparent),transparent_50%),radial-gradient(circle_at_50%_45%,rgb(255_255_255/0.12),rgb(0_0_0/0.45))]",
        "shadow-[0_18px_28px_-12px_rgb(0_0_0/0.7),inset_0_0_0_1px_rgb(255_255_255/0.35)]",
        body.dimmed ? "opacity-40" : "opacity-90",
        body.matched ? "ring-2 ring-accent" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      style={{
        width: size,
        height: size,
        transform: `translate(${body.x - body.radius}px, ${body.y - body.radius}px)`,
      }}
      data-bubble-fallback={body.id}
    />
  );
}
