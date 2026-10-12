/**
 * Fournisseurs SMS interchangeables. Choisi par la variable SMS_PROVIDER.
 * Pour ajouter un opérateur : implémenter SmsProvider et l'enregistrer dans getProvider().
 */
export interface SendResult {
  providerId?: string;
}
export interface SmsProvider {
  name: string;
  send(to: string, body: string): Promise<SendResult>;
}

/** Développement / démo : n'envoie rien, affiche le message dans les logs. */
export const consoleProvider: SmsProvider = {
  name: "console",
  async send(to, body) {
    console.log(`\n📱 [SMS → ${to}] ${body}\n`);
    return { providerId: `console-${Date.now()}` };
  },
};

export function twilioProvider(env = process.env): SmsProvider {
  const sid = env.TWILIO_ACCOUNT_SID;
  const token = env.TWILIO_AUTH_TOKEN;
  const from = env.TWILIO_FROM;
  if (!sid || !token || !from) throw new Error("Twilio : TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN et TWILIO_FROM sont requis");
  return {
    name: "twilio",
    async send(to, body) {
      const params = new URLSearchParams({ To: to, Body: body });
      if (from.startsWith("MG")) params.set("MessagingServiceSid", from);
      else params.set("From", from);
      const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
        method: "POST",
        headers: {
          Authorization: "Basic " + Buffer.from(`${sid}:${token}`).toString("base64"),
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: params,
      });
      const json = (await res.json().catch(() => ({}))) as { sid?: string; message?: string };
      if (!res.ok) throw new Error(`Twilio ${res.status}: ${json.message ?? "erreur inconnue"}`);
      return { providerId: json.sid };
    },
  };
}

/**
 * Passerelle HTTP générique : convient à la plupart des opérateurs/agrégateurs locaux.
 * {to}, {message}, {sender} sont remplacés dans SMS_HTTP_URL et SMS_HTTP_BODY.
 */
export function httpProvider(env = process.env): SmsProvider {
  const url = env.SMS_HTTP_URL;
  if (!url) throw new Error("Passerelle HTTP : SMS_HTTP_URL est requis");
  const method = (env.SMS_HTTP_METHOD ?? "POST").toUpperCase();
  const headers = JSON.parse(env.SMS_HTTP_HEADERS || "{}") as Record<string, string>;
  const bodyTpl = env.SMS_HTTP_BODY ?? "";
  const sender = env.SMS_SENDER ?? "";
  return {
    name: "http",
    async send(to, body) {
      const fillUrl = (s: string) =>
        s.replaceAll("{to}", encodeURIComponent(to))
          .replaceAll("{message}", encodeURIComponent(body))
          .replaceAll("{sender}", encodeURIComponent(sender));
      // Dans le corps JSON, on échappe les valeurs proprement
      const fillJson = (s: string) =>
        s.replaceAll("{to}", JSON.stringify(to).slice(1, -1))
          .replaceAll("{message}", JSON.stringify(body).slice(1, -1))
          .replaceAll("{sender}", JSON.stringify(sender).slice(1, -1));
      const res = await fetch(fillUrl(url), {
        method,
        headers: bodyTpl ? { "Content-Type": "application/json", ...headers } : headers,
        body: method === "GET" || !bodyTpl ? undefined : fillJson(bodyTpl),
      });
      const text = await res.text();
      if (!res.ok) throw new Error(`Passerelle ${res.status}: ${text.slice(0, 200)}`);
      let providerId: string | undefined;
      try {
        const j = JSON.parse(text);
        providerId = j.id ?? j.messageId ?? j.message_id ?? undefined;
      } catch {}
      return { providerId: providerId ? String(providerId) : undefined };
    },
  };
}

let cached: SmsProvider | null = null;
export function getProvider(): SmsProvider {
  if (cached) return cached;
  const name = (process.env.SMS_PROVIDER ?? "console").toLowerCase();
  cached = name === "twilio" ? twilioProvider() : name === "http" ? httpProvider() : consoleProvider;
  return cached;
}
/** Pour les tests */
export function setProvider(p: SmsProvider | null) {
  cached = p;
}
