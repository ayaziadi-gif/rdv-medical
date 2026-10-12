// Données de démonstration : 1 admin, 3 praticiens avec horaires, paramètres du cabinet.
// Usage : npm run db:seed   (ADMIN_EMAIL / ADMIN_PASSWORD pour personnaliser le compte)
import "./load-env";

async function main() {
  const bcrypt = (await import("bcryptjs")).default;
  const { db, schema } = await import("../src/db");

  const email = (process.env.ADMIN_EMAIL ?? "admin@cabinet.tn").toLowerCase();
  const password = process.env.ADMIN_PASSWORD ?? "admin1234";
  await db
    .insert(schema.users)
    .values({ email, name: "Administrateur", role: "ADMIN", passwordHash: await bcrypt.hash(password, 10) })
    .onConflictDoNothing();

  await db
    .insert(schema.settings)
    .values({ id: "default", clinicName: "Cabinet El Amal", clinicPhone: "+216 71 000 000", clinicAddress: "12 avenue Habib Bourguiba, Ariana" })
    .onConflictDoNothing();

  const existing = await db.select().from(schema.practitioners);
  if (existing.length === 0) {
    const docs = [
      { name: "Dr Sarra Ben Ali", specialty: "Médecine générale", slotMinutes: 20, color: "#0f766e" },
      { name: "Dr Karim Trabelsi", specialty: "Pédiatrie", slotMinutes: 30, color: "#b45309" },
      { name: "Dr Leila Gharbi", specialty: "Dermatologie", slotMinutes: 30, color: "#7c3aed" },
    ];
    for (const d of docs) {
      const [p] = await db.insert(schema.practitioners).values(d).returning();
      const hours = [];
      for (let wd = 1; wd <= 5; wd++) {
        hours.push({ practitionerId: p.id, weekday: wd, start: "08:30", end: "12:30" });
        hours.push({ practitionerId: p.id, weekday: wd, start: "14:00", end: "17:30" });
      }
      hours.push({ practitionerId: p.id, weekday: 6, start: "09:00", end: "13:00" });
      await db.insert(schema.workingHours).values(hours);
    }
  }
  console.log(`✔ Données initiales créées. Connexion admin : ${email} / ${process.env.ADMIN_PASSWORD ? "(mot de passe fourni)" : password}`);
  process.exit(0);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
