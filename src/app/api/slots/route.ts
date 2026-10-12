import { NextResponse } from "next/server";
import { getAvailableSlots } from "@/lib/appointments";
import { fmtTime } from "@/lib/time";

export const dynamic = "force-dynamic";

// GET /api/slots?practitionerId=…&date=YYYY-MM-DD[&ignore=<appointmentId>]
export async function GET(req: Request) {
  const u = new URL(req.url);
  const practitionerId = u.searchParams.get("practitionerId") ?? "";
  const date = u.searchParams.get("date") ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return NextResponse.json({ slots: [] });
  const slots = await getAvailableSlots(practitionerId, date, { ignoreAppointmentId: u.searchParams.get("ignore") ?? undefined });
  return NextResponse.json({ slots: slots.map((d) => ({ iso: d.toISOString(), label: fmtTime(d) })) });
}
