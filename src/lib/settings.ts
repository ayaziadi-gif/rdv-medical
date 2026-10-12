import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import type { Settings } from "@/db/schema";

/** Retourne les paramètres du cabinet, en créant la ligne par défaut si besoin. */
export async function getSettings(): Promise<Settings> {
  const row = await db.query.settings.findFirst({ where: eq(schema.settings.id, "default") });
  if (row) return row;
  const [created] = await db.insert(schema.settings).values({ id: "default" }).onConflictDoNothing().returning();
  return created ?? (await db.query.settings.findFirst({ where: eq(schema.settings.id, "default") }))!;
}
