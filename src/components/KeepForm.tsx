"use client";

import { useTransition, type FormHTMLAttributes } from "react";

/**
 * Formulaire branché sur une action serveur, mais sans la remise à zéro automatique de React 19 :
 * si l'action renvoie une erreur (créneau pris, mot de passe faux…), la saisie est conservée.
 */
export function KeepForm({
  action,
  children,
  ...rest
}: { action: (fd: FormData) => void } & Omit<FormHTMLAttributes<HTMLFormElement>, "action" | "onSubmit">) {
  const [, start] = useTransition();
  return (
    <form
      {...rest}
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        start(() => action(fd));
      }}
    >
      {children}
    </form>
  );
}
