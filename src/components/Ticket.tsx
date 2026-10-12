import { fmtDate, fmtTime, inClinic } from "@/lib/time";

export function Ticket({
  startsAt,
  practitioner,
  specialty,
  patient,
  address,
  cancelled,
  animate,
}: {
  startsAt: Date;
  practitioner: string;
  specialty: string;
  patient: string;
  address?: string;
  cancelled?: boolean;
  animate?: boolean;
}) {
  return (
    <div className={`ticket${cancelled ? " is-cancelled" : ""}${animate ? " ticket-enter" : ""}`}>
      <div className="ticket-top">
        <div className="ticket-time">{fmtTime(startsAt)}</div>
        <div className="ticket-date">
          {fmtDate(startsAt)} {inClinic(startsAt).year}
        </div>
      </div>
      <div className="ticket-cut" aria-hidden />
      <div className="ticket-body">
        <dl>
          <dt>Praticien</dt>
          <dd>
            {practitioner}
            <div className="muted small">{specialty}</div>
          </dd>
          <dt>Patient</dt>
          <dd>{patient}</dd>
          {address ? (
            <>
              <dt>Adresse</dt>
              <dd>{address}</dd>
            </>
          ) : null}
        </dl>
      </div>
    </div>
  );
}
