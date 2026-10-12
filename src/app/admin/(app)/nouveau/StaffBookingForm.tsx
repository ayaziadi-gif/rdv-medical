"use client";

import { KeepForm } from "@/components/KeepForm";
import { useActionState, useEffect, useState } from "react";
import { staffBookAction, type FormState } from "@/app/actions/admin";

type Slot = { iso: string; label: string };

export function StaffBookingForm({
  practitioners,
  defaultDate,
  patient,
}: {
  practitioners: { id: string; name: string }[];
  defaultDate: string;
  patient: { firstName: string; lastName: string; phone: string; email: string } | null;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(staffBookAction, null);
  const [pid, setPid] = useState(practitioners[0]?.id ?? "");
  const [date, setDate] = useState(defaultDate);
  const [time, setTime] = useState("");
  const [slots, setSlots] = useState<Slot[] | null>(null);

  useEffect(() => {
    if (!pid || !date) return;
    setSlots(null);
    fetch(`/api/slots?${new URLSearchParams({ practitionerId: pid, date })}`)
      .then((r) => r.json())
      .then((j) => setSlots(j.slots))
      .catch(() => setSlots([]));
  }, [pid, date]);

  return (
    <KeepForm action={action}>
      <div className="grid-2">
        <div className="field">
          <label htmlFor="practitionerId">Praticien</label>
          <select id="practitionerId" name="practitionerId" value={pid} onChange={(e) => setPid(e.target.value)}>
            {practitioners.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </div>
        <div className="grid-2">
          <div className="field">
            <label htmlFor="date">Date</label>
            <input id="date" type="date" name="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </div>
          <div className="field">
            <label htmlFor="time">Heure</label>
            <input id="time" type="time" name="time" step={300} value={time} onChange={(e) => setTime(e.target.value)} required />
          </div>
        </div>
      </div>

      <div className="field">
        <span className="small muted">Créneaux libres :</span>
        {slots === null ? (
          <span className="small muted"> chargement…</span>
        ) : slots.length === 0 ? (
          <span className="small muted"> aucun ce jour (cochez « hors horaires » pour forcer un horaire).</span>
        ) : (
          <div className="slots">
            {slots.map((s) => (
              <button type="button" key={s.iso} className="slot" aria-pressed={time === s.label} onClick={() => setTime(s.label)}>
                {s.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="grid-2">
        <div className="field">
          <label htmlFor="firstName">Prénom</label>
          <input id="firstName" name="firstName" defaultValue={patient?.firstName} required />
        </div>
        <div className="field">
          <label htmlFor="lastName">Nom</label>
          <input id="lastName" name="lastName" defaultValue={patient?.lastName} required />
        </div>
        <div className="field">
          <label htmlFor="phone">Téléphone mobile</label>
          <input id="phone" name="phone" type="tel" defaultValue={patient?.phone} required />
        </div>
        <div className="field">
          <label htmlFor="email">E-mail <span className="hint">facultatif</span></label>
          <input id="email" name="email" type="email" defaultValue={patient?.email} />
        </div>
      </div>
      <div className="field">
        <label htmlFor="reason">Motif</label>
        <input id="reason" name="reason" />
      </div>
      <div className="field">
        <label htmlFor="notes">Note interne <span className="hint">non visible par le patient</span></label>
        <textarea id="notes" name="notes" />
      </div>
      <div className="field row">
        <label className="check" style={{ margin: 0 }}>
          <input type="checkbox" name="sendSms" defaultChecked /> Envoyer la confirmation par SMS
        </label>
        <label className="check" style={{ margin: 0 }}>
          <input type="checkbox" name="force" /> Autoriser hors horaires
        </label>
      </div>
      {state?.error ? <div className="alert alert-error" role="alert">{state.error}</div> : null}
      <button className="btn" disabled={pending}>{pending ? "Enregistrement…" : "Enregistrer le rendez-vous"}</button>
    </KeepForm>
  );
}
