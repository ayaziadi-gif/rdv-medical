import { Brand } from "@/components/Brand";
import { getSettings } from "@/lib/settings";
import { LoginForm } from "./LoginForm";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const s = await getSettings();
  return (
    <div className="login-wrap">
      <div className="login-card">
        <Brand name={s.clinicName} href="/admin/login" />
        <div className="panel" style={{ marginTop: "1rem" }}>
          <h1 style={{ fontSize: "1.5rem" }}>Espace secrétariat</h1>
          <LoginForm />
        </div>
      </div>
    </div>
  );
}
