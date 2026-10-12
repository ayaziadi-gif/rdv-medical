"use client";

import { useEffect, useState } from "react";

export interface DayOption {
  iso: string; // YYYY-MM-DD
  weekday: number; // 1..7
  wd: string; // "lun."
  n: string; // "14"
  m: string; // "oct."
}

type Slot = { iso: string; label: string };

/** Choix d'un jour puis d'une heure. Les créneaux viennent de /api/slots. */
export function SlotPicker({
  practitionerId,
  days,
  workingWeekdays,
  value,
  onChange,
  ignoreAppointmentId,
}: {
  practitionerId: string;
  days: DayOption[];
  workingWeekdays: number[];
  value: string | null;
  onChange: (iso: string | null, label?: string) => void;
  ignoreAppointmentId?: string;
}) {
  const openDays = days.filter((d) => workingWeekdays.includes(d.weekday));
  const [date, setDate] = useState<string | null>(openDays[0]?.iso ?? null);
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [error, setError] = useState(false);
  // Tant que le patient n'a pas choisi de jour, on avance au premier jour qui a des créneaux libres.
  const [auto, setAuto] = useState(true);

  useEffect(() => {
    setAuto(true);
    setDate(openDays[0]?.iso ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [practitionerId]);

  useEffect(() => {
    if (!date) return;
    let alive = true;
    setSlots(null);
    setError(false);
    const qs = new URLSearchParams({ practitionerId, date });
    if (ignoreAppointmentId) qs.set("ignore", ignoreAppointmentId);
    fetch(`/api/slots?${qs}`)
      .then((r) => r.json())
      .then((j) => {
        if (!alive) return;
        const idx = openDays.findIndex((d) => d.iso === date);
        if (auto && j.slots.length === 0 && idx >= 0 && idx < Math.min(openDays.length - 1, 14)) {
          setDate(openDays[idx + 1].iso);
          return;
        }
        setSlots(j.slots);
      })
      .catch(() => alive && setError(true));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, practitionerId, ignoreAppointmentId]);

  const morning = slots?.filter((s) => Number(s.label.slice(0, 2)) < 13) ?? [];
  const afternoon = slots?.filter((s) => Number(s.label.slice(0, 2)) >= 13) ?? [];

  const group = (title: string, list: Slot[]) =>
    list.length ? (
      <>
        <p className="slot-group">{title}</p>
        <div className="slots">
          {list.map((s) => (
            <button
              type="button"
              key={s.iso}
              className="slot"
              aria-pressed={value === s.iso}
              onClick={() => onChange(s.iso, s.label)}
            >
              {s.label}
            </button>
          ))}
        </div>
      </>
    ) : null;

  return (
    <div>
      <div className="days" role="group" aria-label="Jour du rendez-vous">
        {days.map((d) => {
          const open = workingWeekdays.includes(d.weekday);
          return (
            <button
              type="button"
              key={d.iso}
              className="day"
              disabled={!open}
              aria-pressed={date === d.iso}
              aria-label={`${d.wd} ${d.n} ${d.m}${open ? "" : ", fermé"}`}
              onClick={() => {
                setAuto(false);
                setDate(d.iso);
                onChange(null);
              }}
            >
              <span className="day-wd">{d.wd}</span>
              <span className="day-n">{d.n}</span>
              <span className="day-m">{d.m}</span>
            </button>
          );
        })}
      </div>
      <div aria-live="polite">
        {error ? (
          <div className="empty">Impossible de charger les horaires. Vérifiez votre connexion et réessayez.</div>
        ) : slots === null ? (
          <div className="empty">Chargement des horaires…</div>
        ) : slots.length === 0 ? (
          <div className="empty">Plus de créneau libre ce jour-là. Essayez un autre jour.</div>
        ) : (
          <>
            {group("Matin", morning)}
            {group("Après-midi", afternoon)}
          </>
        )}
      </div>
    </div>
  );
}
