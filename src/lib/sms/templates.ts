import { config } from "../config";
import { fmtDate, fmtTime, relativeDay } from "../time";

export interface TemplateContext {
  clinic: string;
  patientFirstName: string;
  practitioner: string;
  startsAt: Date;
  manageToken?: string;
  now?: Date;
}

export const PLACEHOLDERS: Record<string, string> = {
  "{clinic}": "Nom du cabinet",
  "{prenom}": "Prénom du patient",
  "{praticien}": "Nom du praticien",
  "{date}": "Date du RDV (mardi 14 octobre)",
  "{heure}": "Heure du RDV (09:30)",
  "{quand}": "aujourd'hui / demain / le mardi 14/10",
  "{lien}": "Lien de gestion du RDV",
  "{site}": "Lien de prise de RDV",
};

export function renderTemplate(tpl: string, ctx: TemplateContext): string {
  const vars: Record<string, string> = {
    clinic: ctx.clinic,
    prenom: ctx.patientFirstName,
    praticien: ctx.practitioner,
    date: fmtDate(ctx.startsAt),
    heure: fmtTime(ctx.startsAt),
    quand: relativeDay(ctx.startsAt, ctx.now),
    lien: ctx.manageToken ? `${config.appUrl}/r/${ctx.manageToken}` : config.appUrl,
    site: config.appUrl,
  };
  return tpl.replace(/\{(\w+)\}/g, (m, k: string) => vars[k] ?? m).replace(/\s+/g, " ").trim();
}

export { smsSegments } from "./segments";
