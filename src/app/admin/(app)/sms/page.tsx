import { and, desc, eq, gt, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { formatPhone } from "@/lib/phone";
import { getProvider } from "@/lib/sms/providers";
import { smsSegments } from "@/lib/sms/templates";
import { inClinic } from "@/lib/time";
import { CustomSmsForm, RetryButton } from "./forms";

const KIND = { CONFIRMATION: "Confirmation", REMINDER: "Rappel", CANCELLATION: "Annulation", RESCHEDULE: "Déplacement", CUSTOM: "Message libre" } as const;
const STATUS = { SENT: "Envoyé", FAILED: "Échec", PENDING: "En attente" } as const;

export default async function SmsPage({ searchParams }: { searchParams: Promise<{ statut?: string }> }) {
  const { statut } = await searchParams;
  const filter = statut === "FAILED" || statut === "SENT" ? statut : undefined;
  const since = new Date(Date.now() - 30 * 86400_000);
  const [messages, stats] = await Promise.all([
    db.query.smsMessages.findMany({
      where: filter ? eq(schema.smsMessages.status, filter) : undefined,
      with: { patient: true },
      orderBy: [desc(schema.smsMessages.createdAt)],
      limit: 200,
    }),
    db
      .select({ status: schema.smsMessages.status, body: schema.smsMessages.body })
      .from(schema.smsMessages)
      .where(and(gt(schema.smsMessages.createdAt, since))),
  ]);
  const sent = stats.filter((s) => s.status === "SENT");
  const failed = stats.filter((s) => s.status === "FAILED").length;
  const segments = sent.reduce((n, s) => n + smsSegments(s.body).segments, 0);
  const provider = getProvider().name;

  return (
    <>
      <div className="page-head">
        <h1>SMS</h1>
        <span className="spacer" />
        <span className="muted small">
          Fournisseur : <b>{provider}</b>
          {provider === "console" ? " (mode test : aucun SMS réel n'est envoyé)" : ""}
        </span>
      </div>
      <div className="kpis">
        <div className="kpi"><b>{sent.length}</b><span>SMS envoyés (30 j)</span></div>
        <div className="kpi"><b>{segments}</b><span>SMS facturés estimés (30 j)</span></div>
        <div className="kpi"><b style={{ color: failed ? "var(--danger)" : undefined }}>{failed}</b><span>échecs (30 j)</span></div>
      </div>

      <div className="panel">
        <h2>Envoyer un message</h2>
        <CustomSmsForm />
      </div>

      <div className="panel table-wrap">
        <div className="row" style={{ marginBottom: ".6rem" }}>
          <h2 style={{ margin: 0 }}>Journal</h2>
          <span className="spacer" />
          <a className="btn btn-ghost btn-sm" href="/admin/sms" aria-current={!filter ? "page" : undefined}>Tous</a>
          <a className="btn btn-ghost btn-sm" href="/admin/sms?statut=FAILED">Échecs</a>
        </div>
        {messages.length === 0 ? <p className="muted">Aucun SMS {filter === "FAILED" ? "en échec" : "pour l'instant"}.</p> : (
          <table>
            <thead><tr><th>Date</th><th>Destinataire</th><th>Type</th><th>Message</th><th>Statut</th><th></th></tr></thead>
            <tbody>
              {messages.map((m) => (
                <tr key={m.id}>
                  <td style={{ whiteSpace: "nowrap" }}>{inClinic(m.createdAt).toFormat("dd/LL HH:mm")}</td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    {m.patient ? <a href={`/admin/patients/${m.patient.id}`}>{m.patient.firstName} {m.patient.lastName}</a> : null}
                    <div className="small muted">{formatPhone(m.to)}</div>
                  </td>
                  <td>{KIND[m.kind]}</td>
                  <td className="small" style={{ maxWidth: 420 }}>{m.body}{m.error ? <div style={{ color: "var(--danger)" }}>{m.error}</div> : null}</td>
                  <td><span className={`badge b-${m.status}`}>{STATUS[m.status]}</span></td>
                  <td>{m.status === "FAILED" ? <RetryButton id={m.id} /> : null}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
