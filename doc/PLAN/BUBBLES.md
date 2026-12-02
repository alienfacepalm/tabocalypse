# Bubbles new-tab layout (prototype)

Exploratory physics layout for Tabocalypse’s new tab. Toggle under **Settings › Appearance › New tab layout**.

<p align="center"><img src="../assets/screenshots/bubbles-overview.png" alt="Bubbles prototype: Weather hero orb (icon + temperature) among widget bubbles" width="820"></p>

<p align="center"><img src="../assets/screenshots/bubbles-weather-records.png" alt="Bubbles prototype: frosted Weather records panel with now + multi-day forecast" width="820"></p>

<p align="center"><img src="../assets/screenshots/bubbles-expanded-todo.png" alt="Bubbles prototype expanded To-do group with priority-sized sub-bubbles" width="820"></p>

## Architecture (how Tabocalypse is organized today)

```mermaid
flowchart TB
  subgraph surfaces [Extension surfaces]
    NT[newtab/main.tsx]
    APP[newtab/app.tsx]
    BG[background.ts]
  end
  subgraph settings [Settings]
    SS[lib/settings.ts]
    SYNC[storage.sync mirror]
    LOCAL[storage.local]
  end
  subgraph theme [Appearance today]
    TH[lib/theme.ts CSS vars]
    PAL[Dark/Light + palettes + uiShape]
  end
  subgraph hud [Classic HUD]
    CAN[hud-canvas]
    PAN[DraggableHudPanel widgets]
  end
  subgraph bubbles [Bubbles prototype]
    LAY[newTabLayout = bubbles]
    MOD[bubbles-model]
    PHY[bubbles-physics]
    UI[BubblesCanvas]
  end
  NT --> APP
  APP --> SS
  SS --> SYNC
  SS --> LOCAL
  APP --> TH
  TH --> PAL
  APP -->|newTabLayout hud| CAN --> PAN
  APP -->|newTabLayout bubbles| UI
  UI --> MOD
  UI --> PHY
  MOD --> SS
  MOD -->|optional| BM[bookmarks / topSites APIs]
  BG -->|alarms + privileged fetch| APP
```

| Layer                 | Role                                                                                                                                                             |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/extension`      | WXT + React new tab, Tailwind UI, MV3 worker                                                                                                                     |
| `packages/plugin-sdk` | Declarative plugin validation (no user JS)                                                                                                                       |
| Theme system          | **Palette / chrome only** (`themeMode`, `themePalette`, `uiShape`, wallpaper). Planned signed **theme suites** (`doc/PLAN/THEME-SUITES.md`) also cannot ship JS. |
| HUD                   | Draggable panels on a 12-col canvas (`hud-layout.ts`)                                                                                                            |
| Importance today      | No first-class ranking store. Proxies: todo done, note pin/recency, `bookmarksStripOrder`, browser topSites order, HUD auto-layout panel priority                |

Bubbles is therefore a **built-in layout mode** (`newTabLayout`), not a CSS palette and not a signed theme-suite pack.

## Design mapping

| Bubble            | Maps to                                                                                                     |
| ----------------- | ----------------------------------------------------------------------------------------------------------- |
| Top-level bubble  | Every enabled `TWidgetKey` (+ plugin deck when imports are enabled)                                         |
| Weather (hero)    | Live Open-Meteo forecast; orb shows Lucide condition icon + temperature; records list now + 10-day forecast |
| Sub-bubble        | Item inside a family (todo, note, bookmark, top site)                                                       |
| Size + attraction | `priority` 0–1 → radius + soft pull toward upper center (Weather ≈ 0.96)                                    |
| Expand            | Click group → children become the active physics set                                                        |
| Open leaf         | Morph into frosted records panel with real rows                                                             |

### Priority signals (prototype)

1. Group base weights (`priorityForGroup`)
2. Todo undone > done
3. Note pinned sticky + freshness
4. List index (bookmarks / top sites)
5. Search filter boost / demote

No new storage keys for manual ranks yet — see open questions.

### Physics choice

**Hand-rolled circle solver** (`bubbles-physics.ts`) instead of Matter.js / d3-force:

- New tab must stay cold-start light; no extra physics package on every open
- Body count is small (≲ 40); O(n²) collisions are fine
- Deterministic enough for tests; radii lerp when priority changes

### Photorealistic glass / soap look (Tailwind only)

**Layered Tailwind utilities / arbitrary values** on `BubblesOrb` (multi-stop `bg-[radial-gradient(...)]`, inset `shadow-[...]`, nested spans for iridescent rim + specular). No Bubbles-specific CSS block and **no WebGL**.

| Approach                        | Why / why not for new tab                                                                          |
| ------------------------------- | -------------------------------------------------------------------------------------------------- |
| **Tailwind utilities (chosen)** | Repo rule; one JIT CSS file; no shader compile; ≲40 orbs stay compositor-friendly with `transform` |
| Ad-hoc `@layer` Bubbles CSS     | Avoided so the look lives on the component                                                         |
| WebGL soap shader               | Better refraction, wrong cold-start cost for every new tab                                         |

Accent tints use `--bubble-tint*` variables set via inline style on each orb.

### Leaf → frosted records panel

Clicking a **leaf** morphs the orb into `BubblesRecordsPanel`: Tailwind `backdrop-blur` frosted surface listing records (Weather forecast, to-dos, note bodies, links with favicons, watchlists, …). Close / Esc collapses back.

### Interactions

- Drag to nudge (impulse)
- Click group to expand; click leaf for records panel
- Back chrome control to leave a group
- Filter form (Enter submits) boosts matching labels toward the center
- Appearance control to return to Classic HUD

### Settings plug-in

- Synced field: `newTabLayout: "hud" | "bubbles"` (default `hud`)
- UI: **Settings › Appearance › New tab layout**
- Optional bookmarks / topSites still use existing optional permissions; mocks fill gaps so the prototype is always visible

## Open questions for the owner

1. Should Bubbles replace the HUD for daily use, or stay an alternate “play” mode?
2. Manual ranking UI (drag-to-rank, pin-as-important) vs inferred signals only?
3. Nested depth: one expand level vs recursive zoom with a true camera?
4. Should leaf widgets (Weather, Clock) grow real sub-bubbles (forecast days, alarms)?
5. Keep hand-rolled physics, or adopt Matter.js once the interaction model is locked?
6. Relationship to future signed theme suites — layout token vs built-in only?
