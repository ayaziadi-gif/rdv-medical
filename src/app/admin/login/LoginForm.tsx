"use client";

import { KeepForm } from "@/components/KeepForm";
import { useActionState } from "react";
import { loginAction } from "@/app/actions/auth";

export function LoginForm() {
  const [state, action, pending] = useActionState(loginAction, null);
  return (
    <KeepForm action={action}>
      <div className="field">
        <label htmlFor="email">E-mail</label>
        <input id="email" name="email" type="email" autoComplete="username" required autoFocus />
      </div>
      <div className="field">
        <label htmlFor="password">Mot de passe</label>
        <input id="password" name="password" type="password" autoComplete="current-password" required />
      </div>
      {state?.error ? <div className="alert alert-error" role="alert">{state.error}</div> : null}
      <button className="btn btn-block" disabled={pending}>{pending ? "Connexion…" : "Se connecter"}</button>
    </KeepForm>
  );
}
