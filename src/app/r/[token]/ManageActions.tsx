"use client";

import { KeepForm } from "@/components/KeepForm";
import { useActionState, useState, useTransition } from "react";
import { cancelByTokenAction, rescheduleByTokenAction, type ActionState } from "@/app/actions/booking";
import { SlotPicker, type DayOption } from "@/components/SlotPicker";

export function ManageActions(props: {
  token: string;
  appointmentId: string;
  practitionerId: string;
  days: DayOption[];
  workingWeekdays: number[];
  timezone: string;
}) {
  const [mode, setMode] = useState<"idle" | "move" | "cancel">("idle");
  const [slot, setSlot] = useState<{ iso: string; label: string } | null>(null);
  const [state, moveAction, moving] = useActionState<ActionState, FormData>(rescheduleByTokenAction.bind(null, props.token), null);
  const [cancelState, setCancelState] = useState<ActionState>(null);
  const [cancelling, startCancel] = useTransition();

  const day = slot
    ? new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: props.timezone }).format(new Date(slot.iso))
    : "";

  if (mode === "move") {
    return (
      <section className="step">
        <div className="step-head">
          <h2>Choisir un nouvel horaire</h2>
        </div>
        <SlotPicker
          practitionerId={props.practitionerId}
          days={props.days}
          workingWeekdays={props.workingWeekdays}
          value={slot?.iso ?? null}
          onChange={(iso, label) => setSlot(iso && label ? { iso, label } : null)}
          ignoreAppointmentId={props.appointmentId}
        />
        <KeepForm action={moveAction} style={{ marginTop: "1.2rem" }}>
          <input type="hidden" name="startsAt" value={slot?.iso ?? ""} />
          {state?.error ? <div className="alert alert-error" role="alert">{state.error}</div> : null}
          <div className="row">
            <button className="btn" disabled={!slot || moving}>
              {moving ? "Déplacement…" : slot ? `Déplacer au ${day} à ${slot.label}` : "Déplacer le rendez-vous"}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setMode("idle")}>
              Garder l'horaire actuel
            </button>
          </div>
        </KeepForm>
      </section>
    );
  }

  if (mode === "cancel") {
    return (
      <section className="step">
        <h2>Annuler ce rendez-vous ?</h2>
        <p className="muted">Le créneau sera proposé à d'autres patients.</p>
        {cancelState?.error ? <div className="alert alert-error" role="alert">{cancelState.error}</div> : null}
        <div className="row">
          <button
            className="btn btn-danger"
            disabled={cancelling}
            onClick={() => startCancel(async () => setCancelState(await cancelByTokenAction(props.token)))}
          >
            {cancelling ? "Annulation…" : "Annuler le rendez-vous"}
          </button>
          <button className="btn btn-ghost" onClick={() => setMode("idle")}>
            Garder le rendez-vous
          </button>
        </div>
      </section>
    );
  }

  return (
    <div className="row" style={{ marginTop: "1.2rem" }}>
      <button className="btn" onClick={() => setMode("move")}>
        Déplacer
      </button>
      <button className="btn btn-danger" onClick={() => setMode("cancel")}>
        Annuler
      </button>
    </div>
  );
}
