import { config } from "./config";

/**
 * Normalise un numéro au format E.164 (+XXXXXXXX).
 * Accepte "20 123 456", "0021620123456", "+216 20-123-456"…
 * Retourne null si le numéro n'est pas plausible.
 */
export function normalizePhone(input: string, countryCode = config.defaultCountryCode): string | null {
  let s = input.trim().replace(/[\s.\-()/]/g, "");
  if (!s) return null;
  if (s.startsWith("00")) s = "+" + s.slice(2);
  if (!s.startsWith("+")) {
    s = s.replace(/^0+/, "");
    s = `+${countryCode}${s}`;
  }
  if (!/^\+[1-9]\d{7,14}$/.test(s)) return null;
  // Tunisie : 8 chiffres après l'indicatif
  if (s.startsWith("+216") && s.length !== 12) return null;
  return s;
}

/** "+21620123456" → "+216 20 123 456" */
export function formatPhone(e164: string): string {
  if (e164.startsWith("+216") && e164.length === 12) {
    const n = e164.slice(4);
    return `+216 ${n.slice(0, 2)} ${n.slice(2, 5)} ${n.slice(5)}`;
  }
  return e164;
}

/** Masque pour affichage public : "+216 •• ••• 456" */
export const maskPhone = (e164: string) => `${e164.slice(0, 4)} •• ••• ${e164.slice(-3)}`;
