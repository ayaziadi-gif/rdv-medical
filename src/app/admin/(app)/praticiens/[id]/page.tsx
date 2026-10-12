import { asc, eq, gt } from "drizzle-orm";
import { and } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db, schema } from "@/db";
import { getSession } from "@/lib/auth";
import { inClinic } from "@/lib/time";
import { AbsenceForm, DeleteAbsence, HoursEditor, PractitionerForm } from "./forms";

export default async function PractitionerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const isAdmin = (await getSession())?.role === "ADMIN";
  if (id === "nouveau") {
    return (
      <>
        <div className="page-head"><h1>Nouveau praticien</h1></div>
        <div className="panel" style={{ maxWidth: 560 }}><PractitionerForm practitioner={null} /></div>
      </>
    );
  }
  const p = await db.query.practitioners.findFirst({ where: eq(schema.practitioners.id, id), with: { hours: true } });
  if (!p) notFound();
  const absences = await db.query.absences.findMany({
    where: and(eq(schema.absences.practitionerId, id), gt(schema.absences.endsAt, new Date())),
    orderBy: [asc(schema.absences.startsAt)],
  });
  const hours = [...p.hours].sort((a, b) => a.weekday - b.weekday || a.start.localeCompare(b.start));

  return (
    <>
      <div className="page-head"><h1>{p.name}</h1></div>
      <div className="agenda" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))" }}>
        <div className="panel">
          <h2>Profil</h2>
          {isAdmin ? <PractitionerForm practitioner={p} /> : <p>{p.specialty}, créneaux de {p.slotMinutes} min.</p>}
        </div>
        <div className="panel">
          <h2>Horaires de consultation</h2>
          <p className="muted small">Les patients ne voient que les créneaux compris dans ces plages. Ajoutez deux plages pour une pause déjeuner.</p>
          {isAdmin ? <HoursEditor practitionerId={p.id} initial={hours.map(({ weekday, start, end }) => ({ weekday, start, end }))} /> : null}
        </div>
        <div className="panel">
          <h2>Congés et absences</h2>
          <AbsenceForm practitionerId={p.id} />
          {absences.length ? (
            <table style={{ marginTop: "1rem" }}>
              <tbody>
                {absences.map((a) => (
                  <tr key={a.id}>
                    <td>Du {inClinic(a.startsAt).toFormat("dd/LL/yyyy")} au {inClinic(a.endsAt).toFormat("dd/LL/yyyy")}{a.reason ? <div className="small muted">{a.reason}</div> : null}</td>
                    <td style={{ textAlign: "right" }}><DeleteAbsence practitionerId={p.id} id={a.id} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <p className="muted small" style={{ marginTop: "1rem" }}>Aucune absence à venir.</p>}
        </div>
      </div>
    </>
  );
}
