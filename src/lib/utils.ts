import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Dates are formatted with fixed French month names rather than Intl: ICU data can differ
// between the Node server and the browser, which causes React hydration mismatches.
// Times are rendered in the business timezone (Africa/Casablanca, UTC+1) for consistency.
export const APP_TIME_ZONE = "Africa/Casablanca";
const TZ_OFFSET_MINUTES = 60; // Africa/Casablanca is UTC+1 with no DST since 2018

const MONTHS_SHORT = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

function toLocalParts(date: Date): { day: string; month: string; year: number; hours: string; minutes: string } {
  const shifted = new Date(date.getTime() + TZ_OFFSET_MINUTES * 60_000);
  return {
    day: String(shifted.getUTCDate()).padStart(2, "0"),
    month: MONTHS_SHORT[shifted.getUTCMonth()] ?? "",
    year: shifted.getUTCFullYear(),
    hours: String(shifted.getUTCHours()).padStart(2, "0"),
    minutes: String(shifted.getUTCMinutes()).padStart(2, "0"),
  };
}

export function formatDate(date: Date | string, _locale = "fr-MA"): string {
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return "—";
  const p = toLocalParts(d);
  return `${p.day}\u00a0${p.month}\u00a0${p.year}`;
}

export function formatDateTime(date: Date | string, _locale = "fr-MA"): string {
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return "—";
  const p = toLocalParts(d);
  return `${p.day}\u00a0${p.month}\u00a0${p.year} · ${p.hours}:${p.minutes}`;
}

/**
 * Relative time. Not deterministic across server render and hydration, so client components
 * must use <RelativeTime> (which defers to the client) rather than calling this during render.
 */
export function formatRelative(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  const diff = Date.now() - d.getTime();
  const minutes = Math.round(diff / 60000);
  if (minutes < 1) return "à l'instant";
  if (minutes < 60) return `il y a ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `il y a ${hours} h`;
  const days = Math.round(hours / 24);
  if (days < 30) return `il y a ${days} j`;
  return formatDate(d);
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

export function slugify(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

export function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function endOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(23, 59, 59, 999);
  return x;
}

export function addDays(d: Date, days: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + days);
  return x;
}

/** Calendar day ("2026-12-29") of an instant in the business timezone, whatever the server's zone. */
export function businessDayKey(d: Date): string {
  return new Date(d.getTime() + TZ_OFFSET_MINUTES * 60_000).toISOString().slice(0, 10);
}

const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

/** First instant of a business day, or null when the key is not a real calendar date. */
export function businessDayStart(key: string): Date | null {
  if (!DAY_KEY.test(key)) return null;
  const d = new Date(`${key}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== key) return null;
  return new Date(d.getTime() - TZ_OFFSET_MINUTES * 60_000);
}

/** Last millisecond of a business day, or null when the key is invalid. */
export function businessDayEnd(key: string): Date | null {
  const start = businessDayStart(key);
  return start ? new Date(start.getTime() + 86_400_000 - 1) : null;
}

/** Shift a day key by whole days. */
export function shiftDayKey(key: string, days: number): string {
  return new Date(Date.parse(`${key}T00:00:00.000Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/** Every day key between two instants, inclusive. */
export function businessDayKeys(from: Date, to: Date): string[] {
  const last = businessDayKey(to);
  const keys: string[] = [];
  for (let k = businessDayKey(from); k <= last; k = shiftDayKey(k, 1)) keys.push(k);
  return keys;
}

/** "12 déc." for a day key. */
export function formatDayKey(key: string): string {
  const [, m, d] = key.split("-");
  return `${d} ${MONTHS_SHORT[Number(m) - 1] ?? ""}`;
}

/** "déc. 26" for a "2026-12" month key. */
export function formatMonthKey(key: string): string {
  const [y, m] = key.split("-");
  return `${MONTHS_SHORT[Number(m) - 1] ?? ""} ${y.slice(2)}`;
}

export function daysBetween(a: Date, b: Date): number {
  return Math.round((startOfDay(b).getTime() - startOfDay(a).getTime()) / 86400000);
}

export function truncate(input: string, max = 60): string {
  return input.length > max ? `${input.slice(0, max - 1)}…` : input;
}
