// Usage : npm run reminders  (à planifier via cron, ex. */15 * * * *)
import "./load-env";

async function main() {
  const { sendDueReminders } = await import("../src/lib/reminders");
  const r = await sendDueReminders();
  console.log(`Rappels : ${r.sent} envoyé(s), ${r.failed} échec(s)`);
  process.exit(0);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
