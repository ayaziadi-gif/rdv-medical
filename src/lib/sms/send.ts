import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import type { SmsKind, SmsMessage } from "@/db/schema";
import { getProvider } from "./providers";

const MAX_ATTEMPTS = 3;

/**
 * Enregistre puis envoie un SMS. Ne lève jamais d'exception : un échec d'envoi
 * ne doit pas bloquer la prise de RDV. Le statut est visible dans le journal SMS.
 */
export async function sendSms(input: {
  to: string;
  body: string;
  kind: SmsKind;
  patientId?: string | null;
  appointmentId?: string | null;
}): Promise<SmsMessage> {
  const provider = getProvider();
  const [msg] = await db
    .insert(schema.smsMessages)
    .values({
      to: input.to,
      body: input.body,
      kind: input.kind,
      patientId: input.patientId ?? null,
      appointmentId: input.appointmentId ?? null,
      provider: provider.name,
    })
    .returning();
  return deliver(msg);
}

/** Tente l'envoi (avec nouvelles tentatives) et met à jour la ligne du journal. */
export async function deliver(msg: SmsMessage): Promise<SmsMessage> {
  const provider = getProvider();
  let attempts = msg.attempts;
  let lastError = "";
  while (attempts < msg.attempts + MAX_ATTEMPTS) {
    attempts++;
    try {
      const r = await provider.send(msg.to, msg.body);
      const [updated] = await db
        .update(schema.smsMessages)
        .set({ status: "SENT", providerId: r.providerId ?? null, attempts, sentAt: new Date(), error: null, provider: provider.name })
        .where(eq(schema.smsMessages.id, msg.id))
        .returning();
      return updated;
    } catch (e) {
      lastError = e instanceof Error ? e.message : String(e);
      await new Promise((r) => setTimeout(r, 300 * attempts));
    }
  }
  console.error(`SMS ${msg.id} non envoyé: ${lastError}`);
  const [failed] = await db
    .update(schema.smsMessages)
    .set({ status: "FAILED", attempts, error: lastError.slice(0, 500) })
    .where(eq(schema.smsMessages.id, msg.id))
    .returning();
  return failed;
}

/** Renvoyer un SMS en échec (depuis l'admin). */
export async function retrySms(id: string) {
  const msg = await db.query.smsMessages.findFirst({ where: eq(schema.smsMessages.id, id) });
  if (!msg || msg.status === "SENT") return msg;
  return deliver(msg);
}
