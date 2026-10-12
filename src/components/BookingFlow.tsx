"use client";

import { KeepForm } from "@/components/KeepForm";
import { useActionState, useState } from "react";
import { bookAction, type ActionState } from "@/app/actions/booking";
import { SlotPicker, type DayOption } from "./SlotPicker";

export interface PractitionerOption {
  id: string;
  name: string;
  specialty: string;
  color: string;
  slotMinutes: number;
  weekdays: number[];
}

export function BookingFlow({ practitioners, days, timezone }: { practitioners: PractitionerOption[]; days: DayOption[]; timezone: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(bookAction, null);
  const [doc, setDoc] = useState<PractitionerOption | null>(practitioners.length === 1 ? practitioners[0] : null);
  const [slot, setSlot] = useState<{ iso: string; label: string } | null>(null);
  const [slotDay, setSlotDay] = useState<string>("");

  const describe = (iso: string) =>
    new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: timezone }).format(new Date(iso));

  return (
    <KeepForm action={action}>
      <input type="hidden" name="practitionerId" value={doc?.id ?? ""} />
      <input type="hidden" name="startsAt" value={slot?.iso ?? ""} />

      <section className={`step${doc ? " step-done" : ""}`}>
        <div className="step-head">
          <span className="step-num">1</span>
          <h2>Avec qui ?</h2>
          {doc ? <span className="step-summary">{doc.name}</span> : null}
        </div>
        <div className="doc-list">
          {practitioners.map((p) => (
            <button
              type="button"
              key={p.id}
              className="doc"
              aria-pressed={doc?.id === p.id}
              onClick={() => {
                setDoc(p);
                setSlot(null);
              }}
            >
              <span className="doc-dot" style={{ background: p.color }} aria-hidden />
              <span>
                <span className="doc-name">{p.name}</span>
                <br />
                <span className="doc-spec">
                  {p.specialty}, consultation de {p.slotMinutes} min
                </span>
              </span>
            </button>
          ))}
        </div>
      </section>

      <section className={`step${slot ? " step-done" : ""}${doc ? "" : " step-locked"}`}>
        <div className="step-head">
          <span className="step-num">2</span>
          <h2>Quand ?</h2>
          {slot ? <span className="step-summary">{slotDay}, {slot.label}</span> : null}
        </div>
        {doc ? (
          <SlotPicker
            practitionerId={doc.id}
            days={days}
            workingWeekdays={doc.weekdays}
            value={slot?.iso ?? null}
            onChange={(iso, label) => {
              setSlot(iso && label ? { iso, label } : null);
              if (iso) setSlotDay(describe(iso));
            }}
          />
        ) : (
          <p className="muted">Choisissez d'abord un praticien.</p>
        )}
      </section>

      <section className={`step${slot ? "" : " step-locked"}`}>
        <div className="step-head">
          <span className="step-num">3</span>
          <h2>Vos coordonnées</h2>
        </div>
        <fieldset disabled={!slot || pending} style={{ border: 0, padding: 0, margin: 0 }}>
          <div className="grid-2">
            <div className="field">
              <label htmlFor="firstName">Prénom</label>
              <input id="firstName" name="firstName" autoComplete="given-name" required />
            </div>
            <div className="field">
              <label htmlFor="lastName">Nom</label>
              <input id="lastName" name="lastName" autoComplete="family-name" required />
            </div>
          </div>
          <div className="field">
            <label htmlFor="phone">
              Téléphone mobile <span className="hint">la confirmation et le rappel arrivent par SMS</span>
            </label>
            <input id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="20 123 456" required />
          </div>
          <div className="field">
            <label htmlFor="email">
              E-mail <span className="hint">facultatif</span>
            </label>
            <input id="email" name="email" type="email" autoComplete="email" />
          </div>
          <div className="field">
            <label htmlFor="reason">
              Motif <span className="hint">facultatif</span>
            </label>
            <input id="reason" name="reason" maxLength={200} placeholder="Ex. renouvellement d'ordonnance" />
          </div>
          <div style={{ position: "absolute", left: "-9999px" }} aria-hidden>
            <input name="website" tabIndex={-1} autoComplete="off" />
          </div>
          <div className="field">
            <label className="check">
              <input type="checkbox" name="consent" required />
              <span>J'accepte de recevoir par SMS la confirmation et le rappel de ce rendez-vous.</span>
            </label>
          </div>
          {state?.error ? (
            <div className="alert alert-error" role="alert">
              {state.error}
            </div>
          ) : null}
          <button className="btn btn-block" type="submit">
            {pending ? "Réservation…" : slot ? `Réserver ${slotDay} à ${slot.label}` : "Réserver"}
          </button>
        </fieldset>
      </section>
    </KeepForm>
  );
}
