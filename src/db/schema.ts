import { sql } from "drizzle-orm";
import { relations } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { randomUUID } from "node:crypto";

const id = () => text("id").primaryKey().$defaultFn(() => randomUUID());
const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

export const roleEnum = pgEnum("role", ["ADMIN", "STAFF"]);
export const appointmentStatusEnum = pgEnum("appointment_status", [
  "CONFIRMED",
  "CANCELLED",
  "COMPLETED",
  "NO_SHOW",
]);
export const smsKindEnum = pgEnum("sms_kind", [
  "CONFIRMATION",
  "REMINDER",
  "CANCELLATION",
  "RESCHEDULE",
  "CUSTOM",
]);
export const smsStatusEnum = pgEnum("sms_status", ["PENDING", "SENT", "FAILED"]);

/** Comptes du secrétariat / administrateurs */
export const users = pgTable("users", {
  id: id(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  role: roleEnum("role").notNull().default("STAFF"),
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const practitioners = pgTable("practitioners", {
  id: id(),
  name: text("name").notNull(),
  specialty: text("specialty").notNull(),
  /** Durée d'un créneau en minutes */
  slotMinutes: integer("slot_minutes").notNull().default(30),
  active: boolean("active").notNull().default(true),
  color: text("color").notNull().default("#0f766e"),
  createdAt: ts("created_at").notNull().defaultNow(),
});

/** Plage horaire hebdomadaire, en heure locale du cabinet. Plusieurs plages par jour possibles. */
export const workingHours = pgTable(
  "working_hours",
  {
    id: id(),
    practitionerId: text("practitioner_id")
      .notNull()
      .references(() => practitioners.id, { onDelete: "cascade" }),
    /** 1 = lundi … 7 = dimanche (ISO) */
    weekday: integer("weekday").notNull(),
    /** "HH:mm" */
    start: text("start").notNull(),
    end: text("end").notNull(),
  },
  (t) => [index("working_hours_practitioner_idx").on(t.practitionerId)],
);

/** Congés / indisponibilités ponctuelles */
export const absences = pgTable(
  "absences",
  {
    id: id(),
    practitionerId: text("practitioner_id")
      .notNull()
      .references(() => practitioners.id, { onDelete: "cascade" }),
    startsAt: ts("starts_at").notNull(),
    endsAt: ts("ends_at").notNull(),
    reason: text("reason"),
  },
  (t) => [index("absences_practitioner_idx").on(t.practitionerId, t.startsAt)],
);

export const patients = pgTable("patients", {
  id: id(),
  firstName: text("first_name").notNull(),
  lastName: text("last_name").notNull(),
  /** Format E.164, ex. +21620123456 */
  phone: text("phone").notNull().unique(),
  email: text("email"),
  smsOptIn: boolean("sms_opt_in").notNull().default(true),
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const appointments = pgTable(
  "appointments",
  {
    id: id(),
    patientId: text("patient_id")
      .notNull()
      .references(() => patients.id),
    practitionerId: text("practitioner_id")
      .notNull()
      .references(() => practitioners.id),
    startsAt: ts("starts_at").notNull(),
    endsAt: ts("ends_at").notNull(),
    status: appointmentStatusEnum("status").notNull().default("CONFIRMED"),
    reason: text("reason"),
    notes: text("notes"),
    /** Jeton secret du lien de gestion envoyé par SMS */
    manageToken: text("manage_token").notNull().unique(),
    source: text("source").notNull().default("web"),
    reminderSentAt: ts("reminder_sent_at"),
    cancelledAt: ts("cancelled_at"),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at")
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    index("appointments_practitioner_idx").on(t.practitionerId, t.startsAt),
    index("appointments_starts_status_idx").on(t.startsAt, t.status),
    // Anti double-réservation : un seul RDV actif par praticien et par heure de début.
    uniqueIndex("appointments_no_double_booking")
      .on(t.practitionerId, t.startsAt)
      .where(sql`status <> 'CANCELLED'`),
  ],
);

export const smsMessages = pgTable(
  "sms_messages",
  {
    id: id(),
    patientId: text("patient_id").references(() => patients.id),
    appointmentId: text("appointment_id").references(() => appointments.id),
    to: text("to").notNull(),
    body: text("body").notNull(),
    kind: smsKindEnum("kind").notNull(),
    status: smsStatusEnum("status").notNull().default("PENDING"),
    provider: text("provider").notNull(),
    providerId: text("provider_id"),
    error: text("error"),
    attempts: integer("attempts").notNull().default(0),
    createdAt: ts("created_at").notNull().defaultNow(),
    sentAt: ts("sent_at"),
  },
  (t) => [index("sms_created_idx").on(t.createdAt), index("sms_status_idx").on(t.status)],
);

/** Paramètres du cabinet (une seule ligne, id = "default") */
export const settings = pgTable("settings", {
  id: text("id").primaryKey().default("default"),
  clinicName: text("clinic_name").notNull().default("Cabinet Médical"),
  clinicPhone: text("clinic_phone").notNull().default(""),
  clinicAddress: text("clinic_address").notNull().default(""),
  reminderHoursBefore: integer("reminder_hours_before").notNull().default(24),
  cancelLimitHours: integer("cancel_limit_hours").notNull().default(4),
  bookingWindowDays: integer("booking_window_days").notNull().default(30),
  tplConfirmation: text("tpl_confirmation")
    .notNull()
    .default("{clinic}: RDV confirmé le {date} à {heure} avec {praticien}. Gérer: {lien}"),
  tplReminder: text("tpl_reminder")
    .notNull()
    .default("{clinic}: rappel, RDV {quand} à {heure} avec {praticien}. Annuler/déplacer: {lien}"),
  tplCancellation: text("tpl_cancellation")
    .notNull()
    .default("{clinic}: votre RDV du {date} à {heure} est annulé. Reprendre RDV: {site}"),
  tplReschedule: text("tpl_reschedule")
    .notNull()
    .default("{clinic}: RDV déplacé au {date} à {heure} avec {praticien}. Gérer: {lien}"),
});

export type Practitioner = typeof practitioners.$inferSelect;
export type WorkingHours = typeof workingHours.$inferSelect;
export type Absence = typeof absences.$inferSelect;
export type Patient = typeof patients.$inferSelect;
export type Appointment = typeof appointments.$inferSelect;
export type SmsMessage = typeof smsMessages.$inferSelect;
export type Settings = typeof settings.$inferSelect;
export type AppointmentStatus = (typeof appointmentStatusEnum.enumValues)[number];
export type SmsKind = (typeof smsKindEnum.enumValues)[number];

// --- Relations (pour db.query.*.findMany({ with: … })) ---

export const practitionersRelations = relations(practitioners, ({ many }) => ({
  hours: many(workingHours),
  absences: many(absences),
  appointments: many(appointments),
}));
export const workingHoursRelations = relations(workingHours, ({ one }) => ({
  practitioner: one(practitioners, { fields: [workingHours.practitionerId], references: [practitioners.id] }),
}));
export const absencesRelations = relations(absences, ({ one }) => ({
  practitioner: one(practitioners, { fields: [absences.practitionerId], references: [practitioners.id] }),
}));
export const patientsRelations = relations(patients, ({ many }) => ({
  appointments: many(appointments),
  smsMessages: many(smsMessages),
}));
export const appointmentsRelations = relations(appointments, ({ one, many }) => ({
  patient: one(patients, { fields: [appointments.patientId], references: [patients.id] }),
  practitioner: one(practitioners, { fields: [appointments.practitionerId], references: [practitioners.id] }),
  smsMessages: many(smsMessages),
}));
export const smsMessagesRelations = relations(smsMessages, ({ one }) => ({
  patient: one(patients, { fields: [smsMessages.patientId], references: [patients.id] }),
  appointment: one(appointments, { fields: [smsMessages.appointmentId], references: [appointments.id] }),
}));
