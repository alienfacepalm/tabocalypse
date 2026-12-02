# Bubbles v1 critique (why the redo)

Owner feedback on PR #32: “This is pretty bad, think harder” / “All of it, redo it properly.”

## What looked cheap

1. **Fake glass** — stacked CSS radial gradients read as glossy buttons, not soap/glass orbs. No Fresnel rim that tightens at the edge, no thin-film hue shift, no refraction of the backdrop, no soft contact shadow on a ground plane.
2. **Scattered chaos** — attraction points pushed high-priority bubbles upward-center but the field still felt random; no clear hierarchy of “important = center + large.”
3. **Jittery physics** — variable `dt`, constant float force, soft collisions without rest sleep → perpetual micro-motion and occasional overlap flashes.
4. **Expand was a swap** — clicking a group replaced the body list with no zoom, no sibling recede/blur, no “entering the bubble” beat.
5. **Prototype chrome** — hard HUD badges (“WEATHER HERO”) and flat form chrome competed with the field instead of sitting in ambient dark UI.
6. **React every frame** — `setState` of all bodies each rAF fought 60fps and made the glass look stuttery.
7. **No manual priority** — scoring existed but users could not pin/boost; search only remapped numbers, no visual highlight pull-forward.
8. **Static screenshots sold CSS blobs** — evidence reinforced the wrong bar (flat gradients), not photoreal volume.

## Redesign bar (v2)

- Lazy WebGL soap shader (Fresnel, iridescence, specular, env refraction, contact shadow) + crisp DOM labels; CSS orb fallback if GL unavailable / reduced motion prefers static.
- Fixed-timestep sim, priority **slots** (center = most important), soft collisions, settle-to-rest, throw momentum, idle drift, `prefers-reduced-motion`.
- Zoom into group (siblings blur/recede), breadcrumb + Esc / outside click, leaf → frosted records morph, glanceables, live search highlight, pin/boost stored in settings.
