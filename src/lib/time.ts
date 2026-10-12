import { DateTime } from "luxon";
import { config } from "./config";

const zone = () => config.timezone;

/** Date/heure dans le fuseau du cabinet */
export const inClinic = (d: Date) => DateTime.fromJSDate(d, { zone: zone() }).setLocale("fr");

/** "2026-10-14" + "09:30" (heure locale du cabinet) → Date UTC */
export function clinicDateTime(isoDate: string, hhmm: string): Date {
  return DateTime.fromISO(`${isoDate}T${hhmm}`, { zone: zone() }).toJSDate();
}

export const todayISO = () => DateTime.now().setZone(zone()).toISODate()!;
export const toISODate = (d: Date) => inClinic(d).toISODate()!;

/** "mardi 14 octobre" */
export const fmtDate = (d: Date) => inClinic(d).toFormat("cccc d LLLL");
/** "mar. 14/10" */
export const fmtShortDate = (d: Date) => inClinic(d).toFormat("ccc dd/LL");
/** "09:30" */
export const fmtTime = (d: Date) => inClinic(d).toFormat("HH:mm");
/** "mardi 14 octobre 2026 à 09:30" */
export const fmtDateTime = (d: Date) => inClinic(d).toFormat("cccc d LLLL yyyy 'à' HH:mm");

/** "aujourd'hui", "demain" ou "le mardi 14/10" — pour les rappels */
export function relativeDay(d: Date, now = new Date()): string {
  const target = inClinic(d).startOf("day");
  const today = inClinic(now).startOf("day");
  const diff = Math.round(target.diff(today, "days").days);
  if (diff === 0) return "aujourd'hui";
  if (diff === 1) return "demain";
  return `le ${inClinic(d).toFormat("cccc dd/LL")}`;
}

export const weekdayLabels = ["", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];

/** Liste de dates ISO de `from` sur `days` jours */
export function dateRange(fromISO: string, days: number): string[] {
  const start = DateTime.fromISO(fromISO, { zone: zone() });
  return Array.from({ length: days }, (_, i) => start.plus({ days: i }).toISODate()!);
}

/** Jours proposés au patient (aujourd'hui + N jours), pour le sélecteur de dates. */
export function bookingDays(windowDays: number) {
  return dateRange(todayISO(), windowDays + 1).map((iso) => {
    const d = DateTime.fromISO(iso, { zone: zone() }).setLocale("fr");
    return { iso, weekday: d.weekday, wd: d.toFormat("ccc"), n: d.toFormat("d"), m: d.toFormat("LLL") };
  });
}
