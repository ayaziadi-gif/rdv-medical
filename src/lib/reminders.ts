import { sql } from "drizzle-orm";
import { db } from "@/db";
import { notifyById } from "./appointments";
import { getSettings } from "./settings";

/**
 * Envoie les rappels des RDV qui commencent dans les `reminderHoursBefore` prochaines heures.
 * À appeler régulièrement (toutes les 10-15 min) via /api/cron/reminders ou `npm run reminders`.
 *
 * - Idempotent : chaque RDV est « réservé » atomiquement (reminder_sent_at) avant l'envoi,
 *   donc deux exécutions simultanées n'envoient jamais deux rappels.
 * - Un RDV pris il y a moins de 2 h n'a pas de rappel (le patient vient de recevoir sa confirmation).
 */
export async function sendDueReminders(now = new Date()) {
  const s = await getSettings();
  const horizon = new Date(now.getTime() + s.reminderHoursBefore * 3600_000);
  const recent = new Date(now.getTime() - 2 * 3600_000);

  const claimed = await db.execute<{ id: string }>(sql`
    update appointments set reminder_sent_at = ${now}
    where id in (
      select a.id from appointments a
      join patients p on p.id = a.patient_id
      where a.status = 'CONFIRMED'
        and a.reminder_sent_at is null
        and a.starts_at > ${now}
        and a.starts_at <= ${horizon}
        and a.created_at <= ${recent}
        and p.sms_opt_in = true
      for update of a skip locked
    )
    returning id`);

  let sent = 0;
  let failed = 0;
  for (const { id } of claimed.rows) {
    const msg = await notifyById(id, "REMINDER");
    if (msg?.status === "SENT") sent++;
    else failed++;
  }
  return { checked: claimed.rows.length, sent, failed };
}
