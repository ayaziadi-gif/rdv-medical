"use client";

import { KeepForm } from "@/components/KeepForm";
import { useActionState, useState, useTransition } from "react";
import { cancelAction, moveAction, sendReminderNowAction, setStatusAction, type FormState } from "@/app/actions/admin";

export function AppointmentActions({ id, status, date, time, future }: { id: string; status: string; date: string; time: string; future: boolean }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<FormState>(null);
  const [moving, setMoving] = useState(false);
  const [moveState, move, movePending] = useActionState<FormState, FormData>(moveAction.bind(null, id), null);
  const run = (fn: () => Promise<FormState | void>) => start(async () => setMsg((await fn()) ?? null));

  return (
    <div className="appt-actions">
      {status === "CONFIRMED" ? (
        <>
          <button className="btn btn-ghost btn-sm" disabled={pending} onClick={() => run(() => setStatusAction(id, "COMPLETED"))}>Venu</button>
          <button className="btn btn-ghost btn-sm" disabled={pending} onClick={() => run(() => setStatusAction(id, "NO_SHOW"))}>Absent</button>
          {future ? (
            <>
              <button className="btn btn-ghost btn-sm" onClick={() => setMoving((m) => !m)}>Déplacer</button>
              <button className="btn btn-ghost btn-sm" disabled={pending} onClick={() => run(() => sendReminderNowAction(id))}>Envoyer le rappel</button>
              <button
                className="btn btn-danger btn-sm"
                disabled={pending}
                onClick={() => {
                  if (confirm("Annuler ce rendez-vous ? Le patient sera prévenu par SMS.")) run(() => cancelAction(id, true));
                }}
              >
                Annuler
              </button>
            </>
          ) : null}
        </>
      ) : status !== "CANCELLED" ? (
        <button className="btn btn-ghost btn-sm" disabled={pending} onClick={() => run(() => setStatusAction(id, "CONFIRMED"))}>Remettre à confirmé</button>
      ) : null}
      {moving ? (
        <KeepForm action={move} className="row" style={{ width: "100%", marginTop: ".4rem", gap: ".4rem" }}>
          <input type="date" name="date" defaultValue={date} style={{ width: "auto", minHeight: 36 }} required />
          <input type="time" name="time" defaultValue={time} step={300} style={{ width: "auto", minHeight: 36 }} required />
          <label className="check small" style={{ margin: 0 }}>
            <input type="checkbox" name="force" /> hors horaires
          </label>
          <button className="btn btn-sm" disabled={movePending}>Déplacer et prévenir</button>
        </KeepForm>
      ) : null}
      {moveState?.error || msg?.error ? <div className="alert alert-error small" style={{ width: "100%", margin: ".4rem 0 0" }}>{moveState?.error ?? msg?.error}</div> : null}
      {moveState?.ok || msg?.ok ? <div className="alert alert-ok small" style={{ width: "100%", margin: ".4rem 0 0" }}>{moveState?.ok ?? msg?.ok}</div> : null}
    </div>
  );
}
