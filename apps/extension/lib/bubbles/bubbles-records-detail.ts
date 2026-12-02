import { getNavigatorFormattingLocale } from "../locale-units";
import { formatTemperatureValue } from "../weather/format-weather-temperature";
import type { IWeatherForecast } from "../weather/fetch-weather";
import type { TWeatherTemperatureUnit } from "../weather/weather-units";
import type {
  IBubbleRecord,
  IBubbleRecordsPanelState,
  IBubbleWeatherDaysDetail,
  IBubbleWeatherNowDetail,
  TBubbleRecordDetail,
} from "./bubbles-types";

function formatHourLabel(time: string, locale: string): string {
  const d = new Date(time);
  if (Number.isNaN(d.getTime())) return time.slice(11, 16) || time;
  return d.toLocaleTimeString(locale, { hour: "numeric" });
}

export function buildWeatherNowDetail(
  forecast: IWeatherForecast,
  temperatureUnit: TWeatherTemperatureUnit,
  locale?: string,
): IBubbleWeatherNowDetail {
  const loc = locale ?? getNavigatorFormattingLocale();
  const tempLabel = formatTemperatureValue(forecast.current.temperature, temperatureUnit, loc);
  const feelsLabel =
    forecast.current.feelsLike != null
      ? formatTemperatureValue(forecast.current.feelsLike, temperatureUnit, loc)
      : undefined;
  const firstDay = forecast.daily[0];
  const hiLabel = firstDay
    ? formatTemperatureValue(firstDay.high, temperatureUnit, loc)
    : undefined;
  const loLabel = firstDay
    ? formatTemperatureValue(firstDay.low, temperatureUnit, loc)
    : undefined;
  const windLabel =
    forecast.current.windSpeed != null ? `${Math.round(forecast.current.windSpeed)}` : undefined;
  const humidityLabel =
    forecast.current.relativeHumidityPercent != null
      ? `${Math.round(forecast.current.relativeHumidityPercent)}%`
      : undefined;

  const hourly = (forecast.hourly ?? []).slice(0, 8).map((row, index) => ({
    label: index === 0 ? "Now" : formatHourLabel(row.time, loc),
    tempLabel: formatTemperatureValue(row.temperature, temperatureUnit, loc).replace(
      /[°CF]$/i,
      "",
    ),
    weatherCode: row.code,
  }));

  return {
    kind: "weatherNow",
    tempLabel: tempLabel.replace(/[°CF]$/i, ""),
    summary: forecast.current.summary,
    feelsLabel,
    hiLabel,
    loLabel,
    windLabel,
    humidityLabel,
    weatherCode: forecast.current.code,
    hourly,
  };
}

export function buildWeatherDaysDetail(
  forecast: IWeatherForecast,
  temperatureUnit: TWeatherTemperatureUnit,
  locale?: string,
): IBubbleWeatherDaysDetail {
  const loc = locale ?? getNavigatorFormattingLocale();
  return {
    kind: "weatherDays",
    days: forecast.daily.slice(0, 10).map((day, index) => ({
      label: index === 0 ? "Today" : day.date.slice(5) || day.date,
      weatherCode: day.code,
      hi: day.high,
      lo: day.low,
      hiLabel: formatTemperatureValue(day.high, temperatureUnit, loc).replace(/[°CF]$/i, ""),
      loLabel: formatTemperatureValue(day.low, temperatureUnit, loc).replace(/[°CF]$/i, ""),
    })),
  };
}

/** Convenience: current-conditions detail (alias used by canvas). */
export function buildWeatherPanelDetail(
  forecast: IWeatherForecast,
  temperatureUnit: TWeatherTemperatureUnit,
  locale?: string,
): IBubbleWeatherNowDetail {
  return buildWeatherNowDetail(forecast, temperatureUnit, locale);
}

function parseWeatherNowFromRecords(records: IBubbleRecord[]): IBubbleWeatherNowDetail | null {
  const nowRow = records.find(
    (r) =>
      r.id === "weather:now" ||
      r.id === "weather:right-now" ||
      r.id.startsWith("weather:now") ||
      r.title === "Right now",
  );
  if (!nowRow) return null;
  const sub = nowRow.subtitle ?? "";
  const tempMatch = /(-?\d+(?:\.\d+)?)[°]?/.exec(sub) ?? /(-?\d+(?:\.\d+)?)[°]?/.exec(nowRow.title);
  const summaryMatch = /·\s*([^·]+)/.exec(sub);
  const feelsMatch = /Feels\s+([^·]+)/i.exec(sub);
  const humidMatch = /(\d+)%\s*humidity/i.exec(sub);
  const windMatch = /Wind\s+([^·]+)/i.exec(sub);
  return {
    kind: "weatherNow",
    tempLabel: (tempMatch?.[1] ?? nowRow.title).replace(/[°CF]$/i, ""),
    summary: summaryMatch?.[1]?.trim() ?? "",
    feelsLabel: feelsMatch?.[1]?.trim(),
    windLabel: windMatch?.[1]?.trim(),
    humidityLabel: humidMatch ? `${humidMatch[1]}%` : undefined,
    weatherCode: nowRow.weatherCode ?? 0,
  };
}

function parseWeatherDaysFromRecords(records: IBubbleRecord[]): IBubbleWeatherDaysDetail | null {
  const dayRows = records.filter((r) => r.id.startsWith("weather:day:"));
  if (dayRows.length === 0) return null;
  const days = dayRows.map((row, index) => {
    const titleParts = row.title.split("·").map((s) => s.trim());
    const dateLabel = titleParts[0] || row.title;
    const hiMatch = /High\s+([-\d.]+)/i.exec(row.subtitle ?? "");
    const loMatch = /Low\s+([-\d.]+)/i.exec(row.subtitle ?? "");
    const hi = hiMatch ? Number.parseFloat(hiMatch[1]!) : 0;
    const lo = loMatch ? Number.parseFloat(loMatch[1]!) : 0;
    return {
      label: index === 0 ? "Today" : dateLabel,
      weatherCode: row.weatherCode ?? 0,
      hi,
      lo,
      hiLabel: hiMatch?.[1] ?? "—",
      loLabel: loMatch?.[1] ?? "—",
    };
  });
  return { kind: "weatherDays", days };
}

/** Resolve panel detail from explicit payload or legacy weather record rows. */
export function resolveRecordsPanelDetail(
  panel: IBubbleRecordsPanelState,
): TBubbleRecordDetail | null {
  if (panel.detail && panel.detail.kind !== "generic") {
    return panel.detail;
  }
  if (
    panel.nodeId.includes("weather") ||
    panel.records.some((r) => r.id.startsWith("weather:"))
  ) {
    if (panel.nodeId.includes("ten-day") || panel.nodeId.includes("10day")) {
      return parseWeatherDaysFromRecords(panel.records);
    }
    return parseWeatherNowFromRecords(panel.records);
  }
  return panel.detail?.kind === "generic" ? panel.detail : null;
}

export function mergeWeatherPanelDetails(panel: IBubbleRecordsPanelState): {
  now: IBubbleWeatherNowDetail | null;
  days: IBubbleWeatherDaysDetail | null;
} {
  const resolved = resolveRecordsPanelDetail(panel);
  let now: IBubbleWeatherNowDetail | null = null;
  let days: IBubbleWeatherDaysDetail | null = null;

  if (resolved?.kind === "weatherNow") {
    now = resolved;
    days = parseWeatherDaysFromRecords(panel.records);
  } else if (resolved?.kind === "weatherDays") {
    days = resolved;
    now = parseWeatherNowFromRecords(panel.records);
  } else {
    now = parseWeatherNowFromRecords(panel.records);
    days = parseWeatherDaysFromRecords(panel.records);
  }

  if (panel.detail?.kind === "weatherNow") {
    now = { ...panel.detail, hourly: panel.detail.hourly ?? now?.hourly };
  }
  if (panel.detail?.kind === "weatherDays") {
    days = panel.detail;
  }

  return { now, days };
}
