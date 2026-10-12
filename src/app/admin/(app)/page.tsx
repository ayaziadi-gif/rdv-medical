import { and, asc, eq, gt, sql } from "drizzle-orm";
import { DateTime } from "luxon";
import { db, schema } from "@/db";
import { appointmentsForDay } from "@/lib/appointments";
import { config } from "@/lib/config";
import { formatPhone } from "@/lib/phone";
import { fmtTime, inClinic, todayISO } from "@/lib/time";
import { AppointmentActions } from "./AppointmentActions";

const STATUS_LABEL = { CONFIRMED: "Confirmé", CANCELLED: "Annulé", COMPLETED: "Venu", NO_SHOW: "Absent" } as const;

export default async function Agenda({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const q = await searchParams;
  const date = q.date && /^\d{4}-\d{2}-\d{2}$/.test(q.date) ? q.date : todayISO();
  const day = DateTime.fromISO(date, { zone: config.timezone }).setLocale("fr");
  const [appts, practitioners, failed] = await Promise.all([
    appointmentsForDay(date),
    db.query.practitioners.findMany({ where: eq(schema.practitioners.active, true), orderBy: [asc(schema.practitioners.name)] }),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(schema.smsMessages)
      .where(and(eq(schema.smsMessages.status, "FAILED"), gt(schema.smsMessages.createdAt, new Date(Date.now() - 7 * 86400_000)))),
  ]);
  const active = appts.filter((a) => a.status !== "CANCELLED");
  const nextDay = (n: number) => day.plus({ days: n }).toISODate();

  return (
    <>
      <div className="page-head">
        <h1 className="cap">{day.toFormat("cccc d LLLL")}</h1>
        <form className="date-nav" action="/admin">
          <a className="btn btn-ghost btn-sm" href={`/admin?date=${nextDay(-1)}`} aria-label="Jour précédent">‹</a>
          <input type="date" name="date" defaultValue={date} aria-label="Aller à la date" />
          <button className="btn btn-ghost btn-sm">Afficher</button>
          <a className="btn btn-ghost btn-sm" href={`/admin?date=${nextDay(1)}`} aria-label="Jour suivant">›</a>
          {date !== todayISO() ? <a className="btn btn-ghost btn-sm" href="/admin">Aujourd'hui</a> : null}
        </form>
        <span className="spacer" />
        <a className="btn" href={`/admin/nouveau?date=${date}`}>Nouveau rendez-vous</a>
      </div>

      <div className="kpis">
        <div className="kpi"><b>{active.length}</b><span>rendez-vous prévus</span></div>
        <div className="kpi"><b>{appts.filter((a) => a.status === "COMPLETED").length}</b><span>patients venus</span></div>
        <div className="kpi"><b>{appts.filter((a) => a.status === "CANCELLED").length}</b><span>annulations</span></div>
        <div className="kpi">
          <b style={{ color: failed[0].n ? "var(--danger)" : undefined }}>{failed[0].n}</b>
          <span>{failed[0].n ? <a href="/admin/sms?statut=FAILED">SMS en échec (7 j)</a> : "SMS en échec (7 j)"}</span>
        </div>
      </div>

      <div className="agenda">
        {practitioners.map((p) => {
          const list = appts.filter((a) => a.practitionerId === p.id);
          return (
            <section className="agenda-col" key={p.id}>
              <div className="agenda-col-head">
                <span className="doc-dot" style={{ background: p.color }} aria-hidden />
                <h2 style={{ margin: 0, fontSize: "1.05rem" }}>{p.name}</h2>
                <small>{list.filter((a) => a.status !== "CANCELLED").length} RDV</small>
              </div>
              {list.length === 0 ? (
                <p className="muted small" style={{ padding: "1rem" }}>Aucun rendez-vous ce jour.</p>
              ) : (
                list.map((a) => (
                  <div className={`appt is-${a.status}`} key={a.id}>
                    <div className="appt-time">{fmtTime(a.startsAt)}</div>
                    <div>
                      <div className="row" style={{ gap: ".5rem" }}>
                        <a className="appt-who" href={`/admin/patients/${a.patientId}`}>
                          {a.patient.firstName} {a.patient.lastName}
                        </a>
                        <span className={`badge b-${a.status}`}>{STATUS_LABEL[a.status]}</span>
                      </div>
                      <div className="appt-meta">
                        {formatPhone(a.patient.phone)}
                        {a.reason ? <>, motif : {a.reason}</> : null}
                      </div>
                      <div className="appt-meta">
                        {a.source === "web" ? "Réservé en ligne" : "Saisi par le secrétariat"}
                        {a.reminderSentAt ? `, rappel envoyé ${inClinic(a.reminderSentAt).toFormat("dd/LL 'à' HH:mm")}` : ""}
                      </div>
                    </div>
                    <AppointmentActions id={a.id} status={a.status} date={date} time={fmtTime(a.startsAt)} future={a.startsAt > new Date()} />
                  </div>
                ))
              )}
            </section>
          );
        })}
      </div>
    </>
  );
}
