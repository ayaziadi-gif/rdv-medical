import { and, asc, eq, gt, lt, ne, sql } from "drizzle-orm";
import { randomBytes } from "node:crypto";
import { DateTime } from "luxon";
import { db, schema, type Tx } from "@/db";
import type { Appointment, Patient, Practitioner, SmsKind } from "@/db/schema";
import { config } from "./config";
import { normalizePhone } from "./phone";
import { getSettings } from "./settings";
import { computeSlots } from "./slots";
import { sendSms } from "./sms/send";
import { renderTemplate } from "./sms/templates";

export class BookingError extends Error {}

/** Violation de l'index anti double-réservation (code PostgreSQL 23505), même enveloppée par Drizzle. */
function isDoubleBooking(e: unknown): boolean {
  for (let c: any = e; c; c = c.cause) if (c.code === "23505") return true;
  return false;
}
async function guard<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (isDoubleBooking(e)) throw new BookingError("Ce créneau vient d'être pris. Merci d'en choisir un autre.");
    throw e;
  }
}

const newToken = () => randomBytes(18).toString("base64url");

/** Créneaux libres d'un praticien pour une date (YYYY-MM-DD, heure du cabinet). */
export async function getAvailableSlots(practitionerId: string, date: string, opts: { ignoreAppointmentId?: string } = {}) {
  const practitioner = await db.query.practitioners.findFirst({
    where: and(eq(schema.practitioners.id, practitionerId), eq(schema.practitioners.active, true)),
    with: { hours: true },
  });
  if (!practitioner) return [];
  const settings = await getSettings();
  const day = DateTime.fromISO(date, { zone: config.timezone });
  const today = DateTime.now().setZone(config.timezone).startOf("day");
  if (!day.isValid || day < today || day > today.plus({ days: settings.bookingWindowDays })) return [];

  const dayStart = day.startOf("day").toJSDate();
  const dayEnd = day.endOf("day").toJSDate();
  const busy = await busyIntervals(db, practitionerId, dayStart, dayEnd, opts.ignoreAppointmentId);
  return computeSlots({ date, hours: practitioner.hours, slotMinutes: practitioner.slotMinutes, busy });
}

async function busyIntervals(tx: Tx | typeof db, practitionerId: string, from: Date, to: Date, ignoreId?: string) {
  const appts = await tx
    .select({ startsAt: schema.appointments.startsAt, endsAt: schema.appointments.endsAt, id: schema.appointments.id })
    .from(schema.appointments)
    .where(
      and(
        eq(schema.appointments.practitionerId, practitionerId),
        ne(schema.appointments.status, "CANCELLED"),
        lt(schema.appointments.startsAt, to),
        gt(schema.appointments.endsAt, from),
      ),
    );
  const abs = await tx
    .select({ startsAt: schema.absences.startsAt, endsAt: schema.absences.endsAt })
    .from(schema.absences)
    .where(and(eq(schema.absences.practitionerId, practitionerId), lt(schema.absences.startsAt, to), gt(schema.absences.endsAt, from)));
  return [...appts.filter((a) => a.id !== ignoreId), ...abs];
}

/** Verrou transactionnel par praticien : sérialise les réservations concurrentes. */
const lockPractitioner = (tx: Tx, practitionerId: string) =>
  tx.execute(sql`select pg_advisory_xact_lock(hashtext(${practitionerId}))`);

async function assertSlotFree(
  tx: Tx,
  practitioner: Practitioner & { hours: { weekday: number; start: string; end: string }[] },
  startsAt: Date,
  opts: { force?: boolean; ignoreAppointmentId?: string },
) {
  const endsAt = new Date(startsAt.getTime() + practitioner.slotMinutes * 60_000);
  const busy = await busyIntervals(tx, practitioner.id, startsAt, endsAt, opts.ignoreAppointmentId);
  if (busy.length) throw new BookingError("Ce créneau vient d'être pris. Merci d'en choisir un autre.");
  if (!opts.force) {
    const date = DateTime.fromJSDate(startsAt, { zone: config.timezone }).toISODate()!;
    const free = computeSlots({ date, hours: practitioner.hours, slotMinutes: practitioner.slotMinutes, busy: [] });
    if (!free.some((s) => s.getTime() === startsAt.getTime())) throw new BookingError("Ce créneau n'est pas disponible.");
  }
  return endsAt;
}

async function loadPractitioner(tx: Tx, id: string) {
  const p = await tx.query.practitioners.findFirst({ where: eq(schema.practitioners.id, id), with: { hours: true } });
  if (!p || !p.active) throw new BookingError("Praticien introuvable.");
  return p;
}

export interface BookingInput {
  practitionerId: string;
  startsAt: Date;
  firstName: string;
  lastName: string;
  phone: string;
  email?: string | null;
  reason?: string | null;
  notes?: string | null;
  source?: "web" | "staff";
  /** Secrétariat : autoriser un horaire hors grille (le chevauchement reste interdit) */
  force?: boolean;
  sendConfirmation?: boolean;
}

export async function bookAppointment(input: BookingInput) {
  const phone = normalizePhone(input.phone);
  if (!phone) throw new BookingError("Numéro de téléphone invalide.");
  if (input.source !== "staff" && input.startsAt.getTime() < Date.now()) throw new BookingError("Ce créneau est passé.");

  const result = await guard(() => db.transaction(async (tx) => {
    await lockPractitioner(tx, input.practitionerId);
    const practitioner = await loadPractitioner(tx, input.practitionerId);
    const endsAt = await assertSlotFree(tx, practitioner, input.startsAt, { force: input.force });

    // Un patient est identifié par son numéro de téléphone.
    const [patient] = await tx
      .insert(schema.patients)
      .values({ firstName: input.firstName.trim(), lastName: input.lastName.trim(), phone, email: input.email || null })
      .onConflictDoUpdate({
        target: schema.patients.phone,
        set: {
          firstName: input.firstName.trim(),
          lastName: input.lastName.trim(),
          ...(input.email ? { email: input.email } : {}),
        },
      })
      .returning();

    const [appointment] = await tx
      .insert(schema.appointments)
      .values({
        patientId: patient.id,
        practitionerId: practitioner.id,
        startsAt: input.startsAt,
        endsAt,
        reason: input.reason || null,
        notes: input.notes || null,
        source: input.source ?? "web",
        manageToken: newToken(),
      })
      .returning();
    return { appointment, patient, practitioner };
  }));

  if (input.sendConfirmation !== false) await notify(result.appointment, result.patient, result.practitioner, "CONFIRMATION");
  return result;
}

export async function getByToken(token: string) {
  return db.query.appointments.findFirst({
    where: eq(schema.appointments.manageToken, token),
    with: { patient: true, practitioner: true },
  });
}

/** Le patient peut-il encore modifier ce RDV en ligne ? */
export async function canPatientModify(a: Appointment) {
  const s = await getSettings();
  return a.status === "CONFIRMED" && a.startsAt.getTime() - Date.now() > s.cancelLimitHours * 3600_000;
}

export async function cancelAppointment(id: string, opts: { notifyPatient?: boolean } = {}) {
  const [a] = await db
    .update(schema.appointments)
    .set({ status: "CANCELLED", cancelledAt: new Date() })
    .where(and(eq(schema.appointments.id, id), eq(schema.appointments.status, "CONFIRMED")))
    .returning();
  if (!a) throw new BookingError("Ce rendez-vous ne peut pas être annulé.");
  if (opts.notifyPatient !== false) await notifyById(a.id, "CANCELLATION");
  return a;
}

export async function rescheduleAppointment(id: string, newStart: Date, opts: { force?: boolean; practitionerId?: string } = {}) {
  const updated = await guard(() => db.transaction(async (tx) => {
    const current = await tx.query.appointments.findFirst({ where: eq(schema.appointments.id, id) });
    if (!current || current.status !== "CONFIRMED") throw new BookingError("Ce rendez-vous ne peut pas être déplacé.");
    const practitionerId = opts.practitionerId ?? current.practitionerId;
    await lockPractitioner(tx, practitionerId);
    const practitioner = await loadPractitioner(tx, practitionerId);
    const endsAt = await assertSlotFree(tx, practitioner, newStart, { force: opts.force, ignoreAppointmentId: id });
    const [a] = await tx
      .update(schema.appointments)
      // Le rappel doit repartir pour la nouvelle date
      .set({ startsAt: newStart, endsAt, practitionerId, reminderSentAt: null })
      .where(eq(schema.appointments.id, id))
      .returning();
    return a;
  }));
  await notifyById(updated.id, "RESCHEDULE");
  return updated;
}

export async function setStatus(id: string, status: "COMPLETED" | "NO_SHOW" | "CONFIRMED") {
  await db.update(schema.appointments).set({ status }).where(eq(schema.appointments.id, id));
}

export async function notifyById(id: string, kind: SmsKind) {
  const a = await db.query.appointments.findFirst({
    where: eq(schema.appointments.id, id),
    with: { patient: true, practitioner: true },
  });
  if (a) return notify(a, a.patient, a.practitioner, kind);
}

/** Construit le texte depuis le modèle du cabinet et envoie le SMS (si le patient l'accepte). */
export async function notify(a: Appointment, patient: Patient, practitioner: Practitioner, kind: SmsKind) {
  if (!patient.smsOptIn) return null;
  const s = await getSettings();
  const tpl =
    kind === "CONFIRMATION" ? s.tplConfirmation
    : kind === "REMINDER" ? s.tplReminder
    : kind === "CANCELLATION" ? s.tplCancellation
    : s.tplReschedule;
  const body = renderTemplate(tpl, {
    clinic: s.clinicName,
    patientFirstName: patient.firstName,
    practitioner: practitioner.name,
    startsAt: a.startsAt,
    manageToken: a.manageToken,
  });
  return sendSms({ to: patient.phone, body, kind, patientId: patient.id, appointmentId: a.id });
}

/** RDV d'une journée (agenda du secrétariat). */
export async function appointmentsForDay(date: string, practitionerId?: string) {
  const day = DateTime.fromISO(date, { zone: config.timezone });
  return db.query.appointments.findMany({
    where: and(
      gt(schema.appointments.startsAt, day.startOf("day").minus({ milliseconds: 1 }).toJSDate()),
      lt(schema.appointments.startsAt, day.endOf("day").toJSDate()),
      practitionerId ? eq(schema.appointments.practitionerId, practitionerId) : undefined,
    ),
    with: { patient: true, practitioner: true },
    orderBy: [asc(schema.appointments.startsAt)],
  });
}
