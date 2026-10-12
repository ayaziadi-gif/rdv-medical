"use client";

import { KeepForm } from "@/components/KeepForm";
import { useActionState, useState, useTransition } from "react";
import { addUserAction, deleteUserAction, saveSettingsAction, type FormState } from "@/app/actions/admin";
import { FormMessage } from "@/components/FormMessage";
import type { Settings } from "@/db/schema";
import { smsSegments } from "@/lib/sms/segments";

const TEMPLATES = [
  { key: "tplConfirmation", label: "Confirmation", hint: "envoyé dès la réservation" },
  { key: "tplReminder", label: "Rappel", hint: "envoyé avant le rendez-vous" },
  { key: "tplReschedule", label: "Déplacement", hint: "envoyé quand l'horaire change" },
  { key: "tplCancellation", label: "Annulation", hint: "envoyé quand le rendez-vous est annulé" },
] as const;

const VARS = ["{clinic}", "{prenom}", "{praticien}", "{date}", "{heure}", "{quand}", "{lien}", "{site}"];

function preview(tpl: string, clinic: string, appUrl: string) {
  const v: Record<string, string> = {
    clinic, prenom: "Amira", praticien: "Dr Sarra Ben Ali", date: "mardi 14 octobre", heure: "09:30",
    quand: "demain", lien: `${appUrl}/r/Xk3p9QaLm2vT8bWc4nRz`, site: appUrl,
  };
  return tpl.replace(/\{(\w+)\}/g, (m, k) => v[k] ?? m);
}

export function SettingsForm({ settings: s, appUrl }: { settings: Settings; appUrl: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveSettingsAction, null);
  const [tpl, setTpl] = useState<Record<string, string>>(Object.fromEntries(TEMPLATES.map((t) => [t.key, s[t.key]])));
  const [clinic, setClinic] = useState(s.clinicName);

  return (
    <KeepForm action={action}>
      <div className="panel">
        <h2>Cabinet</h2>
        <div className="grid-2">
          <div className="field"><label htmlFor="clinicName">Nom <span className="hint">apparaît dans chaque SMS</span></label><input id="clinicName" name="clinicName" value={clinic} onChange={(e) => setClinic(e.target.value)} required /></div>
          <div className="field"><label htmlFor="clinicPhone">Téléphone</label><input id="clinicPhone" name="clinicPhone" defaultValue={s.clinicPhone} /></div>
        </div>
        <div className="field"><label htmlFor="clinicAddress">Adresse</label><input id="clinicAddress" name="clinicAddress" defaultValue={s.clinicAddress} /></div>
        <div className="grid-2">
          <div className="field"><label htmlFor="reminderHoursBefore">Rappel envoyé (heures avant)</label><input id="reminderHoursBefore" name="reminderHoursBefore" type="number" min={1} max={168} defaultValue={s.reminderHoursBefore} /></div>
          <div className="field"><label htmlFor="cancelLimitHours">Annulation en ligne jusqu'à (heures avant)</label><input id="cancelLimitHours" name="cancelLimitHours" type="number" min={0} max={168} defaultValue={s.cancelLimitHours} /></div>
          <div className="field"><label htmlFor="bookingWindowDays">Réservation ouverte sur (jours)</label><input id="bookingWindowDays" name="bookingWindowDays" type="number" min={1} max={180} defaultValue={s.bookingWindowDays} /></div>
        </div>
      </div>

      <div className="panel">
        <h2>Textes des SMS</h2>
        <p className="muted small">Variables disponibles : {VARS.join(" ")}. Les accents é, è, à restent dans un SMS standard ; ê, ô, ç ou les emojis réduisent un SMS à 70 caractères.</p>
        {TEMPLATES.map((t) => {
          const p = preview(tpl[t.key], clinic, appUrl);
          const seg = smsSegments(p);
          return (
            <div className="field" key={t.key} style={{ marginTop: "1.2rem" }}>
              <label htmlFor={t.key}>{t.label} <span className="hint">{t.hint}</span></label>
              <div className="grid-2" style={{ gap: "1rem" }}>
                <textarea id={t.key} name={t.key} value={tpl[t.key]} onChange={(e) => setTpl({ ...tpl, [t.key]: e.target.value })} required />
                <div>
                  <div className="preview-sms">{p}</div>
                  <div className={`segments${seg.segments > 1 ? " warn" : ""}`}>
                    Aperçu : {seg.length} caractères, {seg.segments} SMS{seg.encoding === "UCS-2" ? ", encodage spécial" : ""}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
        <FormMessage state={state} />
        <button className="btn" disabled={pending}>Enregistrer les paramètres</button>
      </div>
    </KeepForm>
  );
}

export function UserForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(addUserAction, null);
  return (
    <KeepForm action={action}>
      <div className="grid-2">
        <div className="field"><label htmlFor="u-name">Nom</label><input id="u-name" name="name" required /></div>
        <div className="field"><label htmlFor="u-email">E-mail</label><input id="u-email" name="email" type="email" required /></div>
        <div className="field"><label htmlFor="u-password">Mot de passe <span className="hint">8 caractères min.</span></label><input id="u-password" name="password" type="password" minLength={8} required /></div>
        <div className="field"><label htmlFor="u-role">Rôle</label><select id="u-role" name="role"><option value="STAFF">Secrétariat</option><option value="ADMIN">Administrateur</option></select></div>
      </div>
      <FormMessage state={state} />
      <button className="btn btn-ghost" disabled={pending}>Créer le compte</button>
    </KeepForm>
  );
}

export function DeleteUser({ id }: { id: string }) {
  const [pending, start] = useTransition();
  return (
    <button className="btn btn-ghost btn-sm" disabled={pending} onClick={() => confirm("Supprimer ce compte ?") && start(() => deleteUserAction(id))}>
      Supprimer
    </button>
  );
}
