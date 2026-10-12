import { logoutAction } from "@/app/actions/auth";
import { AdminNav } from "@/components/AdminNav";
import { Brand } from "@/components/Brand";
import { requireStaff } from "@/lib/auth";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";
export const metadata = { title: "Secrétariat", robots: { index: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await requireStaff();
  const s = await getSettings();
  return (
    <>
      <header className="admin-bar">
        <div className="admin-bar-inner">
          <Brand name={s.clinicName} href="/admin" />
          <AdminNav isAdmin={session.role === "ADMIN"} />
          <div className="admin-user">
            {session.name}
            <form action={logoutAction}>
              <button>Se déconnecter</button>
            </form>
          </div>
        </div>
      </header>
      <main className="admin-main">{children}</main>
    </>
  );
}
