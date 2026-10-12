"use server";

import bcrypt from "bcryptjs";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db, schema } from "@/db";
import {
  BookingError,
  bookAppointment,
  cancelAppointment,
  notifyById,
  rescheduleAppointment,
  setStatus,
} from "@/lib/appointments";
import { requireAdmin, requireStaff } from "@/lib/auth";
import { normalizePhone } from "@/lib/phone";
import { isValidHHMM } from "@/lib/slots";
import { retrySms, sendSms } from "@/lib/sms/send";
import { clinicDateTime, weekdayLabels } from "@/lib/time";

export type FormState = { error?: string; ok?: string } | null;

const fail = (e: unknown): FormState => {
  if (e instanceof BookingError) return { error: e.message };
  throw e;
};

// ---------- Rendez-vous ----------

export async function staffBookAction(_: FormState, form: FormData): Promise<FormState> {
  await requireStaff();
  const f = Object.fromEntries(form) as Record<string, string>;
  if (!f.practitionerId || !f.date || !isValidHHMM(f.time ?? "")) return { error: "Praticien, date et heure sont requis." };
  if (!f.firstName?.trim() || !f.lastName?.trim() || !f.phone?.trim()) return { error: "Nom, prénom et téléphone sont requis." };
  try {
    await bookAppointment({
      practitionerId: f.practitionerId,
      startsAt: clinicDateTime(f.date, f.time),
      firstName: f.firstName,
      lastName: f.lastName,
      phone: f.phone,
      email: f.email || null,
      reason: f.reason || null,
      notes: f.notes || null,
      source: "staff",
      force: f.force === "on",
      sendConfirmation: f.sendSms === "on",
    });
  } catch (e) {
    return fail(e);
  }
  redirect(`/admin?date=${f.date}`);
}

export async function setStatusAction(id: string, status: "COMPLETED" | "NO_SHOW" | "CONFIRMED") {
  await requireStaff();
  await setStatus(id, status);
  revalidatePath("/admin");
}

export async function cancelAction(id: string, notifyPatient: boolean): Promise<FormState> {
  await requireStaff();
  try {
    await cancelAppointment(id, { notifyPatient });
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/admin");
  return { ok: "Rendez-vous annulé." };
}

export async function moveAction(id: string, _: FormState, form: FormData): Promise<FormState> {
  await requireStaff();
  const date = String(form.get("date") ?? "");
  const time = String(form.get("time") ?? "");
  if (!date || !isValidHHMM(time)) return { error: "Date et heure requises." };
  try {
    await rescheduleAppointment(id, clinicDateTime(date, time), { force: form.get("force") === "on" });
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/admin");
  return { ok: "Rendez-vous déplacé, le patient est prévenu par SMS." };
}

export async function sendReminderNowAction(id: string): Promise<FormState> {
  await requireStaff();
  const msg = await notifyById(id, "REMINDER");
  if (!msg) return { error: "Ce patient a refusé les SMS." };
  await db.update(schema.appointments).set({ reminderSentAt: new Date() }).where(eq(schema.appointments.id, id));
  revalidatePath("/admin");
  return msg.status === "SENT" ? { ok: "Rappel envoyé." } : { error: `Échec d'envoi : ${msg.error}` };
}

// ---------- SMS ----------

export async function retrySmsAction(id: string) {
  await requireStaff();
  await retrySms(id);
  revalidatePath("/admin/sms");
}

export async function customSmsAction(_: FormState, form: FormData): Promise<FormState> {
  await requireStaff();
  const to = normalizePhone(String(form.get("to") ?? ""));
  const body = String(form.get("body") ?? "").trim();
  if (!to) return { error: "Numéro invalide." };
  if (!body) return { error: "Le message est vide." };
  const patient = await db.query.patients.findFirst({ where: eq(schema.patients.phone, to) });
  const msg = await sendSms({ to, body, kind: "CUSTOM", patientId: patient?.id });
  revalidatePath("/admin/sms");
  return msg.status === "SENT" ? { ok: `SMS envoyé au ${to}.` } : { error: `Échec : ${msg.error}` };
}

// ---------- Patients ----------

export async function updatePatientAction(id: string, _: FormState, form: FormData): Promise<FormState> {
  await requireStaff();
  const phone = normalizePhone(String(form.get("phone") ?? ""));
  if (!phone) return { error: "Numéro invalide." };
  try {
    await db
      .update(schema.patients)
      .set({
        firstName: String(form.get("firstName") ?? "").trim(),
        lastName: String(form.get("lastName") ?? "").trim(),
        phone,
        email: String(form.get("email") ?? "").trim() || null,
        smsOptIn: form.get("smsOptIn") === "on",
      })
      .where(eq(schema.patients.id, id));
  } catch {
    return { error: "Ce numéro appartient déjà à un autre patient." };
  }
  revalidatePath("/admin/patients");
  return { ok: "Fiche enregistrée." };
}

// ---------- Praticiens ----------

const practitionerSchema = z.object({
  name: z.string().trim().min(2, "Nom requis."),
  specialty: z.string().trim().min(2, "Spécialité requise."),
  slotMinutes: z.coerce.number().int().min(5).max(240),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#0f766e"),
});

export async function savePractitionerAction(id: string | null, _: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const p = practitionerSchema.safeParse(Object.fromEntries(form));
  if (!p.success) return { error: p.error.issues[0].message };
  const active = form.get("active") === "on";
  if (id) {
    await db.update(schema.practitioners).set({ ...p.data, active }).where(eq(schema.practitioners.id, id));
  } else {
    const [created] = await db.insert(schema.practitioners).values({ ...p.data, active: true }).returning();
    redirect(`/admin/praticiens/${created.id}`);
  }
  revalidatePath("/admin/praticiens");
  return { ok: "Enregistré." };
}

export async function saveHoursAction(practitionerId: string, _: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const weekdays = form.getAll("weekday").map(String);
  const starts = form.getAll("start").map(String);
  const ends = form.getAll("end").map(String);
  const rows: { practitionerId: string; weekday: number; start: string; end: string }[] = [];
  for (let i = 0; i < weekdays.length; i++) {
    if (!starts[i] && !ends[i]) continue;
    if (!isValidHHMM(starts[i]) || !isValidHHMM(ends[i]) || starts[i] >= ends[i]) {
      return { error: `${weekdayLabels[Number(weekdays[i])] ?? "Plage"} ${starts[i] || "?"}-${ends[i] || "?"} : l'heure de fin doit suivre l'heure de début.` };
    }
    rows.push({ practitionerId, weekday: Number(weekdays[i]), start: starts[i], end: ends[i] });
  }
  await db.transaction(async (tx) => {
    await tx.delete(schema.workingHours).where(eq(schema.workingHours.practitionerId, practitionerId));
    if (rows.length) await tx.insert(schema.workingHours).values(rows);
  });
  revalidatePath(`/admin/praticiens/${practitionerId}`);
  return { ok: "Horaires enregistrés." };
}

export async function addAbsenceAction(practitionerId: string, _: FormState, form: FormData): Promise<FormState> {
  await requireStaff();
  const from = String(form.get("from") ?? "");
  const to = String(form.get("to") ?? "");
  if (!from || !to || to < from) return { error: "Dates invalides." };
  await db.insert(schema.absences).values({
    practitionerId,
    startsAt: clinicDateTime(from, "00:00"),
    endsAt: clinicDateTime(to, "23:59"),
    reason: String(form.get("reason") ?? "") || null,
  });
  revalidatePath(`/admin/praticiens/${practitionerId}`);
  return { ok: "Absence ajoutée : ces jours ne sont plus proposés aux patients." };
}

export async function deleteAbsenceAction(practitionerId: string, id: string) {
  await requireStaff();
  await db.delete(schema.absences).where(and(eq(schema.absences.id, id), eq(schema.absences.practitionerId, practitionerId)));
  revalidatePath(`/admin/praticiens/${practitionerId}`);
}

// ---------- Paramètres & comptes ----------

const settingsSchema = z.object({
  clinicName: z.string().trim().min(2),
  clinicPhone: z.string().trim(),
  clinicAddress: z.string().trim(),
  reminderHoursBefore: z.coerce.number().int().min(1).max(168),
  cancelLimitHours: z.coerce.number().int().min(0).max(168),
  bookingWindowDays: z.coerce.number().int().min(1).max(180),
  tplConfirmation: z.string().trim().min(5),
  tplReminder: z.string().trim().min(5),
  tplCancellation: z.string().trim().min(5),
  tplReschedule: z.string().trim().min(5),
});

export async function saveSettingsAction(_: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const s = settingsSchema.safeParse(Object.fromEntries(form));
  if (!s.success) return { error: `Champ invalide : ${s.error.issues[0].path.join(".")}` };
  await db.insert(schema.settings).values({ id: "default", ...s.data }).onConflictDoUpdate({ target: schema.settings.id, set: s.data });
  revalidatePath("/", "layout");
  return { ok: "Paramètres enregistrés." };
}

export async function addUserAction(_: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const name = String(form.get("name") ?? "").trim();
  const password = String(form.get("password") ?? "");
  const role = form.get("role") === "ADMIN" ? "ADMIN" : "STAFF";
  if (!email.includes("@") || !name) return { error: "Nom et e-mail requis." };
  if (password.length < 8) return { error: "Mot de passe : 8 caractères minimum." };
  try {
    await db.insert(schema.users).values({ email, name, role, passwordHash: await bcrypt.hash(password, 10) });
  } catch {
    return { error: "Un compte existe déjà avec cet e-mail." };
  }
  revalidatePath("/admin/parametres");
  return { ok: `Compte créé pour ${name}.` };
}

export async function deleteUserAction(id: string) {
  const me = await requireAdmin();
  if (id === me.userId) return;
  await db.delete(schema.users).where(eq(schema.users.id, id));
  revalidatePath("/admin/parametres");
}
