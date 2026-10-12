export const config = {
  appUrl: (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, ""),
  timezone: process.env.APP_TIMEZONE ?? "Africa/Tunis",
  defaultCountryCode: process.env.DEFAULT_COUNTRY_CODE ?? "216",
  authSecret: process.env.AUTH_SECRET ?? "",
  cronSecret: process.env.CRON_SECRET ?? "",
};
