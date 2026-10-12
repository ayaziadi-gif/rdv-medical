"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import {
  BookingError,
  bookAppointment,
  canPatientModify,
  cancelAppointment,
  getByToken,
  rescheduleAppointment,
} from "@/lib/appointments";
import { rateLimit } from "@/lib/rate-limit";

export type ActionState = { error?: string; ok?: string } | null;

const bookingSchema = z.object({
  practitionerId: z.string().min(1, "Choisissez un praticien."),
  startsAt: z.string().datetime({ message: "Choisissez un créneau." }),
  firstName: z.string().trim().min(1, "Indiquez votre prénom.").max(60),
  lastName: z.string().trim().min(1, "Indiquez votre nom.").max(60),
  phone: z.string().trim().min(6, "Indiquez votre numéro de mobile."),
  email: z.union([z.literal(""), z.string().trim().email("Adresse e-mail invalide.")]).optional(),
  reason: z.string().trim().max(200).optional(),
  consent: z.literal("on", { message: "Acceptez de recevoir les SMS liés à votre rendez-vous." }),
  website: z.string().max(0).optional(), // champ piège anti-robots
});

async function clientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0].trim() ?? h.get("x-real-ip") ?? "local";
}

export async function bookAction(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = bookingSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (!rateLimit(`book:${await clientIp()}`, 8, 60 * 60_000)) {
    return { error: "Trop de réservations depuis cet appareil. Appelez le cabinet pour réserver." };
  }
  let token: string;
  try {
    const d = parsed.data;
    const { appointment } = await bookAppointment({
      practitionerId: d.practitionerId,
      startsAt: new Date(d.startsAt),
      firstName: d.firstName,
      lastName: d.lastName,
      phone: d.phone,
      email: d.email || null,
      reason: d.reason || null,
      source: "web",
    });
    token = appointment.manageToken;
  } catch (e) {
    if (e instanceof BookingError) return { error: e.message };
    throw e;
  }
  redirect(`/r/${token}?nouveau=1`);
}

export async function cancelByTokenAction(token: string): Promise<ActionState> {
  const a = await getByToken(token);
  if (!a) return { error: "Rendez-vous introuvable." };
  if (!(await canPatientModify(a))) return { error: "Ce rendez-vous ne peut plus être annulé en ligne. Appelez le cabinet." };
  await cancelAppointment(a.id);
  redirect(`/r/${token}?annule=1`);
}

export async function rescheduleByTokenAction(token: string, _: ActionState, form: FormData): Promise<ActionState> {
  const startsAt = z.string().datetime().safeParse(form.get("startsAt"));
  if (!startsAt.success) return { error: "Choisissez un nouveau créneau." };
  const a = await getByToken(token);
  if (!a) return { error: "Rendez-vous introuvable." };
  if (!(await canPatientModify(a))) return { error: "Ce rendez-vous ne peut plus être déplacé en ligne. Appelez le cabinet." };
  try {
    await rescheduleAppointment(a.id, new Date(startsAt.data));
  } catch (e) {
    if (e instanceof BookingError) return { error: e.message };
    throw e;
  }
  redirect(`/r/${token}?deplace=1`);
}
