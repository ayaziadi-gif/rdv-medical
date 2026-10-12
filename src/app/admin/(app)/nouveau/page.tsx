import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { todayISO } from "@/lib/time";
import { StaffBookingForm } from "./StaffBookingForm";

export default async function NewAppointment({ searchParams }: { searchParams: Promise<{ date?: string; patient?: string }> }) {
  const q = await searchParams;
  const practitioners = await db.query.practitioners.findMany({
    where: eq(schema.practitioners.active, true),
    orderBy: [asc(schema.practitioners.name)],
  });
  const patient = q.patient ? await db.query.patients.findFirst({ where: eq(schema.patients.id, q.patient) }) : null;
  return (
    <>
      <div className="page-head">
        <h1>Nouveau rendez-vous</h1>
      </div>
      <div className="panel" style={{ maxWidth: 760 }}>
        <StaffBookingForm
          practitioners={practitioners.map((p) => ({ id: p.id, name: p.name }))}
          defaultDate={q.date ?? todayISO()}
          patient={patient ? { firstName: patient.firstName, lastName: patient.lastName, phone: patient.phone, email: patient.email ?? "" } : null}
        />
      </div>
    </>
  );
}
