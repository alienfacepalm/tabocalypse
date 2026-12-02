import { NEW_TAB_LAYOUTS, type TNewTabLayout } from "./bubbles-types";

export { NEW_TAB_LAYOUTS, NEW_TAB_LAYOUT_LABELS, type TNewTabLayout } from "./bubbles-types";

/** Validates stored/imported layout mode; unknown values fall back to Classic HUD. */
export function coerceNewTabLayout(raw: unknown, fallback: TNewTabLayout = "hud"): TNewTabLayout {
  if (typeof raw === "string" && (NEW_TAB_LAYOUTS as readonly string[]).includes(raw)) {
    return raw as TNewTabLayout;
  }
  return fallback;
}
