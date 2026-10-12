"use client";

import { KeepForm } from "@/components/KeepForm";
import { useActionState } from "react";
import { updatePatientAction, type FormState } from "@/app/actions/admin";
import { FormMessage } from "@/components/FormMessage";
import type { Patient } from "@/db/schema";

export function PatientForm({ patient }: { patient: Patient }) {
  const [state, action, pending] = useActionState<FormState, FormData>(updatePatientAction.bind(null, patient.id), null);
  return (
    <KeepForm action={action}>
      <div className="field"><label htmlFor="firstName">Prénom</label><input id="firstName" name="firstName" defaultValue={patient.firstName} required /></div>
      <div className="field"><label htmlFor="lastName">Nom</label><input id="lastName" name="lastName" defaultValue={patient.lastName} required /></div>
      <div className="field"><label htmlFor="phone">Téléphone</label><input id="phone" name="phone" type="tel" defaultValue={patient.phone} required /></div>
      <div className="field"><label htmlFor="email">E-mail</label><input id="email" name="email" type="email" defaultValue={patient.email ?? ""} /></div>
      <div className="field">
        <label className="check"><input type="checkbox" name="smsOptIn" defaultChecked={patient.smsOptIn} /> Accepte les SMS (confirmation, rappels)</label>
      </div>
      <FormMessage state={state} />
      <button className="btn" disabled={pending}>Enregistrer la fiche</button>
    </KeepForm>
  );
}
