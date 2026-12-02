# Bubbles new-tab layout (v2 redesign)

Experimental physics layout for Tabocalypse’s new tab. Toggle under **Settings › Appearance › New tab layout**.

See also the v1 postmortem: [`BUBBLES-CRITIQUE.md`](BUBBLES-CRITIQUE.md).

<p align="center"><img src="../assets/screenshots/bubbles-overview.png" alt="Bubbles v2: WebGL soap orbs with Weather hero at center" width="820"></p>

<p align="center"><img src="../assets/screenshots/bubbles-expanded-todo.png" alt="Bubbles v2: zoomed into To-do group" width="820"></p>

<p align="center"><img src="../assets/screenshots/bubbles-weather-records.png" alt="Bubbles v2: frosted Weather records panel" width="820"></p>

## Why a layout mode (not a theme)

Theme settings only change palette/chrome. Bubbles is `newTabLayout: "hud" | "bubbles"` — a built-in surface, not a signed theme suite.

## Architecture

```mermaid
flowchart TB
  APP[newtab/app.tsx]
  CAN[BubblesCanvas]
  MOD[bubbles-model]
  PHY[bubbles-physics fixed dt]
  GL[bubbles-gl-renderer lazy WebGL2]
  DOM[BubblesOrbOverlay DOM labels]
  CSS[CSS fallback orbs]
  APP --> CAN
  CAN --> MOD
  CAN --> PHY
  CAN --> GL
  CAN --> DOM
  GL -.->|init fail| CSS
  MOD --> SS[settings + pins]
  MOD -->|Open-Meteo| WX[Weather]
```

| Layer    | Role                                                                                                      |
| -------- | --------------------------------------------------------------------------------------------------------- |
| Model    | Every enabled widget → bubble tree; Weather hero surface; glanceables                                     |
| Priority | Documented score + spiral **slots** (center = most important) + `bubblePinnedIds`                         |
| Physics  | Fixed 1/60s step, soft collisions, sleep, throw, idle drift, reduced-motion snap                          |
| WebGL    | Raymarched soap spheres: Fresnel, thin-film iridescence, specular, env refraction, contact shadow, wobble |
| DOM      | Crisp labels / icons / hit targets on top of GL                                                           |
| UX       | Zoom into groups (siblings blur), breadcrumb + Esc, leaf → frosted records, live search, pin              |

## Scoring function

```
score = clamp(base(groupKind) + pinBoost?0.18 + itemSignal)
score = applySearchBoost(score, label, query)
```

Weather base ≈ 0.96. Sorted desc → spiral slots (`prioritySlotForIndex`). Size from `radiusForPriority`.

Manual pin: pin control on the records panel writes `bubblePinnedIds` (synced).

## Photoreal glass

Lazy WebGL2 after first paint (`tryCreateBubblesGlRenderer`). If compile/context fails → CSS fallback orbs. Labels always DOM.

## Interactions

- Drag / throw with momentum; click opens
- Group → zoom transition then child field
- Leaf → morph to frosted records (`backdrop-blur`)
- Search highlights matches and pulls them forward; misses dim
- Esc / Back / empty backdrop → up one level
- `prefers-reduced-motion`: snap slots, skip zoom fluff

## Settings

- `newTabLayout`
- `bubblePinnedIds: string[]`
