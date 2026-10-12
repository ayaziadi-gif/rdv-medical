import { asc } from "drizzle-orm";
import { db, schema } from "@/db";
import { getSession } from "@/lib/auth";
import { weekdayLabels } from "@/lib/time";

export default async function Practitioners() {
  const session = await getSession();
  const list = await db.query.practitioners.findMany({ with: { hours: true }, orderBy: [asc(schema.practitioners.name)] });
  return (
    <>
      <div className="page-head">
        <h1>Praticiens</h1>
        <span className="spacer" />
        {session?.role === "ADMIN" ? <a className="btn" href="/admin/praticiens/nouveau">Ajouter un praticien</a> : null}
      </div>
      <div className="panel table-wrap">
        <table>
          <thead><tr><th>Praticien</th><th>Spécialité</th><th>Créneau</th><th>Jours de consultation</th><th>Réservation en ligne</th></tr></thead>
          <tbody>
            {list.map((p) => (
              <tr key={p.id}>
                <td><span className="doc-dot" style={{ background: p.color, display: "inline-block", marginRight: 8 }} /><a href={`/admin/praticiens/${p.id}`}>{p.name}</a></td>
                <td>{p.specialty}</td>
                <td>{p.slotMinutes} min</td>
                <td>{[...new Set(p.hours.map((h) => h.weekday))].sort().map((d) => weekdayLabels[d].slice(0, 3)).join(", ") || "Aucun horaire"}</td>
                <td>{p.active ? "Ouverte" : <span className="badge b-CANCELLED">Fermée</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
