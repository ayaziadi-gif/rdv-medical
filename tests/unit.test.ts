import { describe, expect, it } from "vitest";
import { normalizePhone, formatPhone } from "@/lib/phone";
import { computeSlots } from "@/lib/slots";
import { smsSegments } from "@/lib/sms/segments";
import { renderTemplate } from "@/lib/sms/templates";
import { httpProvider } from "@/lib/sms/providers";
import { relativeDay } from "@/lib/time";

const Z = "Africa/Tunis";

describe("téléphone", () => {
  it("normalise les formats tunisiens courants", () => {
    for (const v of ["20123456", "20 123 456", "+216 20-123-456", "0021620123456"]) expect(normalizePhone(v)).toBe("+21620123456");
  });
  it("accepte un numéro étranger complet", () => expect(normalizePhone("+33 6 12 34 56 78")).toBe("+33612345678"));
  it("refuse les numéros invalides", () => {
    expect(normalizePhone("123")).toBeNull();
    expect(normalizePhone("2012345")).toBeNull(); // 7 chiffres en Tunisie
    expect(normalizePhone("abc")).toBeNull();
  });
  it("formate pour l'affichage", () => expect(formatPhone("+21620123456")).toBe("+216 20 123 456"));
});

describe("créneaux", () => {
  const hours = [
    { weekday: 2, start: "08:30", end: "10:00" },
    { weekday: 2, start: "14:00", end: "15:00" },
  ];
  const past = new Date("2020-01-01T00:00:00Z");
  it("découpe les plages en créneaux (heure locale)", () => {
    const s = computeSlots({ date: "2026-10-13", hours, slotMinutes: 30, busy: [], now: past, zone: Z });
    expect(s.map((d) => d.toISOString())).toEqual([
      "2026-10-13T07:30:00.000Z", "2026-10-13T08:00:00.000Z", "2026-10-13T08:30:00.000Z",
      "2026-10-13T13:00:00.000Z", "2026-10-13T13:30:00.000Z",
    ]);
  });
  it("ignore les jours sans horaires", () => {
    expect(computeSlots({ date: "2026-10-12", hours, slotMinutes: 30, busy: [], now: past, zone: Z })).toEqual([]);
  });
  it("retire les créneaux occupés et chevauchés", () => {
    const busy = [{ startsAt: new Date("2026-10-13T08:10:00Z"), endsAt: new Date("2026-10-13T08:20:00Z") }];
    const s = computeSlots({ date: "2026-10-13", hours, slotMinutes: 30, busy, now: past, zone: Z });
    expect(s.map((d) => d.toISOString())).not.toContain("2026-10-13T08:00:00.000Z");
    expect(s).toHaveLength(4);
  });
  it("ne propose pas de créneau trop proche", () => {
    const now = new Date("2026-10-13T07:45:00Z"); // 08:45 locale, délai 60 min
    const s = computeSlots({ date: "2026-10-13", hours, slotMinutes: 30, busy: [], now, zone: Z });
    expect(s[0].toISOString()).toBe("2026-10-13T13:00:00.000Z");
  });
  it("ne déborde pas de la fin de plage", () => {
    const s = computeSlots({ date: "2026-10-13", hours: [{ weekday: 2, start: "09:00", end: "09:50" }], slotMinutes: 20, busy: [], now: past, zone: Z });
    expect(s).toHaveLength(2);
  });
});

describe("SMS", () => {
  it("remplit le modèle", () => {
    const body = renderTemplate("{clinic}: RDV {date} à {heure} avec {praticien}. {lien} {inconnu}", {
      clinic: "Cabinet", patientFirstName: "Amira", practitioner: "Dr X", startsAt: new Date("2026-10-13T08:30:00Z"), manageToken: "abc",
    });
    expect(body).toBe("Cabinet: RDV mardi 13 octobre à 09:30 avec Dr X. http://localhost:3000/r/abc {inconnu}");
  });
  it("relativise le jour", () => {
    const now = new Date("2026-10-12T15:00:00Z");
    expect(relativeDay(new Date("2026-10-12T16:00:00Z"), now)).toBe("aujourd'hui");
    expect(relativeDay(new Date("2026-10-13T08:00:00Z"), now)).toBe("demain");
    expect(relativeDay(new Date("2026-10-15T08:00:00Z"), now)).toBe("le jeudi 15/10");
  });
  it("compte les segments GSM-7 et UCS-2", () => {
    expect(smsSegments("é".repeat(160))).toMatchObject({ encoding: "GSM-7", segments: 1 });
    expect(smsSegments("a".repeat(161)).segments).toBe(2);
    expect(smsSegments("ç".repeat(70))).toMatchObject({ encoding: "UCS-2", segments: 1 });
    expect(smsSegments("ê".repeat(71)).segments).toBe(2);
  });
  it("passerelle HTTP : remplace et échappe les variables", async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const orig = globalThis.fetch;
    globalThis.fetch = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({ id: 42 }), { status: 200 });
    }) as typeof fetch;
    try {
      const p = httpProvider({
        SMS_HTTP_URL: "https://sms.example/send?to={to}",
        SMS_HTTP_HEADERS: '{"Authorization":"Bearer k"}',
        SMS_HTTP_BODY: '{"to":"{to}","text":"{message}","from":"{sender}"}',
        SMS_SENDER: "CABINET",
      } as unknown as NodeJS.ProcessEnv);
      const r = await p.send("+21620123456", 'Dit "bonjour"\nà demain');
      expect(r.providerId).toBe("42");
      expect(calls[0].url).toBe("https://sms.example/send?to=%2B21620123456");
      expect(JSON.parse(String(calls[0].init.body))).toEqual({ to: "+21620123456", text: 'Dit "bonjour"\nà demain', from: "CABINET" });
    } finally {
      globalThis.fetch = orig;
    }
  });
});
