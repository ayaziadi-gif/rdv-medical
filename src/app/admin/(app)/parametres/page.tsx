import { asc } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireAdmin } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { SettingsForm, UserForm, DeleteUser } from "./forms";

export default async function SettingsPage() {
  const me = await requireAdmin();
  const s = await getSettings();
  const users = await db.query.users.findMany({ orderBy: [asc(schema.users.name)] });
  return (
    <>
      <div className="page-head"><h1>Paramètres</h1></div>
      <SettingsForm settings={s} appUrl={process.env.APP_URL ?? "http://localhost:3000"} />
      <div className="panel" style={{ marginTop: "1rem" }}>
        <h2>Comptes du secrétariat</h2>
        <table>
          <thead><tr><th>Nom</th><th>E-mail</th><th>Rôle</th><th></th></tr></thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td>{u.name}</td><td>{u.email}</td><td>{u.role === "ADMIN" ? "Administrateur" : "Secrétariat"}</td>
                <td style={{ textAlign: "right" }}>{u.id !== me.userId ? <DeleteUser id={u.id} /> : <span className="muted small">vous</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <details style={{ marginTop: "1rem" }}>
          <summary>Ajouter un compte</summary>
          <div style={{ maxWidth: 520, marginTop: "1rem" }}><UserForm /></div>
        </details>
      </div>
    </>
  );
}
