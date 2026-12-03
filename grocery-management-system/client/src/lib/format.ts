import type { CurrencyCode } from "@grocery/shared";

// Cambodian stores price in riel (KHR, no decimals) and take US dollars alongside.
const LOCALE = "en-US";

const khrFormatter = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 });
const usdFormatter = new Intl.NumberFormat(LOCALE, { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 12500 → "12,500 ៛" */
export const formatKhr = (value: number) => `${khrFormatter.format(Math.round(value))} ៛`;

/** 3.5 → "$3.50" */
export const formatUsd = (value: number) => usdFormatter.format(value);

export const formatMoney = (value: number, currency: CurrencyCode | string = "KHR") => (currency === "USD" ? formatUsd(value) : formatKhr(value));

/** KHR amount with its USD equivalent, e.g. "41,000 ៛ ($10.00)". */
export const formatKhrUsd = (khr: number, usdRate?: number | null) => (usdRate ? `${formatKhr(khr)} (${formatUsd(khr / usdRate)})` : formatKhr(khr));

export const currencySymbol = (currency: CurrencyCode | string = "KHR") => (currency === "USD" ? "$" : "៛");

export const formatNumber = (value: number, maxDecimals = 3) => new Intl.NumberFormat(LOCALE, { maximumFractionDigits: maxDecimals }).format(value);

export const formatQuantity = (value: number, unit?: string) => `${formatNumber(value)}${unit ? ` ${unit}` : ""}`;

/** 0.1 → "10%" (rates are stored as fractions). */
export const formatRate = (fraction: number) => new Intl.NumberFormat(LOCALE, { style: "percent", maximumFractionDigits: 2 }).format(fraction);

export const formatPercent = (value: number) => `${value.toFixed(1)}%`;

export const formatDate = (value: string | Date) => new Intl.DateTimeFormat(LOCALE, { year: "numeric", month: "short", day: "numeric" }).format(typeof value === "string" && value.length === 10 ? new Date(`${value}T12:00:00`) : new Date(value));

export const formatDateTime = (value: string | Date) =>
  new Intl.DateTimeFormat(LOCALE, { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(value));

export const formatTime = (value: string | Date) => new Intl.DateTimeFormat(LOCALE, { hour: "numeric", minute: "2-digit" }).format(new Date(value));

/** "2026-12-03" → "Dec 3" (no timezone shift: the string is a calendar day). */
export const formatDay = (day: string, options: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" }) => new Intl.DateTimeFormat(LOCALE, options).format(new Date(`${day}T12:00:00`));

/** Local calendar day as YYYY-MM-DD. */
export function isoDay(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function daysAgo(days: number) {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return isoDay(date);
}

export function daysFromNow(days: number) {
  return daysAgo(-days);
}

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("");

export const humanize = (value: string) => value.toLowerCase().replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());

/** Calculate percentage change from old to new value. */
export const percentChange = (newValue: number, oldValue: number) => {
  if (oldValue === 0) return newValue > 0 ? 100 : 0;
  return ((newValue - oldValue) / oldValue) * 100;
};
