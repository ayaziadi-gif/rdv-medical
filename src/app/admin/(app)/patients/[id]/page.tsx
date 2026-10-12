import { desc, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db, schema } from "@/db";
import { fmtDateTime, inClinic } from "@/lib/time";
import { PatientForm } from "./PatientForm";

const STATUS = { CONFIRMED: "Confirmé", CANCELLED: "Annulé", COMPLETED: "Venu", NO_SHOW: "Absent" } as const;
const KIND = { CONFIRMATION: "Confirmation", REMINDER: "Rappel", CANCELLATION: "Annulation", RESCHEDULE: "Déplacement", CUSTOM: "Message libre" } as const;

export default async function PatientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const patient = await db.query.patients.findFirst({ where: eq(schema.patients.id, id) });
  if (!patient) notFound();
  const [appts, sms] = await Promise.all([
    db.query.appointments.findMany({
      where: eq(schema.appointments.patientId, id),
      with: { practitioner: true },
      orderBy: [desc(schema.appointments.startsAt)],
    }),
    db.query.smsMessages.findMany({ where: eq(schema.smsMessages.patientId, id), orderBy: [desc(schema.smsMessages.createdAt)], limit: 30 }),
  ]);
  const noShows = appts.filter((a) => a.status === "NO_SHOW").length;

  return (
    <>
      <div className="page-head">
        <h1>{patient.firstName} {patient.lastName}</h1>
        {noShows ? <span className="badge b-NO_SHOW">{noShows} absence{noShows > 1 ? "s" : ""}</span> : null}
        <span className="spacer" />
        <a className="btn" href={`/admin/nouveau?patient=${patient.id}`}>Nouveau rendez-vous</a>
      </div>
      <div className="agenda" style={{ gridTemplateColumns: "minmax(280px, 380px) 1fr" }}>
        <div className="panel">
          <h2>Fiche</h2>
          <PatientForm patient={patient} />
        </div>
        <div>
          <div className="panel table-wrap">
            <h2>Rendez-vous</h2>
            {appts.length === 0 ? <p className="muted">Aucun rendez-vous.</p> : (
              <table>
                <thead><tr><th>Date</th><th>Praticien</th><th>Motif</th><th>Statut</th></tr></thead>
                <tbody>
                  {appts.map((a) => (
                    <tr key={a.id}>
                      <td><a href={`/admin?date=${inClinic(a.startsAt).toISODate()}`}>{fmtDateTime(a.startsAt)}</a></td>
                      <td>{a.practitioner.name}</td>
                      <td>{a.reason ?? ""}{a.notes ? <div className="small muted">{a.notes}</div> : null}</td>
                      <td><span className={`badge b-${a.status}`}>{STATUS[a.status]}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
          <div className="panel table-wrap">
            <h2>SMS envoyés</h2>
            {sms.length === 0 ? <p className="muted">Aucun SMS.</p> : (
              <table>
                <thead><tr><th>Date</th><th>Type</th><th>Message</th><th>Statut</th></tr></thead>
                <tbody>
                  {sms.map((m) => (
                    <tr key={m.id}>
                      <td style={{ whiteSpace: "nowrap" }}>{inClinic(m.createdAt).toFormat("dd/LL HH:mm")}</td>
                      <td>{KIND[m.kind]}</td>
                      <td className="small">{m.body}</td>
                      <td><span className={`badge b-${m.status}`}>{m.status === "SENT" ? "Envoyé" : m.status === "FAILED" ? "Échec" : "En attente"}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
