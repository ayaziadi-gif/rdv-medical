import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { Brand } from "@/components/Brand";
import { Ticket } from "@/components/Ticket";
import { canPatientModify, getByToken } from "@/lib/appointments";
import { config } from "@/lib/config";
import { maskPhone } from "@/lib/phone";
import { getSettings } from "@/lib/settings";
import { bookingDays } from "@/lib/time";
import { ManageActions } from "./ManageActions";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false } };

export default async function ManagePage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { token } = await params;
  const q = await searchParams;
  const a = await getByToken(token);
  if (!a) notFound();
  const settings = await getSettings();
  const hours = await db.query.workingHours.findMany({ where: eq(schema.workingHours.practitionerId, a.practitionerId) });
  const modifiable = await canPatientModify(a);
  const past = a.startsAt.getTime() < Date.now();

  const title =
    a.status === "CANCELLED" ? "Rendez-vous annulé"
    : q.nouveau ? "C'est réservé"
    : q.deplace ? "Rendez-vous déplacé"
    : past ? "Rendez-vous passé"
    : "Votre rendez-vous";

  return (
    <>
      <header className="public-header">
        <Brand name={settings.clinicName} />
      </header>
      <main className="public-main">
        <h1>{title}</h1>
        {q.nouveau && a.status === "CONFIRMED" ? (
          <p className="lede">
            Un SMS de confirmation part vers le {maskPhone(a.patient.phone)}. Il contient le lien de cette page pour annuler ou déplacer le rendez-vous.
          </p>
        ) : null}
        {q.deplace ? <p className="lede">Le nouvel horaire vous est confirmé par SMS.</p> : null}
        {q.annule ? <p className="lede">L'annulation vous est confirmée par SMS. Le créneau est libéré pour un autre patient.</p> : null}

        <Ticket
          startsAt={a.startsAt}
          practitioner={a.practitioner.name}
          specialty={a.practitioner.specialty}
          patient={`${a.patient.firstName} ${a.patient.lastName}`}
          address={settings.clinicAddress}
          cancelled={a.status === "CANCELLED"}
          animate={Boolean(q.nouveau || q.deplace)}
        />

        {a.status === "CONFIRMED" && !past ? (
          modifiable ? (
            <ManageActions
              token={token}
              appointmentId={a.id}
              practitionerId={a.practitionerId}
              days={bookingDays(settings.bookingWindowDays)}
              workingWeekdays={[...new Set(hours.map((h) => h.weekday))]}
              timezone={config.timezone}
            />
          ) : (
            <p className="muted" style={{ marginTop: "1.2rem" }}>
              Le rendez-vous est dans moins de {settings.cancelLimitHours} h : pour l'annuler ou le déplacer, appelez le cabinet
              {settings.clinicPhone ? <> au <a href={`tel:${settings.clinicPhone.replace(/\s/g, "")}`}>{settings.clinicPhone}</a></> : null}.
            </p>
          )
        ) : null}

        {a.status === "CANCELLED" || past ? (
          <p style={{ marginTop: "1.4rem" }}>
            <a className="btn" href="/">Prendre un nouveau rendez-vous</a>
          </p>
        ) : null}
      </main>
    </>
  );
}
