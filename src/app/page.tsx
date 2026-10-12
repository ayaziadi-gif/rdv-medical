import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { BookingFlow } from "@/components/BookingFlow";
import { Brand } from "@/components/Brand";
import { config } from "@/lib/config";
import { getSettings } from "@/lib/settings";
import { bookingDays } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function Home() {
  const settings = await getSettings();
  const practitioners = await db.query.practitioners.findMany({
    where: eq(schema.practitioners.active, true),
    with: { hours: true },
    orderBy: [asc(schema.practitioners.name)],
  });
  const options = practitioners.map((p) => ({
    id: p.id,
    name: p.name,
    specialty: p.specialty,
    color: p.color,
    slotMinutes: p.slotMinutes,
    weekdays: [...new Set(p.hours.map((h) => h.weekday))],
  }));

  return (
    <>
      <header className="public-header">
        <Brand name={settings.clinicName} />
      </header>
      <main className="public-main">
        <h1>Prendre rendez-vous</h1>
        <p className="lede">Choisissez un praticien et un horaire. Vous recevrez la confirmation par SMS, puis un rappel la veille.</p>
        {options.length ? (
          <BookingFlow practitioners={options} days={bookingDays(settings.bookingWindowDays)} timezone={config.timezone} />
        ) : (
          <div className="step">La prise de rendez-vous en ligne n'est pas encore ouverte. Appelez le cabinet{settings.clinicPhone ? ` au ${settings.clinicPhone}` : ""}.</div>
        )}
      </main>
      <footer className="public-footer">
        {settings.clinicAddress ? <p>{settings.clinicAddress}</p> : null}
        {settings.clinicPhone ? <p>En cas d'urgence ou pour toute question : <a href={`tel:${settings.clinicPhone.replace(/\s/g, "")}`}>{settings.clinicPhone}</a></p> : null}
      </footer>
    </>
  );
}
