import { DateTime } from "luxon";
import { config } from "./config";

export interface HoursRange {
  weekday: number; // 1..7
  start: string; // HH:mm
  end: string;
}
export interface Busy {
  startsAt: Date;
  endsAt: Date;
}

/**
 * Calcule les créneaux libres d'un praticien pour une date donnée (heure locale du cabinet).
 * Fonction pure : facile à tester.
 */
export function computeSlots(opts: {
  date: string; // YYYY-MM-DD
  hours: HoursRange[];
  slotMinutes: number;
  busy: Busy[]; // RDV actifs + absences
  now?: Date;
  /** Délai minimum entre maintenant et un créneau réservable (minutes) */
  minLeadMinutes?: number;
  zone?: string;
}): Date[] {
  const zone = opts.zone ?? config.timezone;
  const day = DateTime.fromISO(opts.date, { zone });
  if (!day.isValid) return [];
  const earliest = (opts.now ?? new Date()).getTime() + (opts.minLeadMinutes ?? 60) * 60_000;
  const result: Date[] = [];

  for (const h of opts.hours.filter((r) => r.weekday === day.weekday)) {
    let cursor = DateTime.fromISO(`${opts.date}T${h.start}`, { zone });
    const end = DateTime.fromISO(`${opts.date}T${h.end}`, { zone });
    while (cursor.plus({ minutes: opts.slotMinutes }) <= end) {
      const s = cursor.toJSDate();
      const e = cursor.plus({ minutes: opts.slotMinutes }).toJSDate();
      const overlaps = opts.busy.some((b) => b.startsAt < e && b.endsAt > s);
      if (!overlaps && s.getTime() >= earliest) result.push(s);
      cursor = cursor.plus({ minutes: opts.slotMinutes });
    }
  }
  return result.sort((a, b) => a.getTime() - b.getTime());
}

export const isValidHHMM = (s: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
