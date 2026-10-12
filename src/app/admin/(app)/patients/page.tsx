import { desc, ilike, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { formatPhone } from "@/lib/phone";

export default async function Patients({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
  const term = q.trim();
  const digits = term.replace(/\D/g, "");
  const rows = await db
    .select({
      p: schema.patients,
      visits: sql<number>`(select count(*)::int from appointments a where a.patient_id = ${schema.patients.id} and a.status <> 'CANCELLED')`,
      last: sql<Date | null>`(select max(a.starts_at) from appointments a where a.patient_id = ${schema.patients.id})`,
    })
    .from(schema.patients)
    .where(
      term
        ? or(
            ilike(schema.patients.lastName, `%${term}%`),
            ilike(schema.patients.firstName, `%${term}%`),
            digits.length >= 3 ? ilike(schema.patients.phone, `%${digits}%`) : undefined,
          )
        : undefined,
    )
    .orderBy(desc(schema.patients.createdAt))
    .limit(100);

  return (
    <>
      <div className="page-head">
        <h1>Patients</h1>
        <form className="row" action="/admin/patients" style={{ marginLeft: "auto" }}>
          <input name="q" defaultValue={q} placeholder="Nom ou téléphone" aria-label="Rechercher un patient" style={{ width: 240 }} />
          <button className="btn btn-ghost">Rechercher</button>
        </form>
      </div>
      <div className="panel table-wrap">
        {rows.length === 0 ? (
          <p className="muted">{term ? `Aucun patient ne correspond à « ${term} ».` : "Aucun patient pour l'instant. Ils apparaissent ici dès leur première réservation."}</p>
        ) : (
          <table>
            <thead>
              <tr><th>Patient</th><th>Téléphone</th><th>RDV</th><th>Dernier RDV</th><th>SMS</th></tr>
            </thead>
            <tbody>
              {rows.map(({ p, visits, last }) => (
                <tr key={p.id}>
                  <td><a href={`/admin/patients/${p.id}`}>{p.lastName.toUpperCase()} {p.firstName}</a></td>
                  <td>{formatPhone(p.phone)}</td>
                  <td>{visits}</td>
                  <td>{last ? new Date(last).toLocaleDateString("fr-FR", { timeZone: process.env.APP_TIMEZONE ?? "Africa/Tunis" }) : "—"}</td>
                  <td>{p.smsOptIn ? "Oui" : <span className="badge b-CANCELLED">Refusés</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
