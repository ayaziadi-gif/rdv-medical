"use client";

import { KeepForm } from "@/components/KeepForm";
import { useActionState, useState, useTransition } from "react";
import { addAbsenceAction, deleteAbsenceAction, saveHoursAction, savePractitionerAction, type FormState } from "@/app/actions/admin";
import { FormMessage } from "@/components/FormMessage";
import type { Practitioner } from "@/db/schema";

const DAYS = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];

export function PractitionerForm({ practitioner: p }: { practitioner: Practitioner | null }) {
  const [state, action, pending] = useActionState<FormState, FormData>(savePractitionerAction.bind(null, p?.id ?? null), null);
  return (
    <KeepForm action={action}>
      <div className="field"><label htmlFor="name">Nom affiché</label><input id="name" name="name" defaultValue={p?.name} placeholder="Dr Prénom Nom" required /></div>
      <div className="field"><label htmlFor="specialty">Spécialité</label><input id="specialty" name="specialty" defaultValue={p?.specialty} required /></div>
      <div className="grid-2">
        <div className="field"><label htmlFor="slotMinutes">Durée d'un créneau (min)</label><input id="slotMinutes" name="slotMinutes" type="number" min={5} max={240} step={5} defaultValue={p?.slotMinutes ?? 30} /></div>
        <div className="field"><label htmlFor="color">Couleur dans l'agenda</label><input id="color" name="color" type="color" defaultValue={p?.color ?? "#0f766e"} /></div>
      </div>
      {p ? <div className="field"><label className="check"><input type="checkbox" name="active" defaultChecked={p.active} /> Réservation en ligne ouverte</label></div> : null}
      <FormMessage state={state} />
      <button className="btn" disabled={pending}>{p ? "Enregistrer" : "Créer le praticien"}</button>
    </KeepForm>
  );
}

type Range = { weekday: number; start: string; end: string };

export function HoursEditor({ practitionerId, initial }: { practitionerId: string; initial: Range[] }) {
  const [rows, setRows] = useState<Range[]>(initial.length ? initial : [{ weekday: 1, start: "08:30", end: "12:30" }]);
  const [state, action, pending] = useActionState<FormState, FormData>(saveHoursAction.bind(null, practitionerId), null);
  const update = (i: number, patch: Partial<Range>) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  return (
    <KeepForm action={action}>
      {rows.map((r, i) => (
        <div className="hours-row" key={i}>
          <select name="weekday" value={r.weekday} onChange={(e) => update(i, { weekday: Number(e.target.value) })} aria-label="Jour">
            {DAYS.map((d, k) => <option key={d} value={k + 1}>{d}</option>)}
          </select>
          <input type="time" name="start" value={r.start} onChange={(e) => update(i, { start: e.target.value })} aria-label="Début" />
          <input type="time" name="end" value={r.end} onChange={(e) => update(i, { end: e.target.value })} aria-label="Fin" />
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRows((x) => x.filter((_, j) => j !== i))} aria-label="Supprimer la plage">Retirer</button>
        </div>
      ))}
      <div className="row" style={{ margin: ".6rem 0 1rem" }}>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRows((x) => [...x, { weekday: Math.min((x.at(-1)?.weekday ?? 0) + 1, 7), start: "08:30", end: "12:30" }])}>Ajouter une plage</button>
      </div>
      <FormMessage state={state} />
      <button className="btn" disabled={pending}>Enregistrer les horaires</button>
    </KeepForm>
  );
}

export function AbsenceForm({ practitionerId }: { practitionerId: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(addAbsenceAction.bind(null, practitionerId), null);
  return (
    <KeepForm action={action}>
      <div className="grid-2">
        <div className="field"><label htmlFor="from">Du</label><input id="from" type="date" name="from" required /></div>
        <div className="field"><label htmlFor="to">Au</label><input id="to" type="date" name="to" required /></div>
      </div>
      <div className="field"><label htmlFor="reason">Motif <span className="hint">interne</span></label><input id="reason" name="reason" placeholder="Congé, formation…" /></div>
      <p className="small muted">Les rendez-vous déjà pris sur ces jours ne sont pas annulés automatiquement : vérifiez l'agenda.</p>
      <FormMessage state={state} />
      <button className="btn btn-ghost" disabled={pending}>Ajouter l'absence</button>
    </KeepForm>
  );
}

export function DeleteAbsence({ practitionerId, id }: { practitionerId: string; id: string }) {
  const [pending, start] = useTransition();
  return <button className="btn btn-ghost btn-sm" disabled={pending} onClick={() => start(() => deleteAbsenceAction(practitionerId, id))}>Supprimer</button>;
}
