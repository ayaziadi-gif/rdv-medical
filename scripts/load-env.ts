// Charge .env pour les scripts lancés hors de Next.js (migrations, seed, rappels).
import { loadEnvConfig } from "@next/env";
loadEnvConfig(process.cwd());
