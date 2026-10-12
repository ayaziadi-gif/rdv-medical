// Tests sur une vraie base PostgreSQL : lancés seulement si TEST_DATABASE_URL est défini.
// Ex. : TEST_DATABASE_URL=postgresql://postgres@localhost:5432/rdv_test npm test
import { beforeAll, describe, expect, it } from "vitest";
import { Pool } from "pg";

const url = process.env.TEST_DATABASE_URL;
const d = url ? describe : describe.skip;

d("parcours complet avec la base", () => {
  let lib: typeof import("@/lib/appointments");
  let reminders: typeof import("@/lib/reminders");
  let providers: typeof import("@/lib/sms/providers");
  let db: typeof import("@/db");
  const sent: string[] = [];
  let practitionerId = "";

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    const pool = new Pool({ connectionString: url });
    await pool.query("drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public;");
    const { drizzle } = await import("drizzle-orm/node-postgres");
    const { migrate } = await import("drizzle-orm/node-postgres/migrator");
    await migrate(drizzle(pool), { migrationsFolder: "./drizzle" });
    await pool.end();

    db = await import("@/db");
    lib = await import("@/lib/appointments");
    reminders = await import("@/lib/reminders");
    providers = await import("@/lib/sms/providers");
    providers.setProvider({ name: "test", send: async (to, body) => (sent.push(`${to}|${body}`), { providerId: "t" }) });

    const [p] = await db.db.insert(db.schema.practitioners).values({ name: "Dr Test", specialty: "MG", slotMinutes: 30 }).returning();
    practitionerId = p.id;
    await db.db.insert(db.schema.workingHours).values([1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ practitionerId, weekday, start: "00:00", end: "23:59" })));
  });

  const inHours = (h: number) => {
    const d = new Date(Date.now() + h * 3600_000);
    d.setUTCMinutes(d.getUTCMinutes() < 30 ? 0 : 30, 0, 0);
    return d;
  };
  const book = (startsAt: Date, phone = "20123456") =>
    lib.bookAppointment({ practitionerId, startsAt, firstName: "Amira", lastName: "Test", phone });

  it("réserve, envoie la confirmation, refuse le double", async () => {
    const at = inHours(48);
    const { appointment } = await book(at);
    expect(appointment.status).toBe("CONFIRMED");
    expect(sent.at(-1)).toContain("RDV confirmé");
    await expect(book(at, "55111222")).rejects.toThrow(/pris/);
  });

  it("réservations simultanées sur le même créneau : une seule passe", async () => {
    const at = inHours(50);
    const results = await Promise.allSettled([book(at, "22000001"), book(at, "22000002"), book(at, "22000003")]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });

  it("refuse un horaire hors grille", async () => {
    const at = new Date(inHours(30).getTime() + 10 * 60_000);
    await expect(book(at)).rejects.toThrow(/disponible/);
  });

  it("envoie chaque rappel une seule fois, même en exécutions parallèles", async () => {
    const at = inHours(10);
    const { appointment } = await book(at, "29999999");
    // simule une réservation faite il y a 3 jours
    const { eq } = await import("drizzle-orm");
    await db.db.update(db.schema.appointments).set({ createdAt: new Date(Date.now() - 3 * 86400_000) }).where(eq(db.schema.appointments.id, appointment.id));
    const before = sent.length;
    const [a, b] = await Promise.all([reminders.sendDueReminders(), reminders.sendDueReminders()]);
    expect(a.sent + b.sent).toBe(1);
    expect(sent.length - before).toBe(1);
    expect(sent.at(-1)).toMatch(/rappel/);
    expect((await reminders.sendDueReminders()).sent).toBe(0);
  });

  it("déplacer remet le rappel à zéro et prévient ; annuler libère le créneau", async () => {
    const { appointment } = await book(inHours(72), "28888888");
    const moved = await lib.rescheduleAppointment(appointment.id, inHours(74));
    expect(moved.reminderSentAt).toBeNull();
    expect(sent.at(-1)).toContain("déplacé");
    await lib.cancelAppointment(appointment.id);
    expect(sent.at(-1)).toContain("annulé");
    await expect(book(inHours(74), "27777777")).resolves.toBeTruthy();
  });

  it("n'envoie rien au patient qui a refusé les SMS", async () => {
    const { appointment, patient } = await book(inHours(80), "26666666");
    const { eq } = await import("drizzle-orm");
    await db.db.update(db.schema.patients).set({ smsOptIn: false }).where(eq(db.schema.patients.id, patient.id));
    const before = sent.length;
    await lib.cancelAppointment(appointment.id);
    expect(sent.length).toBe(before);
  });
});
