import { DEFAULT_STORE_SETTINGS } from "@grocery/shared";

type FormatConfig = { currency: string; locale: string };

// Updated by SettingsProvider once store settings load, so plain functions can format anywhere.
let config: FormatConfig = { currency: DEFAULT_STORE_SETTINGS.currency, locale: DEFAULT_STORE_SETTINGS.locale };
let moneyFormatter = new Intl.NumberFormat(config.locale, { style: "currency", currency: config.currency });

export function configureFormatting(next: FormatConfig) {
  try {
    moneyFormatter = new Intl.NumberFormat(next.locale, { style: "currency", currency: next.currency });
    config = next;
  } catch {
    // Keep the previous formatter if the settings are invalid.
  }
}

export const formatMoney = (value: number) => moneyFormatter.format(value);

export const currencySymbol = () =>
  moneyFormatter.formatToParts(0).find((part) => part.type === "currency")?.value ?? config.currency;

export const formatNumber = (value: number, maxDecimals = 3) =>
  new Intl.NumberFormat(config.locale, { maximumFractionDigits: maxDecimals }).format(value);

export const formatQuantity = (value: number, unit?: string) => `${formatNumber(value)}${unit ? ` ${unit}` : ""}`;

export const formatPercent = (value: number, fromFraction = false) =>
  new Intl.NumberFormat(config.locale, { style: "percent", maximumFractionDigits: 2 }).format(fromFraction ? value : value / 100);

export const formatDate = (value: string | Date) =>
  new Intl.DateTimeFormat(config.locale, { year: "numeric", month: "short", day: "numeric" }).format(new Date(value));

export const formatDateTime = (value: string | Date) =>
  new Intl.DateTimeFormat(config.locale, { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(value));

export const formatTime = (value: string | Date) => new Intl.DateTimeFormat(config.locale, { hour: "numeric", minute: "2-digit" }).format(new Date(value));

/** "2026-12-03" → "Dec 3" (no timezone shift: the string is a calendar day). */
export const formatDay = (day: string, options: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" }) =>
  new Intl.DateTimeFormat(config.locale, options).format(new Date(`${day}T12:00:00`));

/** Local calendar day as YYYY-MM-DD. */
export function isoDay(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function daysAgo(days: number) {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return isoDay(date);
}

/** Percentage change, or null when there is no baseline. */
export function percentChange(current: number, previous: number) {
  if (previous === 0) return current === 0 ? 0 : null;
  return ((current - previous) / previous) * 100;
}

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("");

export const humanize = (value: string) => value.toLowerCase().replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
