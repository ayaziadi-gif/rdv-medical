"use client";

import { KeepForm } from "@/components/KeepForm";
import { useActionState, useState, useTransition } from "react";
import { customSmsAction, retrySmsAction, type FormState } from "@/app/actions/admin";
import { FormMessage } from "@/components/FormMessage";
import { smsSegments } from "@/lib/sms/segments";

export function CustomSmsForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(customSmsAction, null);
  const [body, setBody] = useState("");
  const seg = smsSegments(body);
  return (
    <KeepForm action={action}>
      <div className="grid-2">
        <div className="field"><label htmlFor="to">Numéro</label><input id="to" name="to" type="tel" placeholder="20 123 456" required /></div>
        <div />
      </div>
      <div className="field">
        <label htmlFor="body">Message</label>
        <textarea id="body" name="body" value={body} onChange={(e) => setBody(e.target.value)} maxLength={612} required />
        <div className={`segments${seg.segments > 1 ? " warn" : ""}`}>
          {seg.length} caractères, {seg.segments} SMS{seg.encoding === "UCS-2" ? " (caractères spéciaux : 70 caractères par SMS)" : ""}
        </div>
      </div>
      <FormMessage state={state} />
      <button className="btn" disabled={pending}>{pending ? "Envoi…" : "Envoyer le SMS"}</button>
    </KeepForm>
  );
}

export function RetryButton({ id }: { id: string }) {
  const [pending, start] = useTransition();
  return <button className="btn btn-ghost btn-sm" disabled={pending} onClick={() => start(() => retrySmsAction(id))}>{pending ? "Envoi…" : "Renvoyer"}</button>;
}
